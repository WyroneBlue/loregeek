import { z } from 'zod'
import './common'

/** Locales the recap model can write in (server/utils/recapAi.ts RECAP_LANGUAGE_NAMES). */
export const RECAP_LOCALES = ['en', 'nl', 'es', 'pt', 'it', 'tr', 'ar', 'zh', 'ja'] as const

/**
 * Body of POST /api/summary/generate. "Voor mij" (`for-me`) is the default
 * scope (build note); levels are never switched implicitly.
 */
export const recapGenerateBodySchema = z.object({
    title_id: z.number().int().positive(),
    mode: z.enum(['per-title', 'flowing-story']).default('flowing-story'),
    scope: z.enum(['detailed', 'for-me', 'missed-only']).default('for-me'),
    locale: z.enum(RECAP_LOCALES).default('en'),
})

export type RecapGenerateBody = z.output<typeof recapGenerateBodySchema>
