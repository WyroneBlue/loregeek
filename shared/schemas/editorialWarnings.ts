/**
 * Editorial rules: things that are probably wrong but may be intentional.
 * They never block a save (hard validation lives in the Zod schemas); the
 * admin sees them as warnings. Messages are keys for the admin UI's i18n.
 */
import type { PhaseLabel, Saga } from './title'

export interface EditorialWarning {
    field: string
    code: string
    /** Values the UI can interpolate into the translated message. */
    params?: Record<string, string | number>
}

/** Release years per phase, inclusive. Phases overlap at their edges. */
export const PHASE_RELEASE_YEARS: Readonly<Record<PhaseLabel, { from: number, to: number }>> = {
    'Pre-Phase 1': { from: 1900, to: 2007 },
    'Phase 1': { from: 2008, to: 2012 },
    'Phase 2': { from: 2013, to: 2015 },
    'Phase 3': { from: 2016, to: 2019 },
    'Pre-Phase 4': { from: 2015, to: 2019 },
    'Phase 4': { from: 2021, to: 2022 },
    'Phase 5': { from: 2023, to: 2025 },
    'Phase 6': { from: 2025, to: 2100 },
    'Phase 1-5': { from: 2013, to: 2020 },
}

/** The saga each phase belongs to; phases without an entry have no rule. */
export const PHASE_SAGA: Readonly<Partial<Record<PhaseLabel, Saga>>> = {
    'Phase 1': 'Infinity Saga',
    'Phase 2': 'Infinity Saga',
    'Phase 3': 'Infinity Saga',
    'Phase 4': 'Multiverse Saga',
    'Phase 5': 'Multiverse Saga',
    'Phase 6': 'Multiverse Saga',
    'Pre-Phase 4': 'Netflix Saga',
    'Phase 1-5': 'ABC Saga',
}

export interface TitleWarningInput {
    phase?: string | null
    saga?: string | null
    release_date?: string | null
    universe_code?: string | null
}

function isPhase(value: string): value is PhaseLabel {
    return value in PHASE_RELEASE_YEARS
}

export function titleEditorialWarnings(title: TitleWarningInput): EditorialWarning[] {
    const warnings: EditorialWarning[] = []
    const phase = title.phase ?? null

    if (phase !== null && isPhase(phase) && title.release_date) {
        const year = Number(title.release_date.slice(0, 4))
        const range = PHASE_RELEASE_YEARS[phase]
        if (year < range.from || year > range.to) {
            warnings.push({ field: 'phase', code: 'phaseReleaseYearMismatch', params: { phase, year } })
        }
    }

    if (phase !== null && isPhase(phase) && title.saga) {
        const expected = PHASE_SAGA[phase]
        if (expected !== undefined && expected !== title.saga) {
            warnings.push({ field: 'saga', code: 'sagaPhaseMismatch', params: { phase, saga: title.saga, expected } })
        }
    }

    const multiverse = title.universe_code != null && title.universe_code !== 'earth-616'
    if (multiverse && (phase !== null || title.saga)) {
        warnings.push({ field: 'universe_code', code: 'multiverseWithPhase' })
    }

    return warnings
}

export interface SummaryWarningInput {
    status?: string | null
    summary_text?: string | null
}

export function summaryEditorialWarnings(summary: SummaryWarningInput): EditorialWarning[] {
    if (summary.status === 'published' && !summary.summary_text) {
        return [{ field: 'summary_text', code: 'publishedWithoutText' }]
    }
    return []
}
