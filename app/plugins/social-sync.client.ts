import { ChevronsUp } from 'lucide-vue-next'
import { isAvatarPath } from '#shared/account'
import { detectLevelUp, levelFromXp, XP_PER_LEVEL } from '#shared/xp'
import type { RankingScope } from '#shared/social'
import type { BadgesRemote, EvaluateResult } from '~/stores/badges'
import type { FriendEntry, FriendsRemote, RankingEntry } from '~/stores/friends'
import type { NotificationsRemote } from '~/stores/notifications'
import type { Database } from '~~/types/supabase'

/** Waits this long after the last accepted change before asking for rewards (one call per burst of ticks). */
const REWARDS_DEBOUNCE_MS = 800

/**
 * Phase 8: badges, XP/level, notifications and friends for a signed-in user.
 *
 * Rewards sync (after every accepted progress/anchor change, debounced, and
 * after recap reads): POST /api/badges/evaluate (the server awards badges),
 * then refetch profiles.xp_total (progress.confirmSent ends the optimistic
 * delta), show a level-up toast when the refetched level rose, and refresh
 * the notification list (the DB adds badge and level_up items itself).
 */
export default defineNuxtPlugin((nuxtApp) => {
    const client = useSupabaseClient<Database>()
    const user = useSupabaseUser()
    const { api } = useApi()
    const progress = useProgressStore()
    const profile = useProfileStore()
    const badges = useBadgesStore()
    const notifications = useNotificationsStore()
    const friends = useFriendsStore()
    const toast = useToast()
    const request = useRewardsSyncRequest()
    const { t } = nuxtApp.$i18n as { t: (key: string, values?: Record<string, unknown>) => string }

    badges.hydrate()

    function slugOf(titles: unknown): string | null {
        const title = Array.isArray(titles) ? titles[0] : titles
        const slug = (title as { slug?: unknown } | null)?.slug
        return typeof slug === 'string' ? slug : null
    }

    function badgesRemote(userId: string): BadgesRemote {
        return {
            userId,
            async fetchEarned() {
                const { data, error } = await client.from('user_badges').select('awarded_at, badges!inner(code)').eq('user_id', userId)
                if (error) throw error
                return (data ?? []).flatMap((row) => {
                    const badge = Array.isArray(row.badges) ? row.badges[0] : row.badges
                    const code = (badge as { code?: unknown } | null)?.code
                    return typeof code === 'string' ? [{ code, awardedAt: row.awarded_at ?? new Date().toISOString() }] : []
                })
            },
            async fetchRecapReads() {
                const { data, error } = await client.from('recap_reads').select('titles!inner(slug)').eq('user_id', userId)
                if (error) throw error
                return (data ?? []).map(row => slugOf(row.titles)).filter((slug): slug is string => !!slug)
            },
            async fetchEasterEggs() {
                const { data, error } = await client.from('easter_egg_discoveries').select('code').eq('user_id', userId)
                if (error) throw error
                return (data ?? []).map(row => row.code)
            },
            evaluate() {
                return api<EvaluateResult>('/api/badges/evaluate', { method: 'POST', auth: 'required' })
            },
            async recordEasterEgg(code) {
                const { error } = await client.from('easter_egg_discoveries')
                    .upsert({ user_id: userId, code }, { onConflict: 'user_id,code', ignoreDuplicates: true })
                if (error) throw error
                request.value++
            },
        }
    }

    function notificationsRemote(userId: string): NotificationsRemote {
        return {
            async list(limit) {
                const { data, error } = await client.from('notifications')
                    .select('id, type, data, read, created_at')
                    .eq('user_id', userId)
                    .order('created_at', { ascending: false })
                    .limit(limit)
                if (error) throw error
                return data ?? []
            },
            async markRead(ids) {
                // Only the `read` column is writable (column grant).
                const { error } = await client.from('notifications').update({ read: true }).in('id', ids).eq('user_id', userId)
                if (error) throw error
            },
        }
    }

    function friendsRemote(userId: string): FriendsRemote {
        const pair = (other: string) => `and(user_id.eq.${userId},friend_id.eq.${other}),and(user_id.eq.${other},friend_id.eq.${userId})`
        return {
            userId,
            async list() {
                const { data, error } = await client.rpc('fn_friend_profiles')
                if (error) throw error
                return (data ?? []).map((row): FriendEntry => ({
                    id: row.friend_id,
                    username: row.username ?? null,
                    displayName: row.display_name ?? null,
                    avatarPath: isAvatarPath(row.avatar_url) ? row.avatar_url : null,
                    status: row.status === 'accepted' ? 'accepted' : 'pending',
                    incoming: row.incoming === true,
                    createdAt: row.created_at ?? null,
                    level: row.level_int ?? null,
                    xp: row.xp_total ?? null,
                    mode: row.experience_mode ?? null,
                    watchedSlugs: Array.isArray(row.watched_slugs) ? row.watched_slugs : null,
                }))
            },
            async find(username) {
                const { data, error } = await client.rpc('fn_find_profile_by_username', { p_username: username })
                if (error) throw error
                const row = data?.[0]
                return row ? { id: row.id, username: row.username ?? null, displayName: row.display_name ?? null } : null
            },
            async request(friendId) {
                const { error } = await client.from('friends').insert({ user_id: userId, friend_id: friendId, status: 'pending' })
                if (error) throw error
            },
            async accept(friendId) {
                const { error } = await client.from('friends').update({ status: 'accepted' })
                    .eq('user_id', friendId).eq('friend_id', userId).eq('status', 'pending')
                if (error) throw error
            },
            async remove(friendId) {
                const { error } = await client.from('friends').delete().or(pair(friendId))
                if (error) throw error
            },
            async ranking(scope: RankingScope) {
                const { data, error } = await client.rpc('fn_leaderboard', { p_scope: scope, p_limit: 50 })
                if (error) throw error
                return (data ?? []).map((row): RankingEntry => ({
                    rank: Number(row.rank),
                    userId: row.user_id,
                    username: row.username ?? null,
                    displayName: row.display_name ?? null,
                    avatarPath: isAvatarPath(row.avatar_url) ? row.avatar_url : null,
                    xp: row.xp_total ?? 0,
                    level: row.level_int ?? levelFromXp(row.xp_total ?? 0),
                    isSelf: row.is_self === true,
                }))
            },
        }
    }

    let running = false
    let again = false
    let timer: ReturnType<typeof setTimeout> | undefined

    async function syncRewards(): Promise<void> {
        if (!progress.owner) return
        if (running) {
            again = true
            return
        }
        running = true
        try {
            const seq = progress.sentSeq
            await badges.evaluate()
            const xp = await profile.refreshXp()
            if (xp) {
                progress.confirmSent(seq)
                const level = detectLevelUp(xp.previous, xp.next)
                if (level !== null) {
                    toast.show({
                        message: t('social.levelUp.toast', { level, xp: level * XP_PER_LEVEL - xp.next, next: level + 1 }),
                        icon: ChevronsUp,
                        tone: 'success',
                        duration: 6000,
                    })
                }
            }
            await notifications.refresh()
        }
        finally {
            running = false
            if (again) {
                again = false
                void syncRewards()
            }
        }
    }

    function scheduleRewards(): void {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
            timer = undefined
            void syncRewards()
        }, REWARDS_DEBOUNCE_MS)
    }

    watch(() => user.value?.id ?? null, (userId) => {
        if (timer) clearTimeout(timer)
        if (!userId) {
            badges.detachAccount()
            notifications.detach()
            friends.detach()
            return
        }
        friends.attach(friendsRemote(userId))
        void friends.refresh()
        void notifications.attach(notificationsRemote(userId))
        void badges.attachAccount(badgesRemote(userId))
    }, { immediate: true })

    // Once the account's progress is synced: award what was earned offline or before.
    watch(() => (progress.owner && progress.ready ? progress.owner : null), (owner) => {
        if (owner) scheduleRewards()
    }, { immediate: true })

    watch(() => progress.sentSeq, scheduleRewards)
    watch(request, scheduleRewards)
})
