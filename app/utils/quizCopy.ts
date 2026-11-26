import { phaseQuizState, type PhaseQuizSummary } from '#shared/catalog'

type Translate = (key: string, values?: Record<string, unknown>, plural?: number) => string

/**
 * Status line of a hub phase card (soeRZ). A locked phase names exactly one
 * title, the one that unlocks it (`nextSlug`); no other unwatched title is
 * ever named.
 */
export function phaseStatusText(summary: PhaseQuizSummary, t: Translate, titleOf: (slug: string) => string): string {
    const state = phaseQuizState(summary)
    if (state === 'empty') return t('quiz.noQuestions')
    if (state === 'locked' && summary.nextSlug) {
        return t('quiz.lockedNext', { unlocked: summary.unlocked, total: summary.total, title: titleOf(summary.nextSlug) })
    }
    return t('quiz.unlocked', { unlocked: summary.unlocked, total: summary.total })
}

/** Result screen line: which title unlocks the next questions of this phase (null when none). */
export function unlockNextText(summary: PhaseQuizSummary | undefined, phaseName: string, t: Translate, titleOf: (slug: string) => string): string | null {
    if (!summary?.nextSlug) return null
    return t('quiz.result.unlockNext', { title: titleOf(summary.nextSlug), n: summary.nextCount, phase: phaseName }, summary.nextCount)
}
