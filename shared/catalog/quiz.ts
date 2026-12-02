import { XP_VALUES } from '../xp'
import type { PhaseLabel } from '../schemas/title'
import { MAIN_PHASES, type MainPhase } from './phases'

/**
 * Columns the client selects from quiz_questions. The answer column is not
 * granted to anon/authenticated, so select('*') fails (build plan 8.6): the
 * client always names its columns, and answers only come back from
 * fn_answer_quiz. `titles(slug)` maps each question to its title.
 */
export const QUIZ_INDEX_COLUMNS = 'id, title_id, titles(slug)'
export const QUIZ_QUESTION_COLUMNS = 'id, title_id, question, options, difficulty, titles(slug)'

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

/** A question as the hub needs it: which title it belongs to. */
export interface QuizIndexEntry {
    id: number
    title_slug: string
}

/** A playable question (no answer: that only comes back from fn_answer_quiz). */
export interface QuizQuestionView extends QuizIndexEntry {
    question: string
    options: string[]
}

function slugOfEmbed(titles: unknown): string | null {
    const title = Array.isArray(titles) ? titles[0] : titles
    const slug = (title as { slug?: unknown } | null)?.slug
    return typeof slug === 'string' ? slug : null
}

/** Rows of select(QUIZ_INDEX_COLUMNS) -> index entries (rows without a title are dropped). */
export function indexFromRows(rows: readonly unknown[]): QuizIndexEntry[] {
    return rows.flatMap((row) => {
        const value = row as { id?: unknown, titles?: unknown }
        const slug = slugOfEmbed(value.titles)
        return typeof value.id === 'number' && slug ? [{ id: value.id, title_slug: slug }] : []
    })
}

/** Rows of select(QUIZ_QUESTION_COLUMNS) -> playable questions. */
export function questionsFromRows(rows: readonly unknown[]): QuizQuestionView[] {
    return rows.flatMap((row) => {
        const value = row as { id?: unknown, question?: unknown, options?: unknown, titles?: unknown }
        const slug = slugOfEmbed(value.titles)
        const options = Array.isArray(value.options) && value.options.every(o => typeof o === 'string') ? value.options as string[] : null
        return typeof value.id === 'number' && slug && typeof value.question === 'string' && options
            ? [{ id: value.id, title_slug: slug, question: value.question, options }]
            : []
    })
}

export interface QuizTitle {
    slug: string
    phase: PhaseLabel | null
}

export interface PhaseQuizSummary {
    phase: MainPhase
    /** Questions about titles in this phase. */
    total: number
    /** Questions about watched titles (playable). */
    unlocked: number
    /**
     * The first unwatched title in this phase (in the given order) that has
     * questions. It is the only unwatched title the hub and result screen name.
     */
    nextSlug: string | null
    /** Number of questions that unlock with `nextSlug`. */
    nextCount: number
}

/**
 * Per main phase: how many questions exist, how many are unlocked by watched
 * titles, and which single title unlocks the next ones. `titles` must be in
 * viewing order; questions of titles outside the list are ignored.
 */
export function phaseQuizSummaries(
    index: readonly QuizIndexEntry[],
    titles: readonly QuizTitle[],
    watched: ReadonlySet<string>,
): PhaseQuizSummary[] {
    const perTitle = new Map<string, number>()
    for (const entry of index) perTitle.set(entry.title_slug, (perTitle.get(entry.title_slug) ?? 0) + 1)
    return MAIN_PHASES.map((phase) => {
        let total = 0
        let unlocked = 0
        let nextSlug: string | null = null
        let nextCount = 0
        for (const title of titles) {
            if (title.phase !== phase) continue
            const count = perTitle.get(title.slug) ?? 0
            if (count === 0) continue
            total += count
            if (watched.has(title.slug)) unlocked += count
            else if (nextSlug === null) {
                nextSlug = title.slug
                nextCount = count
            }
        }
        return { phase, total, unlocked, nextSlug, nextCount }
    })
}

export type PhaseQuizState = 'empty' | 'locked' | 'open'

export function phaseQuizState(summary: PhaseQuizSummary): PhaseQuizState {
    if (summary.total === 0) return 'empty'
    return summary.unlocked > 0 ? 'open' : 'locked'
}

/** The questions of one round: unlocked questions of the phase, in title order, then by id. */
export function roundQuestions<T extends QuizIndexEntry>(
    questions: readonly T[],
    titles: readonly QuizTitle[],
    phase: MainPhase,
    watched: ReadonlySet<string>,
): T[] {
    const position = new Map<string, number>()
    titles.forEach((title, i) => {
        if (title.phase === phase) position.set(title.slug, i)
    })
    return questions
        .filter(q => position.has(q.title_slug) && watched.has(q.title_slug))
        .sort((a, b) => (position.get(a.title_slug)! - position.get(b.title_slug)!) || a.id - b.id)
}

/** What fn_answer_quiz returns (jsonb), parsed defensively. */
export interface QuizAnswerResult {
    correct: boolean
    /** Index of the right option. */
    correctOption: number
    /** True when this was the user's first answer to the question. */
    firstAttempt: boolean
    /** XP the server actually wrote (25 or 0). */
    xpAwarded: number
}

export function parseAnswerResult(raw: unknown): QuizAnswerResult | null {
    if (!raw || typeof raw !== 'object') return null
    const value = raw as Record<string, unknown>
    if (typeof value.correct !== 'boolean' || typeof value.correct_option !== 'number') return null
    return {
        correct: value.correct,
        correctOption: value.correct_option,
        firstAttempt: value.first_attempt === true,
        xpAwarded: typeof value.xp_awarded === 'number' ? value.xp_awarded : 0,
    }
}

export interface QuizRoundAnswer {
    questionId: number
    chosen: number
    correct: boolean
    correctOption: number
    /** XP this answer earned in the client state (0 on any retry). */
    xp: number
}

export interface QuizRound {
    answers: QuizRoundAnswer[]
    /** XP earned in this round. */
    xp: number
    correct: number
}

export function emptyRound(): QuizRound {
    return { answers: [], xp: 0, correct: 0 }
}

/**
 * Adds one answer to the round. XP only counts when the server says it was a
 * correct first attempt and actually wrote the XP; a retry ("Opnieuw") or a
 * question answered in an earlier round never adds XP, whatever the server
 * returns for xp_awarded.
 */
export function recordAnswer(round: QuizRound, questionId: number, chosen: number, result: QuizAnswerResult): QuizRound {
    const earned = result.firstAttempt && result.correct ? Math.min(result.xpAwarded, XP_VALUES.quiz_correct) : 0
    const answer: QuizRoundAnswer = { questionId, chosen, correct: result.correct, correctOption: result.correctOption, xp: Math.max(0, earned) }
    const answers = [...round.answers.filter(a => a.questionId !== questionId), answer]
    return {
        answers,
        xp: answers.reduce((sum, a) => sum + a.xp, 0),
        correct: answers.filter(a => a.correct).length,
    }
}

/** A retry ("Opnieuw") starts a fresh round: no answers and no XP carried over. */
export function retryRound(): QuizRound {
    return emptyRound()
}

/** Most questions in one "Alle fases" round. */
export const MIXED_ROUND_SIZE = 10

/** Small deterministic PRNG (mulberry32): the same seed always gives the same order. */
function seededRandom(seed: number): () => number {
    let state = seed >>> 0
    return () => {
        state = (state + 0x6D2B79F5) >>> 0
        let t = state
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

/** Fisher-Yates shuffle driven by a seed; the input is not changed. */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
    const random = seededRandom(seed)
    const result = [...items]
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        ;[result[i], result[j]] = [result[j]!, result[i]!]
    }
    return result
}

/**
 * The questions of an "Alle fases" round: unlocked questions of every main
 * phase, the ones never answered first, each group shuffled with the seed,
 * capped at `size`. Only watched titles count, exactly as in a phase round.
 */
export function mixedRoundQuestions<T extends QuizIndexEntry>(
    questions: readonly T[],
    titles: readonly QuizTitle[],
    watched: ReadonlySet<string>,
    answered: ReadonlySet<number>,
    seed: number,
    size = MIXED_ROUND_SIZE,
): T[] {
    const inMainPhase = new Set(titles.filter(t => t.phase !== null && (MAIN_PHASES as readonly string[]).includes(t.phase)).map(t => t.slug))
    const playable = questions.filter(q => inMainPhase.has(q.title_slug) && watched.has(q.title_slug))
    const fresh = playable.filter(q => !answered.has(q.id))
    const seen = playable.filter(q => answered.has(q.id))
    return [...seededShuffle(fresh, seed), ...seededShuffle(seen, seed + 1)].slice(0, size)
}

/** The "Alle fases" card: the phase summaries added up, naming one title at most. */
export function allPhasesSummary(summaries: readonly PhaseQuizSummary[]): Omit<PhaseQuizSummary, 'phase'> {
    const first = summaries.find(s => s.nextSlug !== null)
    return {
        total: summaries.reduce((sum, s) => sum + s.total, 0),
        unlocked: summaries.reduce((sum, s) => sum + s.unlocked, 0),
        nextSlug: first?.nextSlug ?? null,
        nextCount: first?.nextCount ?? 0,
    }
}

/** Unanswered unlocked questions: what the "Alle fases" round puts first. */
export function freshUnlockedCount(
    questions: readonly QuizIndexEntry[],
    titles: readonly QuizTitle[],
    watched: ReadonlySet<string>,
    answered: ReadonlySet<number>,
): number {
    return mixedRoundQuestions(questions, titles, watched, answered, 0, Number.POSITIVE_INFINITY).filter(q => !answered.has(q.id)).length
}

export interface QuizTotals {
    answered: number
    correct: number
    /** Percentage 0-100, null when nothing was answered yet. */
    score: number | null
}

/**
 * Totals over the user's first attempts (quiz_answers rows). A retry never
 * changes them, so they match the XP the server gave.
 */
export function quizTotals(rows: readonly { first_correct: boolean }[]): QuizTotals {
    const answered = rows.length
    const correct = rows.filter(r => r.first_correct).length
    return { answered, correct, score: answered === 0 ? null : Math.round((correct / answered) * 100) }
}
