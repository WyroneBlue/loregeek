import { z } from 'zod'
import { hexColorSchema, nonEmptyString, slugSchema } from './common'

export const LOCATION_TYPES = ['planet', 'realm', 'dimension', 'construct', 'region'] as const
export const locationTypeSchema = z.enum(LOCATION_TYPES)

/** Signature travel effects (design F9pCA); every other place uses the default of its type. */
export const LOCATION_TRANSITION_PRESETS = ['vormir', 'asgard', 'nidavellir', 'quantum', 'sakaar', 'titan', 'knowhere', 'earth'] as const
export const locationTransitionPresetSchema = z.enum(LOCATION_TRANSITION_PRESETS)

const locationObjectSchema = z.strictObject({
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
    /**
     * The name itself gives the story away (New Asgard, The Void...). While
     * spoiler_after_slug is unwatched and the spoiler filter is on, the place
     * shows as "Verborgen plek": no name, neutral text, neutral world, neutral URL.
     */
    name_spoiler: z.boolean().optional(),
    /** Signature travel effect; absent = the default of the location type. */
    transition_preset: locationTransitionPresetSchema.optional(),
})

/** A name lock needs a title that lifts it. */
export const locationSchema = locationObjectSchema.refine(
    location => location.name_spoiler !== true || location.spoiler_after_slug !== null,
    { message: 'name_spoiler requires spoiler_after_slug', path: ['name_spoiler'] },
)

export const locationsSchema = z.array(locationSchema)

export type LocationType = z.infer<typeof locationTypeSchema>
export type LocationTransitionPreset = z.infer<typeof locationTransitionPresetSchema>
export type Location = z.infer<typeof locationSchema>
