import { createHash } from 'node:crypto'
import { assembleStory, buildRecapStoryPrompt, planRecapStory, storyFingerprint, STORY_RESPONSE_SCHEMA, type RecapStory } from '../../../shared/catalog/recapStory'
import { recapGenerateBodySchema } from '../../../shared/schemas'
import { AiQuotaExceededError, claimAiRequest, dedupeInflight, parseAiDailyQuota } from '../../utils/aiQuota'
import { codedError, serverFailure } from '../../utils/errors'
import { aiRecapsAvailable, RECAP_LANGUAGE_NAMES, RECAP_MODEL, RecapModelError, writeRecapJson } from '../../utils/recapAi'
import { buildStoryInput, type ProgressRow, type SummaryRow, type TitleRow } from '../../utils/recapStory'
import { readZodBody } from '../../utils/validate'

/**
 * POST /api/summary/generate: "Jouw verhaal", one AI-written story of what
 * came before a title, built from the viewer's own progress.
 *
 * - Signed-in users only. Unavailable (503 ai_unavailable) without a key or
 *   with NUXT_AI_RECAPS_ENABLED off; the app then only shows the per-title
 *   recaps. It never returns curated text dressed up as a story.
 * - What goes in is decided by planRecapStory (shared/catalog/recapStory.ts).
 * - Cached in generated_recaps per target, locale and story fingerprint (the
 *   selected titles, their depth and their curated text), so a content edit
 *   produces a new story. Only uncached generations claim the daily quota.
 *
 * Responses: { status: 'ok', story, cached } or { status: 'empty' } when the
 * chain has no curated text to tell a story from.
 */

/** Identical generations in flight on this instance (cache key -> one model call). */
const inflightRecaps = new Map<string, Promise<RecapStory>>()

// generated_recaps keeps its old check constraints; the story uses this fixed combination.
const CACHE_MODE = 'flowing-story'
const CACHE_SCOPE = 'for-me'
const CACHE_SPOILER = 'heavy'

export default defineEventHandler(async (event) => {
    const config = useRuntimeConfig()
    if (!aiRecapsAvailable(config)) {
        throw codedError(503, 'ai_unavailable', 'AI recaps are not available')
    }
    const user = await requireUser(event)
    const { slug, locale } = await readZodBody(event, recapGenerateBodySchema)
    const db = adminClient()

    const { data: target, error: targetError } = await db
        .from('titles')
        .select('id, slug, title, release_date, chronology_index, mcu_relevance_score, franchise_id')
        .eq('slug', slug)
        .maybeSingle()
    if (targetError) throw serverFailure('recap story: target', targetError)
    if (!target) throw createError({ statusCode: 404, message: 'Title not found' })
    const titleId = target.id

    const [titlesResult, summariesResult, progressResult] = await Promise.all([
        db.from('titles')
            .select('id, slug, title, release_date, chronology_index, mcu_relevance_score')
            .eq('franchise_id', target.franchise_id),
        // Drafts never reach the prompt; prerequisite-only stubs still give the chain.
        db.from('context_summaries')
            .select('title_id, prerequisite_title_ids, summary_text, key_events, key_characters')
            .eq('status', 'published'),
        db.from('progress').select('title_id, status').eq('user_id', user.id),
    ])
    const loadError = titlesResult.error ?? summariesResult.error ?? progressResult.error
    if (loadError) throw serverFailure('recap story: load', loadError)

    const input = buildStoryInput(
        target as TitleRow,
        (titlesResult.data ?? []) as TitleRow[],
        (summariesResult.data ?? []) as SummaryRow[],
        (progressResult.data ?? []) as ProgressRow[],
    )
    const plan = planRecapStory(input)
    if (plan.segments.length === 0) {
        return { status: 'empty' as const, missed: plan.missed, notCovered: plan.notCovered }
    }

    const gapHash = createHash('sha256').update(`${RECAP_MODEL}|${storyFingerprint(plan)}`).digest('hex')

    const { data: cachedRecap } = await db
        .from('generated_recaps')
        .select('content')
        .eq('title_id', titleId)
        .eq('gap_hash', gapHash)
        .eq('locale', locale)
        .eq('mode', CACHE_MODE)
        .eq('spoiler_level', CACHE_SPOILER)
        .eq('scope', CACHE_SCOPE)
        .maybeSingle()

    if (cachedRecap?.content) {
        return { status: 'ok' as const, story: cachedRecap.content as unknown as RecapStory, cached: true }
    }

    const apiKey = String(config.anthropicApiKey)
    const { system, prompt } = buildRecapStoryPrompt(plan, target.title, RECAP_LANGUAGE_NAMES[locale] ?? 'English')
    const cacheKey = [titleId, gapHash, locale].join('|')
    const dailyQuota = parseAiDailyQuota(config.aiDailyQuota)

    try {
        const story = await dedupeInflight(inflightRecaps, cacheKey, async () => {
            // Quota first: no model call without a claimed slot.
            await claimAiRequest(db, user.id, 'recap', dailyQuota)
            const output = await writeRecapJson({ apiKey, system, prompt, schema: STORY_RESPONSE_SCHEMA })
            const assembled = assembleStory(plan, (output as { paragraphs?: unknown } | null)?.paragraphs)
            if (!assembled) throw new RecapModelError('paragraph count does not match the segments')

            const { error: cacheError } = await db
                .from('generated_recaps')
                .upsert({
                    title_id: titleId,
                    gap_hash: gapHash,
                    locale,
                    mode: CACHE_MODE,
                    spoiler_level: CACHE_SPOILER,
                    scope: CACHE_SCOPE,
                    content: assembled as never,
                    model: RECAP_MODEL,
                }, { onConflict: 'title_id,gap_hash,locale,mode,spoiler_level,scope' })
            if (cacheError) console.error('Recap cache write failed:', cacheError.message)
            return assembled
        })
        return { status: 'ok' as const, story, cached: false }
    }
    catch (e) {
        if (e instanceof AiQuotaExceededError) {
            throw codedError(429, 'ai_quota_exceeded', 'Daily recap limit reached, try again tomorrow')
        }
        console.error('Recap story generation failed:', e instanceof Error ? e.message : e)
        throw codedError(502, 'ai_failed', 'The story could not be written, try again later')
    }
})
