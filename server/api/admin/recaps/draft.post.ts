/**
 * "Concept laten schrijven" (zvSYE): writes a recap text for one title with
 * the same generator as the viewer recaps (server/utils/recapAi.ts) and
 * ALWAYS stores it as a draft. Drafts are never shown to users or fed to the
 * viewer recap prompt; only "Publiceren" (recaps/publish.post.ts) makes it
 * visible. Without an API key (or when the call fails) the draft starts from
 * the current recap text or the title overview, so the admin still gets a
 * draft to edit. The write is audited through fn_admin_write.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { adminRecapDraftSchema, summaryEditorialWarnings } from '../../../../shared/schemas'
import { adminWrite, dbError, type AdminContext } from '../../../utils/adminCrud'
import { RECAP_LANGUAGE_NAMES, writeRecapText } from '../../../utils/recapAi'
import { readZodBody } from '../../../utils/validate'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, 'public', any>

interface SummaryRow {
    id: number
    status: 'draft' | 'published'
    summary_text: string | null
    prerequisite_title_ids: number[] | null
    key_characters: string[] | null
    key_events: string[] | null
    spoiler_level: 'safe' | 'mild' | 'heavy'
}

export default defineEventHandler(async (event) => {
    const admin = await requireAdmin(event)
    const db = adminClient() as Db
    const input = await readZodBody(event, adminRecapDraftSchema)

    const { data: title, error: titleError } = await db
        .from('titles')
        .select('id, title, overview, release_date')
        .eq('id', input.title_id)
        .maybeSingle()
    if (titleError) throw dbError(titleError)
    if (!title) throw createError({ statusCode: 404, message: 'Title not found' })

    const { data: summaries, error: summaryError } = await db
        .from('context_summaries')
        .select('id, status, summary_text, prerequisite_title_ids, key_characters, key_events, spoiler_level')
        .eq('title_id', input.title_id)
    if (summaryError) throw dbError(summaryError)
    const rows = (summaries ?? []) as SummaryRow[]
    const existingDraft = rows.find(row => row.status === 'draft')
    const published = rows.find(row => row.status === 'published')
    const base = existingDraft ?? published

    const fallbackText = base?.summary_text ?? (title.overview as string | null) ?? null
    let text: string | null = null
    const apiKey = useRuntimeConfig().anthropicApiKey as string | undefined
    if (apiKey) {
        const language = RECAP_LANGUAGE_NAMES[input.locale] ?? 'Dutch'
        const facts = [
            title.overview ? `Synopsis: ${title.overview}` : '',
            base?.key_events?.length ? `Key events: ${base.key_events.join('; ')}` : '',
            base?.key_characters?.length ? `Characters: ${base.key_characters.join(', ')}` : '',
        ].filter(Boolean).join('\n')
        try {
            text = await writeRecapText({
                apiKey,
                maxTokens: 600,
                system: `You are an MCU expert writing short context recaps for a watch-order app. Write entirely in ${language}. Informal but informative.`,
                prompt: `Write a recap of what happens in "${title.title}" for viewers who have seen it and want a refresher before the next title. Only events from this title itself: never mention later titles, later reveals or actors who join later. 2-4 sentences, plain prose, no markdown.\n\n${facts}`,
            })
        }
        catch (error) {
            console.error('Admin recap draft generation failed, using the current text:', error)
        }
    }
    const generated = Boolean(text)
    const summaryText = text || fallbackText

    const ctx: AdminContext = { event, db, admin }
    const row = {
        summary_text: summaryText,
        prerequisite_title_ids: base?.prerequisite_title_ids ?? null,
        key_characters: base?.key_characters ?? null,
        key_events: base?.key_events ?? null,
        spoiler_level: base?.spoiler_level ?? 'safe',
        status: input.status,
        updated_at: new Date().toISOString(),
    }
    const data = existingDraft
        ? await adminWrite(ctx, {
                table: 'context_summaries',
                entity: 'context_summaries',
                action: 'update',
                keyColumn: 'id',
                key: existingDraft.id,
                row,
                summary: 'AI draft recap for title {title_id}',
            })
        : await adminWrite(ctx, {
                table: 'context_summaries',
                entity: 'context_summaries',
                action: 'create',
                keyColumn: 'id',
                key: null,
                row: { ...row, title_id: input.title_id },
                summary: 'AI draft recap for title {title_id}',
            })
    if (!data) throw createError({ statusCode: 500, message: 'Draft was not saved' })
    return { data, generated, warnings: summaryEditorialWarnings(data as { status?: string, summary_text?: string | null }) }
})
