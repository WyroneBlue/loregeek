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
