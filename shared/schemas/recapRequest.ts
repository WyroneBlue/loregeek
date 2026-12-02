import { z } from 'zod'
import { slugSchema } from './common'

/** Locales the recap model can write in (server/utils/recapAi.ts RECAP_LANGUAGE_NAMES). */
export const RECAP_LOCALES = ['en', 'nl', 'es', 'pt', 'it', 'tr', 'ar', 'zh', 'ja'] as const

/**
 * Body of POST /api/summary/generate ("Jouw verhaal"). The server works out
 * the viewer's gap from their own progress; the client only names the title
 * (by slug, so it works before the id map is loaded) and the language.
 */
export const recapGenerateBodySchema = z.object({
    slug: slugSchema.max(120),
    locale: z.enum(RECAP_LOCALES).default('en'),
}).strict()

export type RecapGenerateBody = z.output<typeof recapGenerateBodySchema>
