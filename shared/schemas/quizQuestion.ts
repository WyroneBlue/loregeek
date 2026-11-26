import { z } from 'zod'
import { nonEmptyString, slugSchema } from './common'
import { phaseLabelSchema } from './title'

import { quizDifficultySchema } from './quizDifficulty'

/**
 * Data-file schema for quiz questions, answers included. Deliberately NOT
 * re-exported from ./index (that barrel is bundled into the client); import it
 * from '#shared/schemas/quizQuestion' in server, seed and test code only.
 */

export const quizQuestionSchema = z
    .strictObject({
        id: z.number().int().positive(),
        phase: phaseLabelSchema,
        title_slug: slugSchema,
        question: nonEmptyString,
        options: z.array(nonEmptyString).min(2).max(6),
        correct_index: z.number().int().min(0),
        difficulty: quizDifficultySchema,
    })
    .refine(q => q.correct_index < q.options.length, {
        message: 'correct_index must point at an option',
        path: ['correct_index'],
    })
    .refine(q => new Set(q.options).size === q.options.length, {
        message: 'options must be unique',
        path: ['options'],
    })

export const quizQuestionsSchema = z.array(quizQuestionSchema)

/** Term -> slug of the title that introduces it; drives the distractor spoiler check. */
export const spoilerTermsSchema = z.record(nonEmptyString, slugSchema)

export type QuizQuestion = z.infer<typeof quizQuestionSchema>
export type SpoilerTerms = z.infer<typeof spoilerTermsSchema>
