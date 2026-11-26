import { adminWrite } from '../../utils/adminCrud'

export default defineEventHandler(async (event) => {
    // Admin-only: a signed-in admin's bearer token (no shared service key over the wire).
    const admin = await requireAdmin(event)
    const supabase = adminClient()

    const { data: titles, error: fetchError } = await supabase
        .from('titles')
        .select('id, tmdb_id, type, poster_url')
        .not('tmdb_id', 'is', null)

    if (fetchError) throw createError({ statusCode: 500, message: fetchError.message })
    if (!titles || titles.length === 0) return { enriched: 0 }

    const toEnrich = titles.filter(t => !t.poster_url && t.tmdb_id)
    const ctx = { event, db: supabase, admin }
    let enriched = 0
    const failed: number[] = []

    for (const title of toEnrich) {
        try {
            const type = title.type === 'series' ? 'series' : 'movie'
            const data = await fetchTmdbTitle(title.tmdb_id!, type as 'movie' | 'series')

            const row: Record<string, unknown> = {
                poster_url: posterUrl(data.poster_path),
                backdrop_url: backdropUrl(data.backdrop_path),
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
            console.error(`Failed to enrich title ${title.id} (tmdb: ${title.tmdb_id}):`, e)
        }
    }

    return { enriched, failed, total: toEnrich.length }
})
