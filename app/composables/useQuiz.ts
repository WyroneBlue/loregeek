import {
    indexFromRows,
    parseAnswerResult,
    questionsFromRows,
    QUIZ_INDEX_COLUMNS,
    QUIZ_QUESTION_COLUMNS,
    type QuizAnswerResult,
    type QuizIndexEntry,
    type QuizQuestionView,
} from '#shared/catalog'
import type { Database } from '~~/types/supabase'

/**
 * Quiz data access. Questions come from Supabase with explicit columns (the
 * answer column is not granted, so a star select would fail); answers are
 * checked only by fn_answer_quiz, which needs a session and a watched title.
 * Nothing about the quiz is bundled: offline there is no quiz.
 */
export function useQuiz() {
    const client = useSupabaseClient<Database>()
    /** Session cache of the index, shared by the hub and the round page. */
    const cachedIndex = useState<QuizIndexEntry[] | null>('quiz-index', () => null)

    /** Every question id with its title (counts per phase; no question text). */
    async function fetchIndex(force = false): Promise<QuizIndexEntry[]> {
        if (cachedIndex.value && !force) return cachedIndex.value
        const { data, error } = await client.from('quiz_questions').select(QUIZ_INDEX_COLUMNS).order('id')
        if (error) throw error
        cachedIndex.value = indexFromRows(data ?? [])
        return cachedIndex.value
    }

    /** Text and options of the given questions (only ever unlocked ones). */
    async function fetchQuestions(ids: readonly number[]): Promise<QuizQuestionView[]> {
        if (ids.length === 0) return []
        const { data, error } = await client.from('quiz_questions').select(QUIZ_QUESTION_COLUMNS).in('id', [...ids])
        if (error) throw error
        return questionsFromRows(data ?? [])
    }

    /** Question ids the user answered before (any round): retries earn no XP. */
    async function fetchAnsweredIds(userId: string): Promise<Set<number>> {
        const { data, error } = await client.from('quiz_answers').select('question_id').eq('user_id', userId)
        if (error) throw error
        return new Set((data ?? []).map(row => row.question_id))
    }

    /** The user's first attempts (read-own): totals and "never answered" both come from here. */
    async function fetchAnswerStats(userId: string): Promise<{ question_id: number, first_correct: boolean }[]> {
        const { data, error } = await client.from('quiz_answers').select('question_id, first_correct').eq('user_id', userId)
        if (error) throw error
        return data ?? []
    }

    async function answer(questionId: number, option: number): Promise<QuizAnswerResult> {
        const { data, error } = await client.rpc('fn_answer_quiz', { p_question_id: questionId, p_answer: option })
        if (error) throw error
        const result = parseAnswerResult(data)
        if (!result) throw new Error('Unexpected fn_answer_quiz result')
        return result
    }

    return { fetchIndex, fetchQuestions, fetchAnsweredIds, fetchAnswerStats, answer }
}
