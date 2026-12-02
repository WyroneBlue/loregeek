/**
 * Maps database rows to the pure story input (shared/catalog/recapStory.ts).
 * Kept free of I/O so it can be unit-tested.
 */
import type { StoryFacts, StoryInput, StoryTitle } from '../../shared/catalog/recapStory'

export interface TitleRow {
    id: number
    slug: string
    title: string
    release_date: string | null
    chronology_index: number | null
    mcu_relevance_score: number | null
}

export interface SummaryRow {
    title_id: number
    prerequisite_title_ids: unknown
    summary_text: string | null
    key_events: unknown
    key_characters: unknown
}

export interface ProgressRow {
    title_id: number
    status: string
}

function strings(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0) : []
}

function ids(value: unknown): number[] {
    return Array.isArray(value) ? value.map(Number).filter(n => Number.isInteger(n)) : []
}

/**
 * - Prerequisites come from every published row, also prerequisite-only stubs.
 * - Facts only from rows with summary text.
 * - Only `watched` counts as seen; skipped titles stay unseen (they are part of the gap).
 */
export function buildStoryInput(target: TitleRow, titles: readonly TitleRow[], summaries: readonly SummaryRow[], progress: readonly ProgressRow[]): StoryInput {
    const slugById = new Map(titles.map(title => [title.id, title.slug]))
    const storyTitles = new Map<string, StoryTitle>(titles.map(title => [title.slug, {
        slug: title.slug,
        title: title.title,
        releaseDate: title.release_date,
        chronologyIndex: title.chronology_index,
        relevance: title.mcu_relevance_score,
    }]))

    const index = new Map<string, string[]>()
    const facts = new Map<string, StoryFacts>()
    for (const row of summaries) {
        const slug = slugById.get(row.title_id)
        if (!slug) continue
        index.set(slug, ids(row.prerequisite_title_ids).map(id => slugById.get(id)).filter((s): s is string => Boolean(s)))
        const summary = row.summary_text?.trim()
        if (summary) facts.set(slug, { summary, keyEvents: strings(row.key_events), keyCharacters: strings(row.key_characters) })
    }

    const watched = new Set(progress
        .filter(row => row.status === 'watched')
        .map(row => slugById.get(row.title_id))
        .filter((s): s is string => Boolean(s)))

    return { target: target.slug, index, titles: storyTitles, facts, watched }
}
