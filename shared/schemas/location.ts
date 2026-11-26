import { z } from 'zod'
import { hexColorSchema, nonEmptyString, slugSchema } from './common'

export const LOCATION_TYPES = ['planet', 'realm', 'dimension', 'construct', 'region'] as const
export const locationTypeSchema = z.enum(LOCATION_TYPES)

export const locationSchema = z.strictObject({
    id: slugSchema,
    name: nonEmptyString,
    type: locationTypeSchema,
    realm: nonEmptyString.nullable(),
    universe_code: slugSchema.nullable(),
    /** Spoiler-free base text, always visible. */
    description_safe: nonEmptyString,
    /** Extended text, only visible once spoiler_after_slug is watched or the spoiler filter is off. */
    description: nonEmptyString,
    spoiler_after_slug: slugSchema.nullable(),
    color: hexColorSchema,
    position_3d: z.tuple([z.number(), z.number(), z.number()]),
    radius: z.number().positive(),
    parent_code: slugSchema.nullable(),
    title_slugs: z.array(slugSchema),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
})

export const locationsSchema = z.array(locationSchema)

export type LocationType = z.infer<typeof locationTypeSchema>
export type Location = z.infer<typeof locationSchema>
