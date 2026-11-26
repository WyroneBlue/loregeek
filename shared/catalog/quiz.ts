import { XP_VALUES } from '../xp'

export interface QuizQuestionLike {
    id: number
    title_slug: string
    question: string
    options: readonly string[]
}

/** Only questions about watched titles are offered. */
export function questionsForWatched<T extends Pick<QuizQuestionLike, 'title_slug'>>(
    questions: readonly T[],
    watched: ReadonlySet<string>,
): T[] {
    return questions.filter(q => watched.has(q.title_slug))
}

export interface QuizAttempt {
    correct: boolean
    /** True only for the user's very first answer to this question. */
    firstAttempt: boolean
}

/** XP is earned once: a correct answer on the first attempt. Retries never earn XP. */
export function quizXp(attempt: QuizAttempt): number {
    return attempt.correct && attempt.firstAttempt ? XP_VALUES.quiz_correct : 0
}

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Case-insensitive whole-term match that treats any letter or digit as part of a word. */
export function termPattern(term: string): RegExp {
    return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, 'iu')
}

export interface SpoilerLeak {
    questionId: number
    term: string
    introducedBy: string
    text: string
}

/**
 * Finds terms in a question or its options that a later title introduces.
 * "Later" is measured in the given order (release order by default in the app),
 * relative to the title the question belongs to.
 */
export function findQuizSpoilerLeaks(
    questions: readonly QuizQuestionLike[],
    spoilerTerms: Readonly<Record<string, string>>,
    order: ReadonlyMap<string, number>,
): SpoilerLeak[] {
    const patterns = Object.entries(spoilerTerms).map(([term, slug]) => ({ term, slug, pattern: termPattern(term) }))
    const leaks: SpoilerLeak[] = []
    for (const q of questions) {
        const questionPosition = order.get(q.title_slug)
        if (questionPosition === undefined) continue
        for (const text of [q.question, ...q.options]) {
            for (const { term, slug, pattern } of patterns) {
                const introducedAt = order.get(slug)
                if (introducedAt !== undefined && introducedAt > questionPosition && pattern.test(text)) {
                    leaks.push({ questionId: q.id, term, introducedBy: slug, text })
                }
            }
        }
    }
    return leaks
}
