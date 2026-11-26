/**
 * Title edit form (lIdMV): every field is a string in the form; parseForm()
 * turns empty strings into null and numeric fields into numbers before the
 * shared Zod schema validates them.
 */
import { PHASE_RELEASE_YEARS, type PhaseLabel } from '#shared/schemas'
import type { AdminTitleRow } from './adminTypes'

export const TITLE_FORM_FIELDS = [
    'title',
    'slug',
    'type',
    'release_date',
    'release_status',
    'runtime_minutes',
    'phase',
    'saga',
    'canon_level',
    'universe_code',
    'overview',
    'tmdb_id',
    'chronology_index',
    'story_order',
    'story_year',
    'series_key',
    'season_number',
    'poster_url',
    'backdrop_url',
    'trailer_url',
    'streaming_platform',
    'streaming_url',
    'mcu_relevance_score',
    'retcon_notes',
] as const

export type TitleFormField = typeof TITLE_FORM_FIELDS[number]
export type TitleForm = Record<TitleFormField, string>

export const TITLE_NUMERIC_FIELDS: readonly TitleFormField[] = [
    'runtime_minutes',
    'tmdb_id',
    'chronology_index',
    'story_order',
    'season_number',
    'mcu_relevance_score',
]

export function emptyTitleForm(): TitleForm {
    const form = Object.fromEntries(TITLE_FORM_FIELDS.map(field => [field, ''])) as TitleForm
    form.type = 'movie'
    form.release_status = 'announced'
    form.canon_level = 'core'
    form.universe_code = 'earth-616'
    return form
}

export function titleToForm(row: AdminTitleRow): TitleForm {
    const form = emptyTitleForm()
    for (const field of TITLE_FORM_FIELDS) {
        const value = row[field]
        form[field] = value === null || value === undefined ? '' : String(value)
    }
    if (!row.universe_code) form.universe_code = 'earth-616'
    return form
}

/** Main-saga phase whose release years contain `year` ("2015" -> Phase 2); null when none does. */
export function expectedPhaseForYear(year: number): PhaseLabel | null {
    const main: PhaseLabel[] = ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4', 'Phase 5', 'Phase 6']
    return main.find((phase) => {
        const range = PHASE_RELEASE_YEARS[phase]
        return year >= range.from && year <= range.to
    }) ?? null
}

/** "Phase 2" -> "2", "Pre-Phase 1" -> "Pre-1". */
export function shortPhaseLabel(label: string | null): string {
    if (!label) return ''
    return label.replace('Pre-Phase ', 'Pre-').replace('Phase ', '')
}
