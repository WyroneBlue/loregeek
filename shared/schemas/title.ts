import { z } from 'zod'
import { LOCALIZED_TITLE_LOCALES } from '../catalog/localized'
import { isoDateSchema, nonEmptyString, slugSchema } from './common'

export const TITLE_TYPES = ['movie', 'series', 'special'] as const
export const RELEASE_STATUSES = ['released', 'upcoming', 'announced'] as const
export const CANON_LEVELS = ['core', 'extended', 'adjacent', 'standalone'] as const
export const PHASE_LABELS = [
    'Pre-Phase 1',
    'Phase 1',
    'Phase 2',
    'Phase 3',
    'Pre-Phase 4',
    'Phase 4',
    'Phase 5',
    'Phase 6',
    'Phase 1-5',
] as const
export const SAGAS = ['Infinity Saga', 'Multiverse Saga', 'Netflix Saga', 'ABC Saga'] as const
export const MULTIVERSE_UNIVERSE_CODES = ['fox-verse', 'sony-verse', 'raimi-verse', 'webb-verse', 'blade-verse'] as const

export const titleTypeSchema = z.enum(TITLE_TYPES)
export const releaseStatusSchema = z.enum(RELEASE_STATUSES)
export const canonLevelSchema = z.enum(CANON_LEVELS)
export const phaseLabelSchema = z.enum(PHASE_LABELS)
export const sagaSchema = z.enum(SAGAS)
export const multiverseUniverseCodeSchema = z.enum(MULTIVERSE_UNIVERSE_CODES)

/** Poster and synopsis per non-English interface language (shared/catalog/localized.ts). */
export const titleLocalizedSchema = z.partialRecord(
    z.enum(LOCALIZED_TITLE_LOCALES),
    z.strictObject({
        poster_url: z.url().optional(),
        overview: nonEmptyString.optional(),
    }),
)

/**
 * Scenes during or after the credits: only how many there are, never what
 * happens in them. Absent = not known. `extra`: something small that is not a
 * scene (the sound at the end of Endgame). `episodes`: where they are in a series.
 */
export const creditScenesSchema = z.strictObject({
    scenes: z.number().int().min(0),
    extra: z.literal(true).optional(),
    episodes: z.array(z.number().int().positive()).min(1).optional(),
})

const baseTitleShape = {
    tmdb_id: z.number().int().positive(),
    type: titleTypeSchema,
    title: nonEmptyString,
    slug: slugSchema,
    series_key: slugSchema.optional(),
    season_number: z.number().int().positive().optional(),
    release_date: isoDateSchema,
    release_status: releaseStatusSchema,
    chronology_index: z.number(),
    story_order: z.number(),
    runtime_minutes: z.number().int().positive().nullable(),
    streaming_platform: nonEmptyString.nullable(),
    canon_level: canonLevelSchema,
    mcu_relevance_score: z.number().int().min(1).max(10),
    retcon_notes: nonEmptyString.nullable(),
    /** Titles the retcon note names; the note stays hidden until all of them are watched. */
    retcon_mention_slugs: z.array(slugSchema).optional(),
    characters: z.array(nonEmptyString),
    teams: z.array(nonEmptyString),
    franchise: nonEmptyString,
    /** Null for announced titles without an official synopsis yet. */
    overview: nonEmptyString.nullable(),
    /** TMDB poster and synopsis for the other interface languages; poster_url and overview are English. */
    localized: titleLocalizedSchema.optional(),
    story_year: nonEmptyString,
    credit_scenes: creditScenesSchema.optional(),
}

interface TitleInvariantsInput {
    retcon_notes: string | null
    retcon_mention_slugs?: string[] | undefined
    series_key?: string | undefined
    season_number?: number | undefined
}

function checkTitleInvariants(title: TitleInvariantsInput, ctx: z.RefinementCtx): void {
    const hasNote = title.retcon_notes !== null
    const hasMentions = title.retcon_mention_slugs !== undefined
    if (hasNote !== hasMentions) {
        ctx.addIssue({
            code: 'custom',
            path: ['retcon_mention_slugs'],
            message: 'retcon_mention_slugs is required exactly when retcon_notes is set',
        })
    }
    if ((title.series_key === undefined) !== (title.season_number === undefined)) {
        ctx.addIssue({
            code: 'custom',
            path: ['season_number'],
            message: 'series_key and season_number go together',
        })
    }
}

/** A title from data/mcu-titles.json (the 93 titles of "Alles"). */
export const mcuTitleSchema = z
    .strictObject({
        ...baseTitleShape,
        phase: phaseLabelSchema.nullable(),
        saga: sagaSchema.nullable(),
        poster_url: z.url().nullable(),
        backdrop_url: z.url().nullable(),
        trailer_url: z.url().nullable().optional(),
    })
    .superRefine(checkTitleInvariants)

/** A title from data/multiverse-titles.json (outside Earth-616; never counts toward progress). */
export const multiverseTitleSchema = z
    .strictObject({
        ...baseTitleShape,
        phase: z.null(),
        saga: z.null(),
        universe_code: multiverseUniverseCodeSchema,
        poster_url: z.url().nullable().optional(),
        backdrop_url: z.url().nullable().optional(),
        trailer_url: z.url().nullable().optional(),
    })
    .superRefine(checkTitleInvariants)

export const mcuTitlesSchema = z.array(mcuTitleSchema)
export const multiverseTitlesSchema = z.array(multiverseTitleSchema)

export type CreditScenes = z.infer<typeof creditScenesSchema>
export type TitleType = z.infer<typeof titleTypeSchema>
export type ReleaseStatus = z.infer<typeof releaseStatusSchema>
export type CanonLevel = z.infer<typeof canonLevelSchema>
export type PhaseLabel = z.infer<typeof phaseLabelSchema>
export type Saga = z.infer<typeof sagaSchema>
export type MultiverseUniverseCode = z.infer<typeof multiverseUniverseCodeSchema>
export type McuTitle = z.infer<typeof mcuTitleSchema>
export type MultiverseTitle = z.infer<typeof multiverseTitleSchema>
export type AnyTitle = McuTitle | MultiverseTitle
