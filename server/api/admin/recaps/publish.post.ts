/**
 * "Publiceren" for a recap draft, atomically through fn_publish_recap
 * (context_summaries is unique on (title_id, status)):
 * - no published recap yet: the draft row becomes published;
 * - otherwise the published row takes the draft's content and the draft is
 *   deleted.
 * The change and its single audit row commit or fail together.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { adminRecapPublishSchema, summaryEditorialWarnings } from '../../../../shared/schemas'
import { dbError } from '../../../utils/adminCrud'
import { readZodBody } from '../../../utils/validate'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, 'public', any>

export default defineEventHandler(async (event) => {
    const admin = await requireAdmin(event)
    const db = adminClient() as Db
    const { id } = await readZodBody(event, adminRecapPublishSchema)

    const { data: draft, error } = await db.from('context_summaries').select('*').eq('id', id).maybeSingle()
    if (error) throw dbError(error)
    if (!draft) throw createError({ statusCode: 404, message: 'Recap not found' })
    if (draft.status !== 'draft') throw createError({ statusCode: 409, message: 'Recap is already published' })

    // One transaction: promote or merge the draft, drop it, write one audit row.
    const { data, error: publishError } = await db.rpc('fn_publish_recap', { p_title_id: draft.title_id, p_admin_id: admin.id })
    if (publishError) throw publishError.code === 'P0002' ? createError({ statusCode: 404, message: 'Recap not found' }) : dbError(publishError)
    if (!data) throw createError({ statusCode: 404, message: 'Recap not found' })
    return { data, warnings: summaryEditorialWarnings(data as { status?: string, summary_text?: string | null }) }
})
