import { z } from 'zod'
import { hexColorSchema, nonEmptyString, slugSchema } from './common'

export const timelineBranchSchema = z.strictObject({
    id: slugSchema,
    event_name: nonEmptyString,
    description: nonEmptyString,
    source_title_slug: slugSchema,
    chronology_point: z.number(),
    branch_universe_code: slugSchema.nullable(),
    is_nexus_event: z.boolean(),
    is_pruned: z.boolean(),
    color: hexColorSchema,
})
export const timelineBranchesSchema = z.array(timelineBranchSchema)

export type TimelineBranch = z.infer<typeof timelineBranchSchema>
