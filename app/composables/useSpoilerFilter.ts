/**
 * Spoiler filter (replaces useSpoilerGuard). While the filter is on, content
 * about a title the user has not watched is covered. Covered content is never
 * rendered: wrap it in <UiSpoilerCover :covered="isCovered(slug)">, which
 * leaves its slot out of the DOM instead of blurring it.
 *
 * The setting lives in the settings store (`loregeek:spoiler-filter`) and is
 * mirrored to profiles.spoiler_mode ('smart' | 'reveal_all') when signed in.
 * "Toch tonen" reveals one title for this session only.
 */
export function useSpoilerFilter() {
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const revealed = useState<string[]>('spoiler-revealed', () => [])

    const enabled = computed(() => settings.spoilerFilter)

    function isCovered(slug: string): boolean {
        if (!settings.spoilerFilter) return false
        if (progress.statusOf(slug) === 'watched') return false
        return !revealed.value.includes(slug)
    }

    function reveal(slug: string): void {
        if (!revealed.value.includes(slug)) revealed.value = [...revealed.value, slug]
    }

    /** Covers a title again after "Toch tonen" ("Verberg samenvatting"). */
    function conceal(slug: string): void {
        revealed.value = revealed.value.filter(other => other !== slug)
    }

    /** True when the title is shown only because the user revealed it this session. */
    function isRevealed(slug: string): boolean {
        return settings.spoilerFilter && progress.statusOf(slug) !== 'watched' && revealed.value.includes(slug)
    }

    function setEnabled(on: boolean): void {
        settings.setSpoilerFilter(on)
    }

    // Legacy API for pages that later phases rewrite (profile, title, AppHeader).
    const spoilerMode = computed<'smart' | 'reveal_all'>(() => (settings.spoilerFilter ? 'smart' : 'reveal_all'))

    function toggleSpoilerMode(): void {
        settings.setSpoilerFilter(!settings.spoilerFilter)
    }

    /** The account value is applied on sign-in by plugins/progress-sync.client.ts. */
    async function loadSpoilerPreference(): Promise<void> {}

    /** Legacy id-based check: revealed when the filter is off or the title is watched. */
    function canReveal(titleId: number, watchedIds: ReadonlySet<number>): boolean {
        return !settings.spoilerFilter || watchedIds.has(titleId)
    }

    return {
        enabled,
        isCovered,
        reveal,
        conceal,
        isRevealed,
        setEnabled,
        spoilerMode,
        toggleSpoilerMode,
        loadSpoilerPreference,
        canReveal,
    }
}
