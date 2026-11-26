import { z } from 'zod'
import { nonEmptyString, slugSchema } from './common'

export const contextSummarySchema = z.strictObject({
    title_slug: slugSchema,
    prerequisite_slugs: z.array(slugSchema),
    /** Null for a stub that only carries prerequisites (no published recap yet). */
    summary: nonEmptyString.nullable(),
    key_characters: z.array(nonEmptyString),
    key_events: z.array(nonEmptyString),
})

export const contextSummariesSchema = z.array(contextSummarySchema)

export type ContextSummary = z.infer<typeof contextSummarySchema>
