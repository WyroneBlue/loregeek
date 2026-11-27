import { z } from 'zod'
import { codeSchema, hexColorSchema, nonEmptyString } from './common'

/**
 * A collectible hidden somewhere in the app (the Infinity Stones for the MCU;
 * later Cap's shield, Mjolnir, or another franchise's items). Collectibles are
 * data: the `collectibles` table, managed in the admin panel. Discoveries are
 * stored in `easter_egg_discoveries` under the same `code`.
 *
 * Where it hides (`placement`):
 * - `random`: every day in another area of the app (utils/collectibleHunt.ts),
 *   and in that area at another slot every visit;
 * - `fixed`: always in `area`, at `slot` (or at a random slot of that area
 *   when `slot` is null).
 * Areas and their slots are the ones in COLLECTIBLE_AREAS
 * (shared/catalog/collectibles.ts): slots exist in code, so the admin picks
 * from that list.
 */

/** Locales the app ships (i18n/locales); `en` is the required fallback name. */
export const COLLECTIBLE_LOCALES = ['nl', 'en', 'es', 'it', 'pt', 'tr', 'ja', 'zh', 'ar'] as const
export type CollectibleLocale = (typeof COLLECTIBLE_LOCALES)[number]

export const collectibleNamesSchema = z.strictObject({
    en: nonEmptyString,
    nl: nonEmptyString.optional(),
    es: nonEmptyString.optional(),
    it: nonEmptyString.optional(),
    pt: nonEmptyString.optional(),
    tr: nonEmptyString.optional(),
    ja: nonEmptyString.optional(),
    zh: nonEmptyString.optional(),
    ar: nonEmptyString.optional(),
})

/** The 3D model of an item: a GLB under /models/ and the node in it that holds this item. */
export const collectibleModelSchema = z.strictObject({
    url: z.string().regex(/^\/models\/[a-z0-9][a-z0-9/_-]*\.glb$/, 'Expected a /models/….glb path'),
    node: nonEmptyString.max(120),
})

export const collectiblePlacementSchema = z.discriminatedUnion('mode', [
    z.strictObject({ mode: z.literal('random') }),
    z.strictObject({
        mode: z.literal('fixed'),
        area: codeSchema,
        /** A slot of that area, or null for a random slot of it every visit. */
        slot: codeSchema.nullable(),
    }),
])

export const collectibleSchema = z.strictObject({
    code: codeSchema.max(40),
    /** Franchise code ('mcu'); the set is only hidden in that franchise's app. */
    franchise: codeSchema,
    /**
     * Items of one set complete together (`infinity_stones`: all six give the
     * Snap). A single item (Cap's shield) has a set of its own.
     */
    set: codeSchema.max(40),
    names: collectibleNamesSchema,
    model: collectibleModelSchema,
    /** Its light colour in 3D (the scenes are unlit) and its tint in the UI. */
    colour: hexColorSchema,
    placement: collectiblePlacementSchema,
    sort_order: z.number().int().min(0),
    enabled: z.boolean(),
})

export const collectiblesSchema = z.array(collectibleSchema)

export type CollectibleNames = z.infer<typeof collectibleNamesSchema>
export type CollectibleModel = z.infer<typeof collectibleModelSchema>
export type CollectiblePlacement = z.infer<typeof collectiblePlacementSchema>
export type Collectible = z.infer<typeof collectibleSchema>

/** The name in `locale`, falling back to English. */
export function collectibleName(names: CollectibleNames, locale: string): string {
    return (names as Partial<Record<string, string>>)[locale] ?? names.en
}
