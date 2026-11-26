/**
 * Quiz questions (with their answers) and spoiler terms. Server, seed and
 * tests only: this module must never be imported from app/, so correct_index
 * never ships to the client. The client loads questions from the database
 * without correct_index and checks answers through fn_answer_quiz.
 */
import quizQuestionsJson from '../../data/quiz-questions.json'
import spoilerTermsJson from '../../data/spoiler-terms.json'
import {
    quizQuestionsSchema,
    spoilerTermsSchema,
    type QuizQuestion,
    type SpoilerTerms,
} from '../../shared/schemas/quizQuestion'

export const quizQuestions: readonly QuizQuestion[] = quizQuestionsSchema.parse(quizQuestionsJson)
export const spoilerTerms: Readonly<SpoilerTerms> = spoilerTermsSchema.parse(spoilerTermsJson)
