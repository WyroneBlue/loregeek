/**
 * Friends and ranking (WGqbT / QwKCf / nj606 / W4fQ4r).
 *
 * - The list comes from fn_friend_profiles(): accepted friends and pending
 *   requests both ways. Progress fields (level, XP, mode, watched_slugs) are
 *   only filled for accepted friends who share their progress.
 * - Adding goes by username (fn_find_profile_by_username) and inserts a
 *   pending row; only the recipient can accept (RLS); either side can remove.
 * - Ranking comes from fn_leaderboard(scope); "Iedereen" only lists users
 *   who opted in (profiles.show_in_global_ranking).
 * Kept in memory only.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { RankingScope } from '#shared/social'

export interface FriendEntry {
    id: string
    username: string | null
    displayName: string | null
    avatarPath: string | null
    status: 'pending' | 'accepted'
    /** Pending request sent to me. */
    incoming: boolean
    createdAt: string | null
    /** Null unless accepted and shared. */
    level: number | null
    xp: number | null
    mode: string | null
    watchedSlugs: string[] | null
}

export interface FoundProfile {
    id: string
    username: string | null
    displayName: string | null
}

export interface RankingEntry {
    rank: number
    userId: string
    username: string | null
    displayName: string | null
    avatarPath: string | null
    xp: number
    level: number
    isSelf: boolean
}

export type AddFriendResult = 'sent' | 'not_found' | 'self' | 'exists' | 'error'

/** Supabase adapter; implemented in plugins/social-sync.client.ts. */
export interface FriendsRemote {
    userId: string
    list(): Promise<FriendEntry[]>
    find(username: string): Promise<FoundProfile | null>
    /** Inserts a pending request; throws the Postgres error (23505 = pair exists). */
    request(friendId: string): Promise<void>
    accept(friendId: string): Promise<void>
    remove(friendId: string): Promise<void>
    ranking(scope: RankingScope): Promise<RankingEntry[]>
}

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

export function personLabel(entry: { displayName: string | null, username: string | null }): string | null {
    return entry.displayName || (entry.username ? `@${entry.username}` : null)
}

export const useFriendsStore = defineStore('friends', () => {
    const entries = ref<FriendEntry[]>([])
    const status = ref<LoadStatus>('idle')
    const ranking = ref<Record<RankingScope, RankingEntry[]>>({ friends: [], global: [] })
    const rankingStatus = ref<Record<RankingScope, LoadStatus>>({ friends: 'idle', global: 'idle' })
    let remote: FriendsRemote | null = null

    const accepted = computed(() => entries.value.filter(entry => entry.status === 'accepted'))
    const incoming = computed(() => entries.value.filter(entry => entry.status === 'pending' && entry.incoming))
    const outgoing = computed(() => entries.value.filter(entry => entry.status === 'pending' && !entry.incoming))
    const signedIn = computed(() => remote !== null && status.value !== 'idle')

    function nameOf(userId: string): string | null {
        const entry = entries.value.find(item => item.id === userId)
        return entry ? personLabel(entry) : null
    }

    async function refresh(): Promise<void> {
        if (!remote) return
        const current = remote
        if (status.value !== 'ready') status.value = 'loading'
        try {
            const list = await current.list()
            if (remote !== current) return
            entries.value = list
            status.value = 'ready'
        }
        catch {
            if (remote === current && status.value !== 'ready') status.value = 'error'
        }
    }

    async function loadRanking(scope: RankingScope): Promise<void> {
        if (!remote) return
        const current = remote
        if (rankingStatus.value[scope] !== 'ready') rankingStatus.value = { ...rankingStatus.value, [scope]: 'loading' }
        try {
            const rows = await current.ranking(scope)
            if (remote !== current) return
            ranking.value = { ...ranking.value, [scope]: rows }
            rankingStatus.value = { ...rankingStatus.value, [scope]: 'ready' }
        }
        catch {
            if (remote === current && rankingStatus.value[scope] !== 'ready') rankingStatus.value = { ...rankingStatus.value, [scope]: 'error' }
        }
    }

    function attach(next: FriendsRemote): void {
        remote = next
        entries.value = []
        status.value = 'loading'
        ranking.value = { friends: [], global: [] }
        rankingStatus.value = { friends: 'idle', global: 'idle' }
    }

    function detach(): void {
        remote = null
        entries.value = []
        status.value = 'idle'
        ranking.value = { friends: [], global: [] }
        rankingStatus.value = { friends: 'idle', global: 'idle' }
    }

    /** Usernames are matched case-insensitively; a leading "@" is ignored. */
    async function add(rawUsername: string): Promise<AddFriendResult> {
        if (!remote) return 'error'
        const username = rawUsername.trim().replace(/^@/, '').toLowerCase()
        if (!username) return 'not_found'
        try {
            const found = await remote.find(username)
            if (!found) return 'not_found'
            if (found.id === remote.userId) return 'self'
            if (entries.value.some(entry => entry.id === found.id)) return 'exists'
            await remote.request(found.id)
        }
        catch (error) {
            return (error as { code?: string } | null)?.code === '23505' ? 'exists' : 'error'
        }
        await refresh()
        return 'sent'
    }

    /** Recipient only (RLS). Throws when it fails. */
    async function accept(friendId: string): Promise<void> {
        if (!remote) throw new Error('Not signed in')
        await remote.accept(friendId)
        await refresh()
        void loadRanking('friends')
    }

    /** Decline, cancel or unfriend. Throws when it fails. */
    async function remove(friendId: string): Promise<void> {
        if (!remote) throw new Error('Not signed in')
        await remote.remove(friendId)
        entries.value = entries.value.filter(entry => entry.id !== friendId)
        void loadRanking('friends')
    }

    return {
        entries,
        status,
        ranking,
        rankingStatus,
        accepted,
        incoming,
        outgoing,
        signedIn,
        nameOf,
        refresh,
        loadRanking,
        attach,
        detach,
        add,
        accept,
        remove,
    }
})
