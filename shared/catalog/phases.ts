import { PHASE_LABELS, type PhaseLabel, type Saga } from '../schemas/title'

/** The six numbered phases of the main story, in order. */
export const MAIN_PHASES = ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4', 'Phase 5', 'Phase 6'] as const satisfies readonly PhaseLabel[]
export type MainPhase = (typeof MAIN_PHASES)[number]

export interface PhasedTitle {
    phase: PhaseLabel | null
}

export function phaseNumber(phase: PhaseLabel | null): number | null {
    const match = phase?.match(/^Phase (\d)$/)
    return match ? Number(match[1]) : null
}

/**
 * Groups titles per phase label (in canonical phase order), keeping title
 * order inside each group. Titles without a phase (announced, but Marvel has
 * not named their phase yet) come last, under null.
 */
export function groupByPhase<T extends PhasedTitle>(titles: readonly T[]): Map<PhaseLabel | null, T[]> {
    const groups = new Map<PhaseLabel | null, T[]>()
    for (const label of PHASE_LABELS) groups.set(label, [])
    groups.set(null, [])
    for (const title of titles) groups.get(title.phase)?.push(title)
    for (const [label, list] of groups) {
        if (list.length === 0) groups.delete(label)
    }
    return groups
}

export function countByPhase<T extends PhasedTitle>(titles: readonly T[]): Partial<Record<PhaseLabel, number>> {
    const counts: Partial<Record<PhaseLabel, number>> = {}
    for (const [label, list] of groupByPhase(titles)) if (label) counts[label] = list.length
    return counts
}

export function titlesInSaga<T extends { saga: Saga | null }>(titles: readonly T[], saga: Saga): T[] {
    return titles.filter(title => title.saga === saga)
}
