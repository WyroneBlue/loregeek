/**
 * Hard validation for admin writes: required fields, enums and formats only.
 * Editorial rules (release year vs phase and similar) are warnings, see
 * editorialWarnings.ts. Unknown keys are stripped, never written.
 *
 * These describe database rows (ids, not slugs), unlike the data-file schemas.
 */
import { z } from 'zod'
import { isCollectibleArea, isCollectibleSlot, NON_COLLECTIBLE_EXTRA_CODES } from '../catalog/collectibles'
import { badgeCategorySchema, badgeRuleSchema } from './badge'
import { collectibleSchema } from './collectible'
import { codeSchema, isoDateSchema, nonEmptyString, slugSchema } from './common'
import { QUIZ_DIFFICULTIES } from './quizDifficulty'
import {
    CANON_LEVELS,
    MULTIVERSE_UNIVERSE_CODES,
    PHASE_LABELS,
    RELEASE_STATUSES,
    SAGAS,
} from './title'

const positiveId = z.number().int().positive()
const optionalText = z.string().trim().max(10_000).nullable().optional()
/**
 * https only: z.url() alone also accepts javascript:, data: and other schemes
 * (zod 4.6.7), which would end up in href/src attributes.
 */
export const httpsUrlSchema = z.url({ protocol: /^https$/, error: 'Expected an https:// URL' })
const optionalUrl = httpsUrlSchema.nullable().optional()

/** Every partial update must change something. */
function nonEmptyUpdate<T extends z.ZodObject>(schema: T) {
    return schema.partial().refine(value => Object.keys(value).length > 0, { message: 'Nothing to update' })
}

// ---------- route params and queries ----------

export const adminIdParamsSchema = z.object({ id: z.coerce.number().int().positive() })
export const adminConfigKeyParamsSchema = z.object({ key: codeSchema })

// ---------- titles ----------

/** The DB also knows 'short'; the catalogue uses movie/series/special. */
export const ADMIN_TITLE_TYPES = ['movie', 'series', 'special', 'short'] as const
export const ADMIN_UNIVERSE_CODES = ['earth-616', ...MULTIVERSE_UNIVERSE_CODES] as const

const adminTitleShape = z.object({
    franchise_id: positiveId.optional(),
    tmdb_id: positiveId.nullable().optional(),
    type: z.enum(ADMIN_TITLE_TYPES),
    title: nonEmptyString.max(200),
    slug: slugSchema,
    release_date: isoDateSchema.nullable().optional(),
    release_status: z.enum(RELEASE_STATUSES),
    chronology_index: z.number().nullable().optional(),
    story_year: z.string().trim().max(40).nullable().optional(),
    story_order: z.number().nullable().optional(),
    phase: z.enum(PHASE_LABELS).nullable().optional(),
    saga: z.enum(SAGAS).nullable().optional(),
    universe_code: z.enum(ADMIN_UNIVERSE_CODES).nullable().optional(),
    series_key: slugSchema.nullable().optional(),
    season_number: z.number().int().positive().nullable().optional(),
    poster_url: optionalUrl,
    backdrop_url: optionalUrl,
    trailer_url: optionalUrl,
    streaming_url: optionalUrl,
    streaming_platform: z.string().trim().max(80).nullable().optional(),
    overview: optionalText,
    runtime_minutes: z.number().int().positive().nullable().optional(),
    canon_level: z.enum(CANON_LEVELS).optional(),
    mcu_relevance_score: z.number().int().min(1).max(10).nullable().optional(),
    retcon_notes: optionalText,
    retconned_by: z.array(positiveId).nullable().optional(),
    retcon_date: isoDateSchema.nullable().optional(),
})

function seriesIssue(seriesKey: string | null, seasonNumber: number | null, ctx: z.RefinementCtx): void {
    if ((seriesKey === null) !== (seasonNumber === null)) {
        ctx.addIssue({ code: 'custom', path: ['season_number'], message: 'series_key and season_number go together' })
    }
}

/** On create a missing field means null. */
function checkSeriesCreate(value: { series_key?: string | null, season_number?: number | null }, ctx: z.RefinementCtx): void {
    seriesIssue(value.series_key ?? null, value.season_number ?? null, ctx)
}

/** On update only a change of both fields can be checked here; the DB checks the rest. */
function checkSeriesUpdate(value: { series_key?: string | null, season_number?: number | null }, ctx: z.RefinementCtx): void {
    if (value.series_key === undefined || value.season_number === undefined) return
    seriesIssue(value.series_key, value.season_number, ctx)
}

export const adminTitleCreateSchema = adminTitleShape.superRefine(checkSeriesCreate)
export const adminTitleUpdateSchema = nonEmptyUpdate(adminTitleShape).superRefine(checkSeriesUpdate)

// ---------- quiz questions ----------

const adminQuizShape = z.object({
    franchise_id: positiveId.optional(),
    title_id: positiveId,
    question: nonEmptyString.max(500),
    options: z.array(nonEmptyString.max(200)).min(2).max(6),
    /** Wire name for the answer column; the server maps it (the column name never ships to the client). */
    answer_index: z.number().int().min(0),
    difficulty: z.enum(QUIZ_DIFFICULTIES),
})

/** The DB check constraint covers single-field updates; this gives a field error when both arrive. */
function checkQuizAnswer(value: { options?: string[], answer_index?: number }, ctx: z.RefinementCtx): void {
    if (value.options === undefined || value.answer_index === undefined) return
    if (value.answer_index >= value.options.length) {
        ctx.addIssue({ code: 'custom', path: ['answer_index'], message: 'answer_index must point at an option' })
    }
    if (new Set(value.options).size !== value.options.length) {
        ctx.addIssue({ code: 'custom', path: ['options'], message: 'options must be unique' })
    }
}

export const adminQuizCreateSchema = adminQuizShape.superRefine(checkQuizAnswer)
export const adminQuizUpdateSchema = nonEmptyUpdate(adminQuizShape).superRefine(checkQuizAnswer)

// ---------- badges ----------

const adminBadgeShape = z.object({
    code: codeSchema,
    name: nonEmptyString.max(80),
    description: nonEmptyString.max(500),
    icon: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected an icon key'),
    category: badgeCategorySchema,
    rule: badgeRuleSchema,
    sort_order: z.number().int().positive(),
    xp: z.number().int().min(0).max(10_000).optional(),
})

export const adminBadgeCreateSchema = adminBadgeShape
export const adminBadgeUpdateSchema = nonEmptyUpdate(adminBadgeShape)

// ---------- collectibles ----------

/**
 * The contract (collectible.ts) plus what only the catalogue knows: a fixed
 * place must be an area and slot that exist in code (COLLECTIBLE_AREAS), and
 * the code may not be one of the extras that are not collectibles. Create and
 * update both send the whole item; unknown keys are rejected (strict contract).
 */
export const adminCollectibleSchema = collectibleSchema.superRefine((value, ctx) => {
    if ((NON_COLLECTIBLE_EXTRA_CODES as readonly string[]).includes(value.code)) {
        ctx.addIssue({ code: 'custom', path: ['code'], message: 'Code belongs to another extra' })
    }
    if (value.placement.mode !== 'fixed') return
    const { area, slot } = value.placement
    if (!isCollectibleArea(area)) {
        ctx.addIssue({ code: 'custom', path: ['placement', 'area'], message: 'Unknown area' })
        return
    }
    if (slot !== null && !isCollectibleSlot(area, slot)) {
        ctx.addIssue({ code: 'custom', path: ['placement', 'slot'], message: 'Unknown slot for this area' })
    }
})

// ---------- ticket providers ----------

const adminProviderShape = z.object({
    code: slugSchema,
    name: nonEmptyString.max(80),
    base_url: optionalUrl,
    logo_url: optionalUrl,
    country_codes: z.array(z.string().regex(/^[A-Z]{2}$/, 'Expected an ISO country code')).min(1),
    is_active: z.boolean().optional(),
})

export const adminProviderCreateSchema = adminProviderShape
export const adminProviderUpdateSchema = nonEmptyUpdate(adminProviderShape)

// ---------- context summaries (recaps) ----------

export const SUMMARY_STATUSES = ['draft', 'published'] as const
export const SPOILER_LEVELS = ['safe', 'mild', 'heavy'] as const

const adminSummaryShape = z.object({
    title_id: positiveId,
    summary_text: z.string().trim().min(1).max(20_000).nullable().optional(),
    prerequisite_title_ids: z.array(positiveId).nullable().optional(),
    key_characters: z.array(nonEmptyString).nullable().optional(),
    key_events: z.array(nonEmptyString).nullable().optional(),
    spoiler_level: z.enum(SPOILER_LEVELS).optional(),
    /** New recaps from the admin start as drafts. */
    status: z.enum(SUMMARY_STATUSES).default('draft'),
})

export const adminSummaryCreateSchema = adminSummaryShape
export const adminSummaryUpdateSchema = nonEmptyUpdate(adminSummaryShape.extend({ status: z.enum(SUMMARY_STATUSES) }))

/**
 * "Concept laten schrijven": the AI result is always stored as a draft. The
 * status field only accepts 'draft', so a client can never publish this way.
 */
export const adminRecapDraftSchema = z.object({
    title_id: positiveId,
    status: z.literal('draft').default('draft'),
    locale: z.enum(['nl', 'en']).default('nl'),
})

/** Publishing a draft replaces the published recap of the same title. */
export const adminRecapPublishSchema = z.object({
    id: positiveId,
})

// ---------- quiz spoiler check (warning only) ----------

export const adminQuizCheckSchema = z.object({
    title_id: positiveId,
    question: z.string().max(500),
    options: z.array(z.string().max(200)).max(6),
})

export interface AdminQuizSpoilerWarning {
    term: string
    /** Slug and name of the later title that introduces the term. */
    introducedBy: string
    introducedByTitle: string
}

// ---------- TMDB enrich ----------

/** Without a title_id every title without a poster is enriched. */
export const adminEnrichSchema = z.object({
    title_id: positiveId.optional(),
})

// ---------- app config ----------

/** Known keys get a value schema; other keys accept any JSON value. */
export const CONFIG_VALUE_SCHEMAS: Readonly<Record<string, z.ZodType>> = {
    features: z.record(z.string(), z.boolean()),
    spoilerguard_url: z.union([z.literal(''), httpsUrlSchema]),
}

export const adminConfigBodySchema = z.object({
    value: z.json(),
    description: z.string().trim().max(500).nullable().optional(),
})

// ---------- reviews ----------

export const REVIEW_STATUSES = ['pending', 'approved', 'rejected', 'flagged'] as const

export const adminReviewListQuerySchema = z.object({
    status: z.enum(REVIEW_STATUSES).optional(),
})

export const adminReviewUpdateSchema = z.object({
    status: z.enum(['approved', 'rejected']),
})

export type AdminTitleCreate = z.infer<typeof adminTitleCreateSchema>
export type AdminQuizCreate = z.infer<typeof adminQuizCreateSchema>
export type AdminBadgeCreate = z.infer<typeof adminBadgeCreateSchema>
export type AdminProviderCreate = z.infer<typeof adminProviderCreateSchema>
export type AdminSummaryCreate = z.infer<typeof adminSummaryCreateSchema>
export type AdminRecapDraft = z.infer<typeof adminRecapDraftSchema>

// ---------- overview (response shape of GET /api/admin/overview) ----------

export interface AdminOverview {
    counts: {
        titles: number
        mcuTitles: number
        multiverseTitles: number
        reviewsToCheck: number
        quizQuestions: number
        badges: number
        providers: number
    }
    attention: {
        reviewsFlaggedByAi: number
        reviewsReported: number
        titlesWithoutPoster: number
        mcuTitlesWithoutPoster: number
        multiverseTitlesWithoutPoster: number
        mcuTitlesWithRecap: number
        mcuTitlesWithoutRecap: number
        locationsWithoutSafeText: number
    }
    recentChanges: Array<{
        id: number
        entity: string
        entityId: string | null
        action: 'create' | 'update' | 'delete'
        summary: string | null
        createdAt: string
        admin: string | null
    }>
}
