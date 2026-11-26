import { friendProgress, progressGap } from '#shared/social'
import { levelFromXp, levelName } from '#shared/xp'
import { avatarImageUrl } from '#shared/account'
import { personLabel, type FriendEntry } from '~/stores/friends'

export interface FriendView {
    entry: FriendEntry
    name: string
    avatarUrl: string | null
    /** Null when the friend does not share progress (or the request is pending). */
    progress: { watched: number, total: number, gap: number, level: number, levelTitle: string } | null
}

/**
 * View model for the friends list (WGqbT / QwKCf / W4fQ4r). "22 van 61" is
 * counted client-side from watched_slugs in the friend's own experience mode
 * (display only); the gap compares with your own watched titles in that mode.
 */
export function useFriends() {
    const store = useFriendsStore()
    const catalog = useCatalogStore()
    const progress = useProgressStore()
    const { t } = useI18n()

    const ownWatched = computed(() => {
        const set = new Set<string>()
        for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
        return set
    })

    function view(entry: FriendEntry): FriendView {
        let shared: FriendView['progress'] = null
        if (entry.status === 'accepted' && entry.watchedSlugs) {
            const result = friendProgress(entry.watchedSlugs, entry.mode, catalog.titles)
            const level = entry.level ?? levelFromXp(entry.xp ?? 0)
            shared = {
                watched: result.watched,
                total: result.total,
                gap: progressGap(result, ownWatched.value, catalog.titles),
                level,
                levelTitle: levelName(level),
            }
        }
        return {
            entry,
            name: personLabel(entry) ?? t('social.friends.unknown'),
            avatarUrl: avatarImageUrl(entry.avatarPath, 'w185'),
            progress: shared,
        }
    }

    const friends = computed(() => store.accepted.map(view))
    const incoming = computed(() => store.incoming.map(view))
    const outgoing = computed(() => store.outgoing.map(view))

    function gapLabel(gap: number): string {
        if (gap > 0) return t('social.friends.ahead', { n: gap }, gap)
        if (gap < 0) return t('social.friends.behind', { n: -gap }, -gap)
        return t('social.friends.even')
    }

    return { friends, incoming, outgoing, gapLabel, status: computed(() => store.status) }
}
