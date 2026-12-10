/**
 * Checks every curated key-moment clip in data/key-moments.json against
 * YouTube oEmbed: the video must exist, allow embedding and come from the
 * allowlisted official channel (shared/schemas/keyMoment.ts CLIP_CHANNELS).
 * Run after every content change and before a release:
 *
 *   npm run clips:check
 *   npm run clips:check -- --candidates avengers-endgame   list TMDB clips of a title from
 *                                                          allowlisted channels (needs TMDB_API_KEY
 *                                                          or TMDB_READ_TOKEN in the environment)
 *
 * Region blocks cannot be seen through oEmbed; that is why the app always
 * shows a link to YouTube under the player.
 */
import keyMomentsJson from '../data/key-moments.json'
import mcuTitlesJson from '../data/mcu-titles.json'
import { classifyOembed, youtubeOembedUrl } from '../shared/catalog/clips'
import { CLIP_CHANNEL_KEYS, CLIP_CHANNELS, keyMomentsSchema, type ClipChannel } from '../shared/schemas/keyMoment'

const TMDB_BASE = 'https://api.themoviedb.org/3'

async function oembed(key: string): Promise<{ status: number, body: unknown }> {
    const response = await fetch(youtubeOembedUrl(key))
    const body: unknown = response.ok ? await response.json() : null
    return { status: response.status, body }
}

async function check(): Promise<number> {
    const parsed = keyMomentsSchema.safeParse(keyMomentsJson)
    if (!parsed.success) {
        console.error('data/key-moments.json does not match the schema:', parsed.error.issues)
        return 1
    }
    const slugs = new Set(mcuTitlesJson.map(title => title.slug))
    let failures = 0
    let total = 0
    for (const entry of parsed.data) {
        if (!slugs.has(entry.title_slug)) {
            console.error(`✗ ${entry.title_slug}: unknown title`)
            failures++
        }
        for (const moment of entry.moments) {
            total++
            const { status, body } = await oembed(moment.youtube_key)
            const verdict = classifyOembed(status, body, moment.channel)
            const where = `${entry.title_slug}/${moment.id} (${moment.youtube_key})`
            if (verdict === 'ok') console.log(`✓ ${where}`)
            else {
                failures++
                const author = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).author_url : undefined
                console.error(`✗ ${where}: ${verdict} (HTTP ${status}${author ? `, ${String(author)}` : ''})`)
            }
        }
    }
    console.log(`\n${total - failures} of ${total} clips ok`)
    return failures > 0 ? 1 : 0
}

async function candidates(slug: string): Promise<number> {
    const title = mcuTitlesJson.find(entry => entry.slug === slug)
    if (!title) {
        console.error(`Unknown title ${slug}`)
        return 1
    }
    const readToken = process.env.TMDB_READ_TOKEN
    const apiKey = process.env.TMDB_API_KEY
    if (!readToken && !apiKey) {
        console.error('Set TMDB_READ_TOKEN (preferred) or TMDB_API_KEY')
        return 1
    }
    const url = new URL(`${TMDB_BASE}/${title.type === 'series' ? 'tv' : 'movie'}/${title.tmdb_id}/videos`)
    url.searchParams.set('language', 'en-US')
    if (!readToken) url.searchParams.set('api_key', apiKey!)
    // Never log the URL: with a v3 key it contains the key.
    const response = await fetch(url, { headers: readToken ? { Authorization: `Bearer ${readToken}` } : {} })
    if (!response.ok) {
        console.error(`TMDB answered HTTP ${response.status}`)
        return 1
    }
    const { results } = await response.json() as { results: Array<{ key: string, name: string, type: string, site: string }> }
    for (const video of results.filter(entry => entry.site === 'YouTube' && entry.type === 'Clip')) {
        const { status, body } = await oembed(video.key)
        const channel = CLIP_CHANNEL_KEYS.find((key: ClipChannel) => classifyOembed(status, body, key) === 'ok')
        if (channel) console.log(`${video.key}  ${CLIP_CHANNELS[channel].name}  ${video.name}`)
    }
    return 0
}

const at = process.argv.indexOf('--candidates')
const exitCode = at >= 0 && process.argv[at + 1] ? await candidates(process.argv[at + 1]!) : await check()
process.exit(exitCode)
