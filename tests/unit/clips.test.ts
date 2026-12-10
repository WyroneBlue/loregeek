import { describe, expect, it } from 'vitest'
import {
    buildMomentIndex,
    classifyOembed,
    momentKey,
    storySegmentMoments,
    youtubeEmbedUrl,
    youtubeOembedUrl,
    youtubeWatchUrl,
} from '#shared/catalog'
import { CLIP_CHANNELS, keyMomentsSchema, type KeyMoment, type TitleKeyMoments } from '#shared/schemas'
import { keyMoments, mcuTitles } from '~/data/catalog'

const moment = (id: string, extra: Partial<KeyMoment> = {}): KeyMoment => ({
    id,
    label: `Label ${id}`,
    youtube_key: 'abcdefghijk',
    channel: 'marvel',
    ...extra,
})

const entries: TitleKeyMoments[] = [
    { title_slug: 'a', moments: [moment('a1'), moment('a2'), moment('a3')] },
    { title_slug: 'b', moments: [moment('b1'), moment('b2')] },
    { title_slug: 'c', moments: [moment('c1')] },
]
const index = buildMomentIndex(entries)

describe('key-moment data', () => {
    it('only names released Earth-616 titles, most four moments each', () => {
        const titles = new Map(mcuTitles.map(title => [title.slug, title]))
        for (const entry of keyMoments) {
            expect(titles.get(entry.title_slug)?.release_status, entry.title_slug).toBe('released')
            expect(entry.moments.length).toBeLessThanOrEqual(4)
        }
    })

    it('keeps the three verified examples from the request', () => {
        const keys = keyMoments.flatMap(entry => entry.moments.map(m => m.youtube_key))
        expect(keys).toEqual(expect.arrayContaining(['5v0ZA47ZL8Y', '8BLyXCJis_I', 'Os7s1HuNRyw']))
    })

    it('rejects bad keys, unknown channels, duplicates and reversed ranges', () => {
        const parse = (data: unknown) => keyMomentsSchema.safeParse(data).success
        expect(parse([{ title_slug: 'a', moments: [moment('x', { youtube_key: 'short' })] }])).toBe(false)
        expect(parse([{ title_slug: 'a', moments: [{ ...moment('x'), channel: 'movieclips' }] }])).toBe(false)
        expect(parse([{ title_slug: 'a', moments: [moment('x'), moment('x')] }])).toBe(false)
        expect(parse([{ title_slug: 'a', moments: [moment('x')] }, { title_slug: 'a', moments: [moment('y')] }])).toBe(false)
        expect(parse([{ title_slug: 'a', moments: [moment('x', { start: 30, end: 10 })] }])).toBe(false)
        expect(parse([{ title_slug: 'a', moments: ['1', '2', '3', '4', '5'].map(id => moment(`m${id}`)) }])).toBe(false)
        expect(parse([{ title_slug: 'a', moments: [moment('x', { start: 10, end: 30 })] }])).toBe(true)
    })
})

describe('story segment clips', () => {
    it('takes a missed segment round-robin, at most three', () => {
        expect(storySegmentMoments(['a', 'b', 'c'], 'missed', index).map(m => m.moment.id)).toEqual(['a1', 'b1', 'c1'])
        expect(storySegmentMoments(['a', 'b'], 'missed', index).map(m => m.moment.id)).toEqual(['a1', 'b1', 'a2'])
        expect(storySegmentMoments(['a'], 'missed', index).map(m => m.moment.id)).toEqual(['a1', 'a2', 'a3'])
    })

    it('shows one clip per title in a seen segment', () => {
        expect(storySegmentMoments(['a', 'b'], 'seen', index).map(m => m.moment.id)).toEqual(['a1', 'b1'])
    })

    it('is empty for titles without clips', () => {
        expect(storySegmentMoments(['zz'], 'missed', index)).toEqual([])
        expect(momentKey('a', moment('a1'))).toBe('a:a1')
    })
})

describe('clip urls', () => {
    it('embeds through youtube-nocookie with the trimmed range and inline playback', () => {
        const url = new URL(youtubeEmbedUrl('5v0ZA47ZL8Y', { start: 12, end: 70 }))
        expect(url.origin).toBe('https://www.youtube-nocookie.com')
        expect(url.searchParams.get('start')).toBe('12')
        expect(url.searchParams.get('end')).toBe('70')
        expect(url.searchParams.get('playsinline')).toBe('1')
        expect(new URL(youtubeEmbedUrl('5v0ZA47ZL8Y')).searchParams.has('start')).toBe(false)
    })

    it('links to YouTube at the start second', () => {
        expect(youtubeWatchUrl({ youtube_key: '5v0ZA47ZL8Y' })).toBe('https://www.youtube.com/watch?v=5v0ZA47ZL8Y')
        expect(youtubeWatchUrl({ youtube_key: '5v0ZA47ZL8Y', start: 12 })).toBe('https://www.youtube.com/watch?v=5v0ZA47ZL8Y&t=12s')
        expect(youtubeOembedUrl('5v0ZA47ZL8Y')).toContain('watch%3Fv%3D5v0ZA47ZL8Y')
    })
})

describe('oEmbed verdict', () => {
    const ok = { author_url: CLIP_CHANNELS.marvel.authorUrl }
    it('accepts only the allowlisted channel', () => {
        expect(classifyOembed(200, ok, 'marvel')).toBe('ok')
        expect(classifyOembed(200, { author_url: 'https://www.youtube.com/@Marvel/' }, 'marvel')).toBe('ok')
        expect(classifyOembed(200, { author_url: 'https://www.youtube.com/@movieclips' }, 'marvel')).toBe('wrong_channel')
        expect(classifyOembed(200, ok, 'spiderman')).toBe('wrong_channel')
    })

    it('reports removed, blocked and broken answers', () => {
        expect(classifyOembed(404, null, 'marvel')).toBe('removed')
        expect(classifyOembed(401, null, 'marvel')).toBe('not_embeddable')
        expect(classifyOembed(500, null, 'marvel')).toBe('error')
        expect(classifyOembed(200, {}, 'marvel')).toBe('error')
    })
})
