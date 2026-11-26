import { levelName, levelProgress, optimisticXp, pendingXpDelta, watchXp, type UnconfirmedWatchChange } from '#shared/xp'

/**
 * XP and level as shown in the app.
 *
 * - Account: profiles.xp_total (kept by DB triggers: watch, badge, quiz,
 *   rating XP) plus the optimistic delta of watch changes the server has not
 *   counted yet (pending offline, or sent but not refetched): +-100 per film,
 *   +-150 per series. The rewards sync refetches xp_total after each flush.
 * - Guest: watch XP of local progress only (nothing is stored on a server).
 */
export function useLevel() {
    const progress = useProgressStore()
    const profile = useProfileStore()
    const catalog = useCatalogStore()

    const delta = computed(() => {
        const changes: UnconfirmedWatchChange[] = []
        for (const change of progress.unconfirmedChanges) {
            const title = catalog.title(change.slug)
            if (title) changes.push({ from: change.from, to: change.to, type: title.type })
        }
        return pendingXpDelta(changes)
    })

    const guestXp = computed(() => catalog.titles.reduce((xp, title) => (progress.statusOf(title.slug) === 'watched' ? xp + watchXp(title.type) : xp), 0))

    const xp = computed(() => (progress.isGuest ? guestXp.value : optimisticXp(profile.profile?.xpTotal ?? 0, delta.value)))
    const level = computed(() => levelProgress(xp.value))
    const levelTitle = computed(() => levelName(level.value.level))

    return { xp, level, levelTitle, delta }
}
