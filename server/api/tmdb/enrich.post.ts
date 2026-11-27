import { adminEnrichSchema } from '../../../shared/schemas'
import { adminWrite } from '../../utils/adminCrud'
import { serverFailure } from '../../utils/errors'
import { readZodBody } from '../../utils/validate'

export default defineEventHandler(async (event) => {
    // Admin-only: a signed-in admin's bearer token (no shared service key over the wire).
    const admin = await requireAdmin(event)
    const supabase = adminClient()
    // { title_id } refreshes that one title ("Ophalen van TMDB" on the edit page), poster or not.
    // Without it: every title that lacks a poster or was never enriched per language.
    const { title_id: titleId } = await readZodBody(event, adminEnrichSchema)

    let query = supabase
        .from('titles')
        .select('id, tmdb_id, type, poster_url, localized')
        .not('tmdb_id', 'is', null)
    if (titleId !== undefined) query = query.eq('id', titleId)
    const { data: titles, error: fetchError } = await query

    if (fetchError) throw serverFailure('tmdb.enrich titles', fetchError)
    if (!titles || titles.length === 0) return { enriched: 0 }

    const toEnrich = titles.filter(t => t.tmdb_id && (titleId !== undefined || !t.poster_url || t.localized === null))
    const ctx = { event, db: supabase, admin }
    let enriched = 0
    const failed: number[] = []

    for (const title of toEnrich) {
        try {
            const type = title.type === 'series' ? 'series' : 'movie'
            const data = await fetchTmdbTitle(title.tmdb_id!, type as 'movie' | 'series')

            // English poster and synopsis as the default; the other languages in `localized`.
            const row: Record<string, unknown> = {
                poster_url: data.poster_url,
                backdrop_url: backdropUrl(data.backdrop_path),
                localized: data.localized,
            }
            if (data.overview) row.overview = data.overview
            if (data.runtime) row.runtime_minutes = data.runtime

            // Update and audit row in one transaction; a failed write throws and is not counted.
            const written = await adminWrite(ctx, {
                table: 'titles',
                entity: 'titles',
                action: 'update',
                keyColumn: 'id',
                key: title.id,
                row,
                summary: 'TMDB enrich title {slug}',
            })
            if (!written) throw new Error('title disappeared')
            enriched++

            // TMDB rate limit: ~40 req/10 sec
            await new Promise(resolve => setTimeout(resolve, 300))
        } catch (e) {
            failed.push(title.id)
            // Message only: never the error object, whose request details could carry a URL.
            console.error(`Failed to enrich title ${title.id} (tmdb: ${title.tmdb_id}): ${e instanceof Error ? e.message : 'unknown error'}`)
        }
    }

    return { enriched, failed, total: toEnrich.length }
})
