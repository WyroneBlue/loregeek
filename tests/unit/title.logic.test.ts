import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import {
    buildPrerequisiteIndex,
    buildRecapLevels,
    canShowKeyArt,
    daysUntil,
    defaultRecapLevel,
    filterTrailerVideos,
    heroTitleStyle,
    isRetconVisible,
    nextUpcomingRelease,
    phasePosition,
    readinessCount,
    readingMinutes,
    recapRowLevel,
    relatedTitles,
    releasedToday,
    shortTitle,
    sortTitles,
    titlesForMode,
    youtubeEmbedUrl,
} from '#shared/catalog'
import { contextSummaries, mcuTitles, publishedRecaps } from '~/data/catalog'
import { parseCredits, parseTrailers, trailerFromUrl } from '~/composables/useTMDB'
import enHome from '../../i18n/locales/en/home.json'
import nlHome from '../../i18n/locales/nl/home.json'

const title = (slug: string) => {
    const found = mcuTitles.find(entry => entry.slug === slug)
    if (!found) throw new Error(`missing ${slug}`)
    return found
}

const index = buildPrerequisiteIndex(contextSummaries)
const recapTexts = new Map(publishedRecaps.map(entry => [entry.title_slug, entry.summary as string]))
const inDepthOrder = sortTitles(titlesForMode(mcuTitles, 'in_depth'), 'release')

describe('retcon visibility ("Later aangepast")', () => {
    const hulk = title('the-incredible-hulk')

    it('Hulk: the note mentions The Avengers', () => {
        expect(hulk.retcon_notes).toBeTruthy()
        expect(hulk.retcon_mention_slugs).toEqual(['the-avengers'])
    })

    it('hidden until the title and every mentioned title are watched', () => {
        expect(isRetconVisible(hulk, new Set())).toBe(false)
        expect(isRetconVisible(hulk, new Set(['the-incredible-hulk']))).toBe(false)
        expect(isRetconVisible(hulk, new Set(['the-avengers']))).toBe(false)
        expect(isRetconVisible(hulk, new Set(['the-incredible-hulk', 'the-avengers']))).toBe(true)
    })

    it('a note without mentions needs only the title itself; no note never shows', () => {
        const shield = title('agents-of-shield-season-7')
        expect(shield.retcon_mention_slugs).toEqual([])
        expect(isRetconVisible(shield, new Set(['agents-of-shield-season-7']))).toBe(true)
        expect(isRetconVisible(title('thor'), new Set(['thor']))).toBe(false)
    })
})

describe('hero title size tiers (title page widths 350 / 720)', () => {
    const size = (text: string, breakpoint: 'mobile' | 'desktop') =>
        heroTitleStyle(text, breakpoint, { containerWidth: breakpoint === 'mobile' ? 350 : 720 }).fontSize

    it('mobile: <= 8 chars 80, <= 20 chars 64, longer 52, over 3 lines 44', () => {
        expect(size('Thor', 'mobile')).toBe(80)
        expect(size('Loki', 'mobile')).toBe(80)
        expect(size('Avengers: Doomsday', 'mobile')).toBe(64)
        expect(size('Captain America: Civil War', 'mobile')).toBe(52)
        expect(size('Doctor Strange in the Multiverse of Madness', 'mobile')).toBe(44)
    })

    it('desktop: <= 8 chars 120, longer 84, over 2 lines 64', () => {
        expect(size('Thor', 'desktop')).toBe(120)
        expect(size('The Incredible Hulk', 'desktop')).toBe(84)
        expect(size('Doctor Strange in the Multiverse of Madness', 'desktop')).toBe(64)
    })

    it('never breaks inside a word and keeps line height 0.92', () => {
        const style = heroTitleStyle('Shang-Chi and the Legend of the Ten Rings', 'mobile', { containerWidth: 350 })
        expect(style.lineHeight).toBe(0.92)
        expect(style.lines).toBeLessThanOrEqual(3)
    })
})

describe('release-day key art', () => {
    const doomsday = title('avengers-doomsday')

    it('typographic title card until the user reaches that phase', () => {
        expect(canShowKeyArt(doomsday, title('thor'))).toBe(false)
        expect(canShowKeyArt(doomsday, title('thunderbolts'))).toBe(false)
    })

    it('key art from the release phase on, or when nothing is left', () => {
        expect(canShowKeyArt(doomsday, { phase: 'Phase 6' })).toBe(true)
        expect(canShowKeyArt(doomsday, null)).toBe(true)
    })

    it('unknown phases stay safe (no key art)', () => {
        expect(canShowKeyArt(doomsday, { phase: null })).toBe(false)
        expect(canShowKeyArt({ phase: null }, { phase: 'Phase 6' })).toBe(false)
    })
})

describe('trailer filter (TMDB videos)', () => {
    const raw = [
        { key: 'AAAAAAAAAAA', name: 'Clip: Hammer', site: 'YouTube', type: 'Clip', official: true },
        { key: 'BBBBBBBBBBB', name: 'Teaser', site: 'YouTube', type: 'Teaser', official: true },
        { key: 'CCCCCCCCCCC', name: 'Making of', site: 'YouTube', type: 'Featurette', official: true },
        { key: 'DDDDDDDDDDD', name: 'Fan trailer', site: 'YouTube', type: 'Trailer', official: false },
        { key: 'EEEEEEEEEEE', name: 'Official Trailer', site: 'YouTube', type: 'Trailer', official: true },
        { key: 'FFFFFFFFFFF', name: 'Behind the Scenes', site: 'YouTube', type: 'Behind the Scenes' },
        { key: 'GGGGGGGGGGG', name: 'Vimeo trailer', site: 'Vimeo', type: 'Trailer' },
        { key: 'bad key!', name: 'Broken', site: 'YouTube', type: 'Trailer' },
    ]

    it('keeps only YouTube trailers and teasers, official trailers first', () => {
        expect(filterTrailerVideos(raw).map(video => video.name)).toEqual(['Official Trailer', 'Fan trailer', 'Teaser'])
    })

    it('rejects anything that is not a list', () => {
        expect(filterTrailerVideos(null)).toEqual([])
        expect(filterTrailerVideos('<!doctype html>')).toEqual([])
    })

    it('client guard re-filters the API response and parses the bundled URL', () => {
        expect(parseTrailers({ videos: raw }).every(video => video.type === 'Trailer' || video.type === 'Teaser')).toBe(true)
        expect(parseTrailers('<!doctype html>')).toEqual([])
        expect(trailerFromUrl('https://www.youtube.com/watch?v=uHBnrJowBZE')?.key).toBe('uHBnrJowBZE')
        expect(trailerFromUrl('not a url')).toBeNull()
    })

    it('embeds through youtube-nocookie', () => {
        expect(youtubeEmbedUrl('uHBnrJowBZE')).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/uHBnrJowBZE\?/)
    })
})

describe('TMDB credits parsing', () => {
    it('accepts the route shape and drops anything else', () => {
        expect(parseCredits({ directors: ['Kenneth Branagh'], cast: ['Chris Hemsworth', 3], episodeCount: null }))
            .toEqual({ directors: ['Kenneth Branagh'], cast: ['Chris Hemsworth'], episodeCount: null })
        expect(parseCredits('<!doctype html>')).toBeNull()
        expect(parseCredits({ error: 'nope' })).toBeNull()
    })
})

const BP_CHAIN = ['captain-america-civil-war', 'avengers-age-of-ultron', 'captain-america-the-winter-soldier', 'ant-man', 'the-avengers', 'iron-man', 'captain-america-the-first-avenger', 'thor']

describe('recap levels', () => {
    const watchedThree = new Set(['iron-man', 'the-incredible-hulk', 'iron-man-2'])
    const levelsFor = (target: string, watched: Set<string>) => buildRecapLevels({
        target,
        ordered: inDepthOrder.map(entry => entry.slug),
        index,
        summaries: recapTexts,
        watched,
    })

    it('title-page row: describes the default level only, hides an empty "Voor mij" (no "Gedetailleerd" fallback)', () => {
        // Black Panther, only Iron Man watched (Iron Man has no published recap): "Voor mij" is empty -> no row,
        // even though "Gedetailleerd" has 8 titles (it would list titles the user has not seen).
        const bp = levelsFor('black-panther', new Set(['iron-man']))
        expect(bp.for_me).toEqual([])
        expect(recapRowLevel(bp, 'for_me')).toBeNull()
        expect(bp.detailed).toHaveLength(8)
        expect(bp.detailed.some(item => item.summary)).toBe(true)
        // After "Direct instappen" the row opens and describes "Alleen gemist · 7".
        expect(recapRowLevel(bp, defaultRecapLevel({ slug: 'black-panther', jumpInTarget: 'black-panther', anchorSlug: 'black-panther' }))).toBe('missed')
        expect(bp.missed).toHaveLength(7)
        // Thor with three watched: "Voor mij" has text, so it stays.
        expect(recapRowLevel(levelsFor('thor', watchedThree), 'for_me')).toBe('for_me')
        // Nothing missed after a jump-in, or no prerequisites at all: no row.
        const allSeen = levelsFor('black-panther', new Set(BP_CHAIN))
        expect(recapRowLevel(allSeen, 'missed')).toBeNull()
        const empty = { for_me: [], detailed: [], missed: [] }
        expect(recapRowLevel(empty, 'for_me')).toBeNull()
        // A level whose titles have no recap text counts as empty.
        expect(recapRowLevel({ for_me: [], detailed: [{ slug: 'x', summary: null, watched: false }], missed: [] }, 'for_me')).toBeNull()
    })

    it('"Voor mij" is the default, also when nothing was missed (no auto-switch)', () => {
        expect(defaultRecapLevel({ slug: 'thor', jumpInTarget: null, anchorSlug: null })).toBe('for_me')
        const levels = levelsFor('the-avengers', new Set(['iron-man', 'iron-man-2', 'thor', 'captain-america-the-first-avenger', 'the-incredible-hulk']))
        expect(levels.missed).toEqual([])
        expect(defaultRecapLevel({ slug: 'the-avengers', jumpInTarget: null, anchorSlug: null })).toBe('for_me')
    })

    it('"Alleen gemist" only for the jump-in target that is also the anchor', () => {
        expect(defaultRecapLevel({ slug: 'black-panther', jumpInTarget: 'black-panther', anchorSlug: 'black-panther' })).toBe('missed')
        expect(defaultRecapLevel({ slug: 'black-panther', jumpInTarget: 'black-panther', anchorSlug: 'thor' })).toBe('for_me')
        expect(defaultRecapLevel({ slug: 'thor', jumpInTarget: 'black-panther', anchorSlug: 'black-panther' })).toBe('for_me')
    })

    it('Thor "Voor mij": the latest watched titles with a recap (Iron Man 2, then Hulk)', () => {
        const levels = levelsFor('thor', watchedThree)
        expect(levels.for_me.map(item => item.slug)).toEqual(['iron-man-2', 'the-incredible-hulk'])
        expect(levels.for_me.every(item => item.watched && item.summary)).toBe(true)
        expect(levels.detailed).toEqual([])
        expect(readingMinutes(levels.for_me)).toBeGreaterThanOrEqual(1)
    })

    it('Doomsday: 8 prerequisites, none with a published recap (stub stays text-less)', () => {
        const levels = levelsFor('avengers-doomsday', new Set())
        expect(levels.for_me).toEqual([])
        expect(levels.detailed).toHaveLength(8)
        expect(levels.missed).toHaveLength(8)
        expect(levels.detailed.every(item => item.summary === null)).toBe(true)
        expect(recapTexts.has('avengers-doomsday')).toBe(false)
    })

    it('"Gedetailleerd" follows the chain in release order; "Alleen gemist" drops watched titles', () => {
        const levels = levelsFor('the-avengers', new Set(['iron-man']))
        expect(levels.detailed[0]?.slug).toBe('iron-man')
        expect(levels.missed.map(item => item.slug)).not.toContain('iron-man')
        expect(levels.missed.length).toBe(levels.detailed.length - 1)
    })
})

describe('countdown', () => {
    const today = new Date(2026, 10, 26)

    it('next release is Doomsday, 22 days after 26 November 2026', () => {
        const next = nextUpcomingRelease(mcuTitles, today)
        expect(next?.slug).toBe('avengers-doomsday')
        expect(daysUntil(next!.release_date, today)).toBe(22)
        expect(releasedToday(mcuTitles, today)).toBeNull()
        expect(releasedToday(mcuTitles, new Date(2026, 11, 18))?.slug).toBe('avengers-doomsday')
        expect(nextUpcomingRelease(mcuTitles, new Date(2026, 11, 18))?.slug).toBe('avengers-secret-wars')
    })

    it('counts down to films only: a series never shows as "in cinemas"', () => {
        const spidey = mcuTitles.find(title => title.slug === 'your-friendly-neighborhood-spider-man-season-2')!
        expect(nextUpcomingRelease([spidey], new Date(2026, 11, 20))).toBeNull()
        expect(releasedToday(mcuTitles, new Date(2027, 0, 13))).toBeNull()
        expect(nextUpcomingRelease(mcuTitles, new Date(2028, 0, 1))?.slug).toBe('x-men-2028')
    })

    it('days are counted in local calendar days', () => {
        expect(daysUntil('2026-12-18', new Date(2026, 11, 17, 23, 59))).toBe(1)
        expect(daysUntil('2026-12-18', new Date(2026, 11, 18, 0, 1))).toBe(0)
    })

    it('"Nog 8 titels vóór Doomsday": the prerequisite chain minus watched', () => {
        expect(readinessCount('avengers-doomsday', index, new Set())).toEqual({ remaining: 8, total: 8 })
        expect(readinessCount('avengers-doomsday', index, new Set(['thunderbolts', 'loki-season-2']))).toEqual({ remaining: 6, total: 8 })
        expect(readinessCount('iron-man', index, new Set())).toEqual({ remaining: 0, total: 0 })
    })

    it('renders the text from data in nl and en', () => {
        const i18n = createI18n({ legacy: false, locale: 'nl', messages: { nl: nlHome, en: enHome } })
        const { t } = i18n.global
        const count = readinessCount('avengers-doomsday', index, new Set())
        const name = shortTitle(title('avengers-doomsday').title)
        expect(t('home.countdown.remaining', { n: count.remaining, title: name }, count.remaining)).toBe('Nog 8 titels vóór Doomsday')
        expect(t('home.countdown.remaining', { n: 1, title: name }, 1)).toBe('Nog 1 titel vóór Doomsday')
        expect(t('home.countdown.daysUntil', 22)).toBe('dagen tot')
        i18n.global.locale.value = 'en'
        expect(t('home.countdown.remaining', { n: 8, title: name }, 8)).toBe('8 titles to go before Doomsday')
    })
})

describe('title page helpers', () => {
    it('Thor is title 4 of 7 in Phase 1 (Hoofdverhaal)', () => {
        expect(phasePosition('thor', inDepthOrder)).toEqual({ phase: 'Phase 1', index: 4, total: 7, allMovies: false })
    })

    it('short titles drop the franchise prefix', () => {
        expect(shortTitle('Avengers: Doomsday')).toBe('Doomsday')
        expect(shortTitle('Thor')).toBe('Thor')
    })

    it('"Hoort bij" lists titles sharing characters, in release order', () => {
        const related = relatedTitles(title('thor'), mcuTitles).map(entry => entry.slug)
        expect(related).toHaveLength(4)
        expect(related).toContain('thor-the-dark-world')
        expect(related).not.toContain('thor')
        const dates = related.map(slug => title(slug).release_date)
        expect([...dates].sort()).toEqual(dates)
    })
})
