/**
 * Share card rules (U7KkSB story 9:16, wWQXb note "Delen").
 *
 * Spoiler-safe by construction: a share card may only ever show titles the
 * user has watched, never a synopsis, and nothing about what comes next.
 * Pure functions, no Nuxt or DOM, so the rules are unit-tested.
 */
import type { WatchStatus } from './catalog/progress'

export type ShareFormat = 'story' | 'square'

export const SHARE_FORMATS = ['story', 'square'] as const satisfies readonly ShareFormat[]

/** Pixel sizes of the rendered images. */
export const SHARE_SIZES: Record<ShareFormat, { width: number; height: number }> = {
    story: { width: 1080, height: 1920 },
    square: { width: 1080, height: 1080 },
}

/** One row of posters, as in the frame (six titles of Phase 1). */
export const MAX_SHARE_POSTERS = 6

export interface ShareTitle {
    slug: string
    poster_url: string | null
}

/**
 * Picks the posters for a card: only titles whose status is 'watched' and
 * that have a poster, in the given order. With more than `max`, the last
 * ones are kept (the most recent of the milestone).
 */
export function selectShareTitles<T extends ShareTitle>(
    candidates: readonly T[],
    statusOf: ReadonlyMap<string, WatchStatus> | ((slug: string) => WatchStatus | undefined),
    max: number = MAX_SHARE_POSTERS,
): T[] {
    const lookup = typeof statusOf === 'function' ? statusOf : (slug: string) => statusOf.get(slug)
    const watched = candidates.filter(title => lookup(title.slug) === 'watched' && !!title.poster_url)
    return watched.slice(-max)
}

/**
 * Same-origin poster path for a TMDB poster URL, so the canvas is never
 * tainted: "https://image.tmdb.org/t/p/w500/abc.jpg" -> "/api/poster/w500/abc.jpg".
 * Returns null for anything that is not a TMDB image.
 */
export function posterProxyPath(url: string | null | undefined): string | null {
    if (!url) return null
    const match = /^https:\/\/image\.tmdb\.org\/t\/p\/(w\d+|original)\/([a-zA-Z0-9]+\.jpg)$/.exec(url)
    if (!match) return null
    // The proxy route only accepts "w<digits>" sizes.
    const size = match[1] === 'original' ? 'w500' : match[1]
    return `/api/poster/${size}/${match[2]}`
}

export interface ShareLayout {
    width: number
    height: number
    padding: number
    logoWidth: number
    logoHeight: number
    wordmarkSize: number
    posterWidth: number
    posterHeight: number
    posterGap: number
    posterRadius: number
    headlineSize: number
    headlineMinSize: number
    sublineSize: number
    bylineSize: number
    /** Gap between the stacked blocks of the middle section. */
    blockGap: number
}

/** Story is the frame (360 x 640) at 3x; square keeps the same proportions at a smaller scale. */
export function shareLayout(format: ShareFormat): ShareLayout {
    const { width, height } = SHARE_SIZES[format]
    const story = format === 'story'
    const padding = story ? 84 : 72
    const posterGap = story ? 18 : 16
    const posterWidth = Math.floor((width - padding * 2 - posterGap * (MAX_SHARE_POSTERS - 1)) / MAX_SHARE_POSTERS)
    return {
        width,
        height,
        padding,
        logoWidth: story ? 60 : 48,
        logoHeight: story ? 75 : 60,
        wordmarkSize: story ? 54 : 44,
        posterWidth,
        posterHeight: Math.round(posterWidth * 1.5),
        posterGap,
        posterRadius: story ? 12 : 10,
        headlineSize: story ? 156 : 120,
        headlineMinSize: story ? 96 : 76,
        sublineSize: story ? 42 : 36,
        bylineSize: story ? 39 : 34,
        blockGap: story ? 48 : 36,
    }
}

/** X positions of `count` centred posters in one row. */
export function posterRowPositions(layout: ShareLayout, count: number, direction: ShareDirection = 'ltr'): number[] {
    const rowWidth = count * layout.posterWidth + Math.max(count - 1, 0) * layout.posterGap
    const start = Math.round((layout.width - rowWidth) / 2)
    const xs = Array.from({ length: count }, (_, index) => start + index * (layout.posterWidth + layout.posterGap))
    // Right-to-left: the first poster sits on the right.
    return direction === 'rtl' ? xs.reverse() : xs
}

export type ShareDirection = 'ltr' | 'rtl'

/**
 * Where text lines start and how they align: the left padding in LTR, the
 * right padding (aligned right) in RTL, so Arabic reads from the right edge.
 */
export function shareTextAnchor(layout: ShareLayout, direction: ShareDirection): { x: number, align: 'left' | 'right' } {
    return direction === 'rtl'
        ? { x: layout.width - layout.padding, align: 'right' }
        : { x: layout.padding, align: 'left' }
}

/**
 * Splits a headline into at most `maxLines` lines that each fit `maxWidth`,
 * using `measure` (canvas measureText). Returns null when it does not fit,
 * so the caller can shrink the font and try again.
 */
export function wrapHeadline(
    text: string,
    measure: (value: string) => number,
    maxWidth: number,
    maxLines: number,
): string[] | null {
    const words = text.split(/\s+/).filter(Boolean)
    const lines: string[] = []
    let current = ''
    for (const word of words) {
        const attempt = current ? `${current} ${word}` : word
        if (measure(attempt) <= maxWidth) {
            current = attempt
            continue
        }
        if (!current) return null
        lines.push(current)
        current = word
        if (measure(current) > maxWidth) return null
    }
    if (current) lines.push(current)
    return lines.length <= maxLines ? lines : null
}
