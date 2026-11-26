import { z } from 'zod'
import { hexColorSchema, nonEmptyString, slugSchema } from './common'

export const universeSchema = z.strictObject({
    id: slugSchema,
    code: slugSchema,
    name: nonEmptyString,
    designation: nonEmptyString,
    description: nonEmptyString,
    color: hexColorSchema,
    is_sacred: z.boolean(),
    branch_from: slugSchema.nullable(),
    title_slugs: z.array(slugSchema),
})
export const universesSchema = z.array(universeSchema)

export type Universe = z.infer<typeof universeSchema>
