import { z } from 'zod'

export const QUIZ_DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export const quizDifficultySchema = z.enum(QUIZ_DIFFICULTIES)

export type QuizDifficulty = z.infer<typeof quizDifficultySchema>
