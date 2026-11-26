/**
 * Spoiler-term check for a quiz question being edited (Yfw2L). Returns the
 * terms in the question or its options that a LATER title introduces
 * (spoiler terms from server/data/quiz.ts, release order from the titles
 * table). Warnings only: the admin may still save.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { findQuizSpoilerLeaks } from '../../../../shared/catalog/quiz'
import { adminQuizCheckSchema, type AdminQuizSpoilerWarning } from '../../../../shared/schemas'
import { spoilerTerms } from '../../../data/quiz'
import { dbError } from '../../../utils/adminCrud'
import { readZodBody } from '../../../utils/validate'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, 'public', any>

export default defineEventHandler(async (event): Promise<{ warnings: AdminQuizSpoilerWarning[] }> => {
    await requireAdmin(event)
    const input = await readZodBody(event, adminQuizCheckSchema)
    const db = adminClient() as Db

    const { data, error } = await db
        .from('titles')
        .select('id, slug, title, release_date, chronology_index')
        .order('release_date', { ascending: true, nullsFirst: false })
        .order('chronology_index', { ascending: true })
    if (error) throw dbError(error)
    const titles = (data ?? []) as { id: number, slug: string, title: string }[]
    const question = titles.find(title => title.id === input.title_id)
    if (!question) return { warnings: [] }

    const order = new Map(titles.map((title, index) => [title.slug, index]))
    const leaks = findQuizSpoilerLeaks(
        [{ id: 0, title_slug: question.slug, question: input.question, options: input.options }],
        spoilerTerms,
        order,
    )
    const names = new Map(titles.map(title => [title.slug, title.title]))
    const seen = new Set<string>()
    const warnings: AdminQuizSpoilerWarning[] = []
    for (const leak of leaks) {
        if (seen.has(leak.term)) continue
        seen.add(leak.term)
        warnings.push({ term: leak.term, introducedBy: leak.introducedBy, introducedByTitle: names.get(leak.introducedBy) ?? leak.introducedBy })
    }
    return { warnings }
})
