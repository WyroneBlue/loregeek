import { CLIP_CHANNELS, type ClipChannel, type KeyMoment, type TitleKeyMoments } from '../schemas/keyMoment'

/**
 * Key-moment clips (design: RECAP · CLIPS, user decisions 2026-12-10).
 * Curated official YouTube clips of significant scenes, shown in the recap
 * surfaces next to the text: under every title in "Per titel", under the
 * segments of "Jouw verhaal" and as "Sleutelmomenten" on the title page.
 *
 * Rules: only from the allowlisted global studio channels (CLIP_CHANNELS),
 * only footage of the title itself, our own label and never the YouTube title,
 * most important moment first. The data lives in data/key-moments.json and
 * scripts/verify-clips.ts checks every clip against YouTube oEmbed.
 */

export type MomentIndex = ReadonlyMap<string, readonly KeyMoment[]>

/** A moment with the title it belongs to. */
export interface TitleMoment {
    slug: string
    moment: KeyMoment
}

/** Most clips one story segment shows. */
export const STORY_SEGMENT_CLIP_LIMIT = 3

export function buildMomentIndex(entries: readonly TitleKeyMoments[]): MomentIndex {
    return new Map(entries.map(entry => [entry.title_slug, entry.moments]))
}

export function momentsFor(slug: string, index: MomentIndex): readonly KeyMoment[] {
    return index.get(slug) ?? []
}

/**
 * Clips under one "Jouw verhaal" segment. A missed segment shows up to three
 * clips, taken round-robin over its titles so every title gets its most
 * important moment first; a seen segment shows at most one clip per title.
 */
export function storySegmentMoments(slugs: readonly string[], kind: 'missed' | 'seen', index: MomentIndex): TitleMoment[] {
    const perTitle = slugs.map(slug => momentsFor(slug, index).slice(0, kind === 'seen' ? 1 : STORY_SEGMENT_CLIP_LIMIT))
    const result: TitleMoment[] = []
    const rounds = Math.max(0, ...perTitle.map(list => list.length))
    for (let round = 0; round < rounds; round++) {
        perTitle.forEach((list, i) => {
            const moment = list[round]
            if (moment && result.length < STORY_SEGMENT_CLIP_LIMIT) result.push({ slug: slugs[i]!, moment })
        })
    }
    return result
}

/** Stable key of a moment across titles (one active player per sheet). */
export function momentKey(slug: string, moment: KeyMoment): string {
    return `${slug}:${moment.id}`
}

export function clipChannelName(channel: ClipChannel): string {
    return CLIP_CHANNELS[channel].name
}

/** Link to the clip on YouTube itself, for when embedding is blocked in a country or on a device. */
export function youtubeWatchUrl(moment: Pick<KeyMoment, 'youtube_key' | 'start'>): string {
    const time = moment.start ? `&t=${moment.start}s` : ''
    return `https://www.youtube.com/watch?v=${encodeURIComponent(moment.youtube_key)}${time}`
}

export type ClipCheck = 'ok' | 'removed' | 'not_embeddable' | 'wrong_channel' | 'error'

/** oEmbed endpoint for one clip (no key needed): 200 = exists and embeddable. */
export function youtubeOembedUrl(key: string): string {
    return `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${key}`)}`
}

/**
 * Verdict on a YouTube oEmbed answer for a curated clip: 404 means removed or
 * private, 401/403 means embedding is off, and on 200 the uploader must be the
 * allowlisted channel. Used by scripts/verify-clips.ts.
 */
export function classifyOembed(status: number, body: unknown, channel: ClipChannel): ClipCheck {
    if (status === 404 || status === 400) return 'removed'
    if (status === 401 || status === 403) return 'not_embeddable'
    if (status !== 200) return 'error'
    const authorUrl = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).author_url : undefined
    if (typeof authorUrl !== 'string') return 'error'
    return authorUrl.replace(/\/+$/, '').toLowerCase() === CLIP_CHANNELS[channel].authorUrl.toLowerCase() ? 'ok' : 'wrong_channel'
}
