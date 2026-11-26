import type { Ref } from 'vue'
import {
    buildPrerequisiteIndex,
    buildRecapLevels,
    defaultRecapLevel,
    hasPublishedRecap,
    readingMinutes,
    recapRowLevel,
    sortTitles,
    type RecapItem,
    type RecapLevel,
} from '#shared/catalog'
import type { McuTitle } from '#shared/schemas'
import type { Database } from '~~/types/supabase'
import { contextSummaries, publishedRecaps } from '~/data/catalog'

/** Prerequisites per title (published entries and prerequisite-only stubs). */
const prerequisiteIndex = buildPrerequisiteIndex(contextSummaries)
/** Only published recap texts; a stub with `summary: null` never shows text. */
const recapTexts: ReadonlyMap<string, string> = new Map(
    publishedRecaps.flatMap(entry => (entry.summary ? [[entry.title_slug, entry.summary] as const] : [])),
)

export interface RecapEntry extends RecapItem {
    title: McuTitle | undefined
}

/**
 * View model for "Wat vooraf ging" (RecapSheet and the recap row on the
 * title page). Recaps come from the bundled, published context summaries;
 * levels follow shared/catalog/recap.ts.
 */
export function useRecap(slug: Ref<string>) {
    const catalog = useCatalogStore()
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const anchor = useHereAnchor()

    const watched = computed(() => {
        const set = new Set<string>()
        for (const [key, status] of progress.statusMap) if (status === 'watched') set.add(key)
        return set
    })

    /** Release order of the active mode; titles outside the mode use "Alles". */
    const ordered = computed(() => {
        const inMode = catalog.forMode(settings.mode)
        const source = inMode.some(title => title.slug === slug.value) ? inMode : catalog.titles
        return sortTitles(source, 'release').map(title => title.slug)
    })

    const levels = computed(() => {
        const raw = buildRecapLevels({
            target: slug.value,
            ordered: ordered.value,
            index: prerequisiteIndex,
            summaries: recapTexts,
            watched: watched.value,
        })
        const withTitle = (items: RecapItem[]): RecapEntry[] => items.map(item => ({ ...item, title: catalog.title(item.slug) }))
        return { for_me: withTitle(raw.for_me), detailed: withTitle(raw.detailed), missed: withTitle(raw.missed) }
    })

    const defaultLevel = computed<RecapLevel>(() => defaultRecapLevel({
        slug: slug.value,
        jumpInTarget: settings.jumpInTarget,
        anchorSlug: anchor.value,
    }))

    const defaultItems = computed(() => levels.value[defaultLevel.value])

    function minutesFor(items: readonly RecapItem[]): number {
        return readingMinutes(items)
    }

    /** Title page row only for a title with a published recap (d3TY0). */
    const hasRecap = computed(() => hasPublishedRecap(slug.value, recapTexts))

    /** Level the title-page row opens and describes; null hides the row. */
    const rowLevel = computed(() => recapRowLevel(levels.value, defaultLevel.value))

    return { levels, defaultLevel, defaultItems, minutesFor, hasRecap, rowLevel }
}

/**
 * Records which recaps a signed-in user has read (recap_reads, for the
 * lore_master badge). Insert-only through the RLS policy: duplicates fail on
 * the primary key and are ignored. Guests record nothing.
 */
export function useRecapReads() {
    const client = useSupabaseClient<Database>()
    const catalog = useCatalogStore()
    const progress = useProgressStore()
    const badges = useBadgesStore()
    const rewards = useRewardsSyncRequest()
    const recorded = useState<string[]>('recap-reads-recorded', () => [])

    async function record(slugs: readonly string[]): Promise<void> {
        const userId = progress.owner
        if (!userId) return
        const fresh = slugs.filter(slug => recapTexts.has(slug) && !recorded.value.includes(slug) && !badges.recapsRead.includes(slug))
        if (fresh.length === 0) return
        recorded.value = [...recorded.value, ...fresh]
        const saved = await Promise.all(fresh.map(async (slug) => {
            const titleId = catalog.idBySlug.get(slug)
            if (titleId === undefined) return null
            // A duplicate (already recorded) fails on the primary key: that still counts.
            const { error } = await client.from('recap_reads').insert({ user_id: userId, title_id: titleId })
            return !error || error.code === '23505' ? slug : null
        }).map(write => write.catch(() => null)))
        const done = saved.filter((slug): slug is string => slug !== null)
        // Failed writes (offline) are tried again on the next read.
        if (done.length < fresh.length) recorded.value = recorded.value.filter(slug => !fresh.includes(slug) || done.includes(slug))
        if (done.length === 0) return
        // Kenner (lore_master) progress, then let the server award it.
        badges.addRecapReads(done)
        rewards.value++
    }

    return { record }
}
