/**
 * Catalog DB overlay (phase 14): admin edits in the `titles` table win over
 * the bundled data files, while the bundled data stays the offline fallback.
 * Pure: the caller fetches the rows; this module never touches the network.
 *
 * Rules:
 * - Rows are matched to bundled titles by `slug`.
 * - Only OVERLAY_FIELDS are taken from a row; catalog-only fields
 *   (characters, teams, franchise, retcon_mention_slugs) and the universe a
 *   title belongs to always come from the bundled file.
 * - A null in the row clears a nullable field; for fields the catalog
 *   requires (title, release_date, ...) or leaves out, a null means "no
 *   value" and the bundled value (or absence) is kept.
 * - The merged title is validated with the same Zod schema as the bundled
 *   file. If it fails, the bundled title is used unchanged (listed in
 *   `rejected`), so one bad row can never break the app.
 * - Rows whose slug is not in the bundled data are ignored (listed in
 *   `ignored`): a DB row lacks the catalog-only fields, so it cannot form a
 *   valid catalog title. New titles reach the app through the data files.
 * - Order and length follow the bundled list.
 */
import {
    mcuTitleSchema,
    multiverseTitleSchema,
    type AnyTitle,
} from '../schemas/title'

/** Columns of `titles` that override the bundled title with the same slug. */
export const OVERLAY_FIELDS = [
    'tmdb_id',
    'type',
    'title',
    'series_key',
    'season_number',
    'release_date',
    'release_status',
    'chronology_index',
    'story_order',
    'story_year',
    'phase',
    'saga',
    'poster_url',
    'backdrop_url',
    'trailer_url',
    'overview',
    'localized',
    'runtime_minutes',
    'streaming_platform',
    'canon_level',
    'mcu_relevance_score',
    'retcon_notes',
] as const

export type OverlayField = typeof OVERLAY_FIELDS[number]

/** Fields where a null in the DB keeps the bundled value (catalog fields that may not be null, plus `localized`). */
const REQUIRED_FIELDS: ReadonlySet<OverlayField> = new Set([
    'tmdb_id',
    'type',
    'title',
    'release_date',
    'release_status',
    'chronology_index',
    'story_order',
    'story_year',
    'canon_level',
    'mcu_relevance_score',
    // Optional in the catalog, but a row that was never enriched per language
    // (null) must not wipe the bundled posters and synopses.
    'localized',
])

/** Optional (not nullable) in the catalog: a null removes the key. */
const OPTIONAL_FIELDS: ReadonlySet<OverlayField> = new Set(['series_key', 'season_number'])

export interface TitleOverlayResult {
    titles: AnyTitle[]
    /** Slugs whose DB row was applied. */
    overridden: string[]
    /** Slugs whose DB row failed validation; the bundled title was kept. */
    rejected: string[]
    /** DB slugs without a bundled title. */
    ignored: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMultiverse(title: AnyTitle): boolean {
    return 'universe_code' in title
}

/** Applies one DB row to one bundled title; null when the result is invalid. */
export function overlayTitle(bundled: AnyTitle, row: Record<string, unknown>): AnyTitle | null {
    const merged: Record<string, unknown> = { ...bundled }
    for (const field of OVERLAY_FIELDS) {
        if (!(field in row) || row[field] === undefined) continue
        const value = row[field]
        if (value === null) {
            // Nothing to clear when the bundled title leaves the field out.
            if (REQUIRED_FIELDS.has(field) || merged[field] === undefined) continue
            if (OPTIONAL_FIELDS.has(field)) {
                Reflect.deleteProperty(merged, field)
                continue
            }
        }
        merged[field] = value
    }
    // A cleared retcon note takes its mention list with it (the schema requires both or neither).
    if (merged.retcon_notes === null) delete merged.retcon_mention_slugs

    const schema = isMultiverse(bundled) ? multiverseTitleSchema : mcuTitleSchema
    const result = schema.safeParse(merged)
    return result.success ? result.data : null
}

export function overlayTitles(bundled: readonly AnyTitle[], rows: readonly unknown[]): TitleOverlayResult {
    const bySlug = new Map<string, Record<string, unknown>>()
    for (const row of rows) {
        if (isRecord(row) && typeof row.slug === 'string' && !bySlug.has(row.slug)) bySlug.set(row.slug, row)
    }

    const known = new Set(bundled.map(title => title.slug))
    const overridden: string[] = []
    const rejected: string[] = []
    const titles = bundled.map((title) => {
        const row = bySlug.get(title.slug)
        if (!row) return title
        const merged = overlayTitle(title, row)
        if (!merged) {
            rejected.push(title.slug)
            return title
        }
        overridden.push(title.slug)
        return merged
    })
    const ignored = [...bySlug.keys()].filter(slug => !known.has(slug))
    return { titles, overridden, rejected, ignored }
}
