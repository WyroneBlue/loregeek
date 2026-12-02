import type { Ref } from 'vue'
import {
    buildPrerequisiteIndex,
    buildRecapList,
    planRecapStory,
    readingMinutes,
    recapRowVisible,
    sortTitles,
    storyMinutes,
    type RecapItem,
    type StoryFacts,
    type StoryTitle,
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
/** Curated facts for the story preview (same source the server prompt uses after seeding). */
const storyFacts: ReadonlyMap<string, StoryFacts> = new Map(publishedRecaps.flatMap(entry => (entry.summary
    ? [[entry.title_slug, { summary: entry.summary, keyEvents: entry.key_events, keyCharacters: entry.key_characters }] as const]
    : [])))

export interface RecapEntry extends RecapItem {
    title: McuTitle | undefined
}

/**
 * View model for "Wat vooraf ging" (RecapSheet and the recap row on the
 * title page): the per-title list of the whole chain, and a preview of what
 * "Jouw verhaal" would cover (missed count, reading time) for the row.
 * Recaps come from the bundled, published context summaries.
 */
export function useRecap(slug: Ref<string>) {
    const catalog = useCatalogStore()
    const progress = useProgressStore()

    const watched = computed(() => {
        const set = new Set<string>()
        for (const [key, status] of progress.statusMap) if (status === 'watched') set.add(key)
        return set
    })

    const ordered = computed(() => sortTitles(catalog.titles, 'release').map(title => title.slug))

    const items = computed<RecapEntry[]>(() => buildRecapList({
        target: slug.value,
        ordered: ordered.value,
        index: prerequisiteIndex,
        summaries: recapTexts,
        watched: watched.value,
    }).map(item => ({ ...item, title: catalog.title(item.slug) })))

    const missedCount = computed(() => items.value.filter(item => !item.watched).length)

    /** The story the server would write for this progress (same rules), for the row's subtitle. */
    const storyPreview = computed(() => {
        const titles = new Map<string, StoryTitle>(catalog.titles.map(title => [title.slug, {
            slug: title.slug,
            title: title.title,
            releaseDate: title.release_date,
            chronologyIndex: title.chronology_index,
            relevance: title.mcu_relevance_score,
        }]))
        const plan = planRecapStory({ target: slug.value, index: prerequisiteIndex, titles, facts: storyFacts, watched: watched.value })
        return { missed: plan.missed.length, minutes: storyMinutes(plan.targetWords), hasStory: plan.segments.length > 0 }
    })

    function minutesFor(list: readonly RecapItem[]): number {
        return readingMinutes(list)
    }

    /** Row on the title page: the chain has recap text and the title is not watched yet. */
    const rowVisible = computed(() => recapRowVisible(items.value, watched.value.has(slug.value)))

    return { items, missedCount, storyPreview, minutesFor, rowVisible }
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
