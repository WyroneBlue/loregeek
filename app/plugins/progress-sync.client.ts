import type { WatchStatus } from '#shared/catalog'
import { sanitizeDiscoveries, WATCH_STATUSES } from '#shared/catalog'
import type { ProgressRemote, RemoteProgressRow } from '~/stores/progress'
import type { ProfileRemote, ProfileRow } from '~/stores/profile'
import type { ExtrasRemote } from '~/stores/extras'
import { parseWatchPlan, type WatchPlan, type WatchPlanRemote } from '~/stores/watchPlan'
import { OVERLAY_SELECT } from '~/stores/catalog'
import { connectAccount, disconnectAccount, takeGuestMergeRequest } from '~/utils/accountSession'
import { getStorage } from '~/utils/storage'
import { startNativeBridges } from '~/plugins/native/bridges'
import type { Database } from '~~/types/supabase'

function isWatchStatus(value: string): value is WatchStatus {
    return (WATCH_STATUSES as readonly string[]).includes(value)
}

const PLAN_COLUMNS = 'id, target_slug, scope, per_week, reminder_days, reminder_time, timezone, status, created_at'

type PlanRow = Pick<Database['public']['Tables']['watch_plans']['Row'], 'id' | 'target_slug' | 'scope' | 'per_week' | 'reminder_days' | 'reminder_time' | 'timezone' | 'status' | 'created_at'>

function planFromRow(row: PlanRow): WatchPlan | null {
    return parseWatchPlan({
        id: row.id,
        targetSlug: row.target_slug,
        scope: row.scope,
        perWeek: row.per_week,
        reminderDays: row.reminder_days,
        reminderTime: row.reminder_time,
        timezone: row.timezone,
        status: row.status,
        createdAt: row.created_at,
    })
}

const PROFILE_COLUMNS = 'id, experience_mode, spoiler_mode, here_title_id, username, display_name, avatar_url, show_in_global_ranking, share_progress_with_friends, xp_total, created_at'

/**
 * Hydrates the local-first stores and wires them to Supabase while a user is
 * signed in (utils/accountSession.ts: connectAccount, including the guest ->
 * account merge after an explicit login or sign-up). title_id only exists
 * here, at the DB boundary: rows are mapped from and to slugs with the
 * catalogue's slug <-> id map.
 */
export default defineNuxtPlugin(() => {
    const client = useSupabaseClient<Database>()
    const user = useSupabaseUser()
    const catalog = useCatalogStore()
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const profile = useProfileStore()
    const watchPlan = useWatchPlanStore()
    const extras = useExtrasStore()
    const stores = { settings, progress, profile, watchPlan, extras }

    if (!settings.hydrated) settings.hydrate()
    progress.hydrate()
    watchPlan.hydrate()
    extras.hydrate()

    async function loadTitleIds() {
        await catalog.loadTitleIds(async () => {
            const { data, error } = await client.from('titles').select('id, slug')
            if (error) throw error
            return data ?? []
        })
    }

    // Admin edits to titles win over the bundled data; fetched once, in the
    // background, and ignored silently when offline.
    void catalog.loadOverlay(async () => {
        if (!navigator.onLine) throw new Error('offline')
        const { data, error } = await client.from('titles').select(OVERLAY_SELECT)
        if (error) throw error
        return data ?? []
    }, getStorage())

    function progressRemote(userId: string): ProgressRemote {
        return {
            userId,
            async fetchAll() {
                const { data, error } = await client.from('progress').select('title_id, status, updated_at').eq('user_id', userId)
                if (error) throw error
                const rows: RemoteProgressRow[] = []
                for (const row of data ?? []) {
                    const slug = catalog.slugById.get(row.title_id)
                    // 'watching' is a legacy status the timeline does not show.
                    if (slug && isWatchStatus(row.status)) rows.push({ slug, status: row.status, updatedAt: row.updated_at })
                }
                return rows
            },
            async save(slug, status, at) {
                const titleId = catalog.idBySlug.get(slug)
                if (titleId === undefined) throw new Error(`Unknown title: ${slug}`)
                // XP is awarded by the trg_progress_xp trigger; the client never writes xp_events.
                const { error } = status === 'open'
                    ? await client.from('progress').delete().eq('user_id', userId).eq('title_id', titleId)
                    : await client.from('progress').upsert(
                            { user_id: userId, title_id: titleId, status, watched_at: status === 'watched' ? at : null },
                            { onConflict: 'user_id,title_id' },
                        )
                if (error) throw error
            },
        }
    }

    function watchPlanRemote(userId: string): WatchPlanRemote {
        return {
            userId,
            async fetchActive() {
                const { data, error } = await client.from('watch_plans').select(PLAN_COLUMNS)
                    .eq('user_id', userId).eq('status', 'active').maybeSingle()
                if (error) throw error
                return data ? planFromRow(data) : null
            },
            async replace(plan) {
                // One active plan per user (partial unique index): cancel first, then insert.
                const cancelled = await client.from('watch_plans').update({ status: 'cancelled' })
                    .eq('user_id', userId).eq('status', 'active')
                if (cancelled.error) throw cancelled.error
                const { data, error } = await client.from('watch_plans').insert({
                    user_id: userId,
                    target_slug: plan.targetSlug,
                    scope: plan.scope,
                    per_week: plan.perWeek,
                    reminder_days: plan.reminderDays,
                    reminder_time: plan.reminderTime,
                    timezone: plan.timezone,
                    status: 'active',
                    created_at: plan.createdAt,
                }).select(PLAN_COLUMNS).single()
                if (error) throw error
                return planFromRow(data) ?? plan
            },
            async setStatus(id, status) {
                const { error } = await client.from('watch_plans').update({ status }).eq('id', id).eq('user_id', userId)
                if (error) throw error
            },
        }
    }

    function extrasRemote(userId: string): ExtrasRemote {
        return {
            userId,
            async fetchAll() {
                const { data, error } = await client.from('easter_egg_discoveries').select('code, found_at, count').eq('user_id', userId)
                if (error) throw error
                const raw: Record<string, { foundAt: string, count: number }> = {}
                for (const row of data ?? []) raw[row.code] = { foundAt: row.found_at, count: row.count }
                return sanitizeDiscoveries(raw)
            },
            async save(code, discovery) {
                const { error } = await client.from('easter_egg_discoveries')
                    .upsert({ user_id: userId, code, found_at: discovery.foundAt, count: discovery.count }, { onConflict: 'user_id,code' })
                if (error) throw error
            },
        }
    }

    function profileRemote(userId: string): ProfileRemote {
        async function select(): Promise<ProfileRow | null> {
            const { data, error } = await client.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle()
            if (error) throw error
            return data
        }
        return {
            async fetch() {
                const row = await select()
                if (row) return row
                // New account: create the row with only its id. The username is
                // chosen on /choose-username and never derived from the email or
                // OAuth profile (it must match ^[a-z0-9_]{3,20}$).
                const { error } = await client.from('profiles').upsert({ id: userId }, { onConflict: 'id', ignoreDuplicates: true })
                if (error) throw error
                return select()
            },
            async update(patch) {
                const { error } = await client.from('profiles').update(patch).eq('id', userId)
                if (error) throw error
            },
            async isUsernameAvailable(username) {
                const { data, error } = await client.rpc('fn_username_available', { p_username: username })
                if (error) throw error
                return data === true
            },
        }
    }

    // flush: 'sync' starts the profile load in the same tick as the sign-in,
    // so route middleware right after a login sees status 'loading'.
    watch(() => user.value?.id ?? null, (userId) => {
        if (!userId) {
            disconnectAccount(stores)
            return
        }
        const mergeGuest = takeGuestMergeRequest(getStorage())
        void connectAccount(stores, {
            profile: profileRemote(userId),
            progress: progressRemote(userId),
            watchPlan: watchPlanRemote(userId),
            extras: extrasRemote(userId),
            prepare: loadTitleIds,
        }, { mergeGuest })
    }, { immediate: true, flush: 'sync' })

    // The plan completes by itself once all its titles and the target are watched.
    watch(() => progress.statusMap, () => {
        void watchPlan.checkCompletion()
    }, { immediate: true })

    // Android (phase 13): SpoilerGuard sync, widget refresh and plan
    // reminders after each tick; does nothing on web and iOS.
    startNativeBridges({ catalog, settings, progress, watchPlan, phone: usePhoneProtectionStore() })

    // Back online: the slug <-> id map may still be missing (offline start),
    // then queued progress and the "Hier ben je" anchor are sent.
    window.addEventListener('online', () => {
        void (async () => {
            if (user.value) await loadTitleIds()
            await progress.flushPending()
        })()
    })
})
