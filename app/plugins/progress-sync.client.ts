import type { WatchStatus } from '#shared/catalog'
import { WATCH_STATUSES } from '#shared/catalog'
import type { ProgressRemote, RemoteProgressRow } from '~/stores/progress'
import type { ProfileRemote } from '~/stores/profile'
import type { Database } from '~~/types/supabase'

function isWatchStatus(value: string): value is WatchStatus {
    return (WATCH_STATUSES as readonly string[]).includes(value)
}

/**
 * Hydrates the local-first stores and wires them to Supabase while a user is
 * signed in. title_id only exists here, at the DB boundary: rows are mapped
 * from and to slugs with the catalogue's slug <-> id map.
 */
export default defineNuxtPlugin(() => {
    const client = useSupabaseClient<Database>()
    const user = useSupabaseUser()
    const catalog = useCatalogStore()
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const profile = useProfileStore()

    settings.hydrate()
    progress.hydrate()

    async function loadTitleIds() {
        await catalog.loadTitleIds(async () => {
            const { data, error } = await client.from('titles').select('id, slug')
            if (error) throw error
            return data ?? []
        })
    }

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

    function profileRemote(userId: string): ProfileRemote {
        return {
            async fetch() {
                const { data, error } = await client
                    .from('profiles')
                    .select('id, experience_mode, spoiler_mode, here_title_id')
                    .eq('id', userId)
                    .maybeSingle()
                if (error) throw error
                return data
            },
            async update(patch) {
                const { error } = await client.from('profiles').update(patch).eq('id', userId)
                if (error) throw error
            },
        }
    }

    watch(() => user.value?.id ?? null, async (userId) => {
        if (!userId) {
            settings.attachRemote(null)
            profile.clear()
            progress.detachAccount()
            return
        }
        await loadTitleIds()
        const snapshot = await profile.load(profileRemote(userId))
        if (snapshot) settings.applyAccount({ mode: snapshot.experienceMode, spoilerFilter: snapshot.spoilerFilter })
        settings.attachRemote({
            saveMode: mode => profile.saveExperienceMode(mode),
            saveSpoilerFilter: on => profile.saveSpoilerFilter(on),
        })
        await progress.attachAccount(progressRemote(userId))
    }, { immediate: true })

    window.addEventListener('online', () => {
        void progress.flushPending()
    })
})
