import { z } from 'zod'
import { codeSchema, nonEmptyString, slugSchema } from './common'

export const BADGE_CATEGORIES = ['artifact', 'milestone'] as const
export const badgeCategorySchema = z.enum(BADGE_CATEGORIES)

const slugList = z.array(slugSchema).min(1)

/**
 * Badge rules are plain JSON (stored as jsonb in the badges table) with fixed slug lists,
 * so the same rule evaluates identically on client and server, whatever mode the user picks.
 */
export const badgeRuleSchema = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('watch_all'), slugs: slugList }),
    z.strictObject({ type: z.literal('watch_count'), count: z.number().int().positive(), slugs: slugList }),
    z.strictObject({ type: z.literal('watch_any'), count: z.number().int().positive() }),
    z.strictObject({
        type: z.literal('universe_count'),
        count: z.number().int().positive(),
        universes: z.record(slugSchema, slugList),
    }),
    z.strictObject({ type: z.literal('recap_read_all'), slugs: slugList }),
    z.strictObject({ type: z.literal('easter_egg'), code: codeSchema }),
])

export const badgeSchema = z.strictObject({
    code: codeSchema,
    name: nonEmptyString,
    description: nonEmptyString,
    /** Icon key mapped to an icon component in the UI; never an emoji. */
    icon: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected an icon key'),
    category: badgeCategorySchema,
    xp: z.number().int().positive(),
    rule: badgeRuleSchema,
    sort_order: z.number().int().positive(),
})

export const badgesSchema = z.array(badgeSchema)

export type BadgeCategory = z.infer<typeof badgeCategorySchema>
export type BadgeRule = z.infer<typeof badgeRuleSchema>
export type Badge = z.infer<typeof badgeSchema>
