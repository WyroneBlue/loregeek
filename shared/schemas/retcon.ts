import { z } from 'zod'
import { nonEmptyString, slugSchema } from './common'

export const RETCON_TYPES = ['canon_change', 'timeline_shift', 'character_change'] as const

export const retconSchema = z.strictObject({
    source_slug: slugSchema,
    affected_slug: slugSchema,
    description: nonEmptyString,
    retcon_type: z.enum(RETCON_TYPES),
}).refine(retcon => retcon.source_slug !== retcon.affected_slug, { message: 'A retcon cannot point at its own title' })
export const retconsSchema = z.array(retconSchema)

export type RetconType = (typeof RETCON_TYPES)[number]
export type Retcon = z.infer<typeof retconSchema>
