import type { PhaseLabel, Saga, TitleType } from '#shared/schemas'

/** Data phase label -> i18n key under timeline.phase.* */
const PHASE_KEYS: Record<PhaseLabel, string> = {
    'Pre-Phase 1': 'pre1',
    'Phase 1': 'p1',
    'Phase 2': 'p2',
    'Phase 3': 'p3',
    'Pre-Phase 4': 'pre4',
    'Phase 4': 'p4',
    'Phase 5': 'p5',
    'Phase 6': 'p6',
    'Phase 1-5': 'p1to5',
}

/** Stable key per phase group, also used for the anchor id (#phase-p1). */
export function phaseKey(phase: PhaseLabel | null): string {
    return phase ? PHASE_KEYS[phase] : 'none'
}

export const phaseLabelKey = (phase: PhaseLabel | null) => `timeline.phase.${phaseKey(phase)}`

const SAGA_KEYS: Record<Saga, string> = {
    'Infinity Saga': 'infinity',
    'Multiverse Saga': 'multiverse',
    'Netflix Saga': 'netflix',
    'ABC Saga': 'abc',
}

export const sagaLabelKey = (saga: Saga) => `timeline.saga.${SAGA_KEYS[saga]}`

/** Singular type for meta lines ("Film"). */
export const typeLabelKey = (type: TitleType) => `timeline.type.${type}`

/** Plural type for filter chips ("Films"). */
export const typesLabelKey = (type: TitleType) => `timeline.types.${type}`

type Translate = (key: string, params?: Record<string, unknown>) => string

/** Joins values as "films or series" in the active locale. */
function orList(values: string[], locale: string): string {
    if (values.length < 2) return values[0] ?? ''
    try {
        return new Intl.ListFormat(locale, { type: 'disjunction' }).format(values)
    }
    catch {
        return values.join(', ')
    }
}

/**
 * Empty-state title that names the active filters (review decision after
 * phase 2): "Je hebt geen series in je wachtrij", "Geen specials in de ABC
 * Saga". Several statuses at once fall back to the generic title.
 */
export function emptyFilterTitle(
    filters: { types: readonly TitleType[], statuses: readonly string[], sagas: readonly Saga[], characters?: readonly string[], teams?: readonly string[] },
    t: Translate,
    locale: string,
): string {
    // Character and team filters: names would make the sentence long, so the generic title.
    if (filters.statuses.length > 1 || filters.characters?.length || filters.teams?.length) return t('timeline.empty.title')
    let what = filters.types.length
        ? orList(filters.types.map(type => t(`timeline.empty.subject.${type}`)), locale)
        : t('timeline.empty.subject.titles')
    if (filters.sagas.length) {
        what = t('timeline.empty.inSaga', { what, saga: orList(filters.sagas.map(saga => t(sagaLabelKey(saga))), locale) })
    }
    const status = filters.statuses[0] ?? 'any'
    return t(`timeline.empty.named.${status}`, { what })
}
