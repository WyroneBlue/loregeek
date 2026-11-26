/**
 * "Publiceren" for a recap draft. context_summaries is unique on
 * (title_id, status), so:
 * - no published recap yet: the draft row becomes published;
 * - otherwise the published row takes the draft's content and the draft is
 *   deleted (published first, so a failure never leaves the title without
 *   its published recap).
 * Each write is audited through fn_admin_write.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { adminRecapPublishSchema, summaryEditorialWarnings } from '../../../../shared/schemas'
import { adminWrite, dbError, type AdminContext } from '../../../utils/adminCrud'
import { readZodBody } from '../../../utils/validate'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, 'public', any>

const CONTENT_COLUMNS = ['summary_text', 'prerequisite_title_ids', 'key_characters', 'key_events', 'spoiler_level'] as const

export default defineEventHandler(async (event) => {
    const admin = await requireAdmin(event)
    const db = adminClient() as Db
    const { id } = await readZodBody(event, adminRecapPublishSchema)
    const ctx: AdminContext = { event, db, admin }

    const { data: draft, error } = await db.from('context_summaries').select('*').eq('id', id).maybeSingle()
    if (error) throw dbError(error)
    if (!draft) throw createError({ statusCode: 404, message: 'Recap not found' })
    if (draft.status !== 'draft') throw createError({ statusCode: 409, message: 'Recap is already published' })

    const { data: published, error: publishedError } = await db
        .from('context_summaries')
        .select('id')
        .eq('title_id', draft.title_id)
        .eq('status', 'published')
        .maybeSingle()
    if (publishedError) throw dbError(publishedError)

    const base = { table: 'context_summaries' as const, entity: 'context_summaries', keyColumn: 'id' }
    const now = new Date().toISOString()
    let data
    if (!published) {
        data = await adminWrite(ctx, { ...base, action: 'update', key: id, row: { status: 'published', updated_at: now }, summary: 'publish recap for title {title_id}' })
    }
    else {
        const content = Object.fromEntries(CONTENT_COLUMNS.map(column => [column, draft[column] ?? null]))
        data = await adminWrite(ctx, { ...base, action: 'update', key: published.id as number, row: { ...content, updated_at: now }, summary: 'publish recap for title {title_id}' })
        await adminWrite(ctx, { ...base, action: 'delete', key: id, summary: 'remove published draft recap for title {title_id}' })
    }
    if (!data) throw createError({ statusCode: 404, message: 'Recap not found' })
    return { data, warnings: summaryEditorialWarnings(data as { status?: string, summary_text?: string | null }) }
})
