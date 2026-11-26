import { describe, expect, it } from 'vitest'
import {
    computeProgress,
    estimateLines,
    heroTitleStyle,
    longestWordMaxSize,
    locationTexts,
    questionsForWatched,
    quizXp,
    searchTitles,
    shouldCollapseReview,
    sortTitles,
    titlesForMode,
    type WatchStatus,
} from '#shared/catalog'
import { levelFromXp, levelName, levelProgress, watchXp, XP_VALUES } from '#shared/xp'
import * as catalog from '~/data/catalog'
import { quizQuestions } from '../../server/data/quiz'

describe('progress', () => {
    it('leaves skipped titles out of the denominator', () => {
        const status = new Map<string, WatchStatus>([['a', 'watched'], ['b', 'watched'], ['c', 'skipped'], ['d', 'queued']])
        expect(computeProgress(['a', 'b', 'c', 'd', 'e'], status)).toEqual({ watched: 2, skipped: 1, total: 4, percent: 50 })
    })

    it('handles an empty scope', () => {
        expect(computeProgress([], new Map())).toEqual({ watched: 0, skipped: 0, total: 0, percent: 0 })
    })
})

describe('order', () => {
    it('sorts by release and by story', () => {
        const kern = titlesForMode(catalog.mcuTitles, 'simple')
        expect(sortTitles(kern, 'release')[0]?.slug).toBe('iron-man')
        expect(sortTitles(kern, 'story')[0]?.slug).toBe('captain-america-the-first-avenger')
    })
})

describe('xp', () => {
    it('uses 500 XP per level and the level names', () => {
        expect(levelFromXp(0)).toBe(1)
        expect(levelFromXp(499)).toBe(1)
        expect(levelFromXp(500)).toBe(2)
        expect(levelName(5)).toBe('Recruit')
        expect(levelName(6)).toBe('Agent')
        expect(levelName(40)).toBe('Eternal')
        expect(levelProgress(750)).toEqual({ level: 2, current: 250, needed: 500, percent: 50 })
    })

    it('has no streak values', () => {
        expect(Object.keys(XP_VALUES).sort()).toEqual(['badge', 'movie', 'quiz_correct', 'rating', 'series'])
        expect(watchXp('series')).toBe(150)
        expect(watchXp('movie')).toBe(100)
        expect(watchXp('special')).toBe(100)
    })
})

describe('quiz', () => {
    it('offers only questions of watched titles', () => {
        const offered = questionsForWatched(quizQuestions, new Set(['iron-man']))
        expect(offered.map(q => q.title_slug)).toEqual(['iron-man', 'iron-man'])
    })

    it('awards XP only for a correct first attempt', () => {
        expect(quizXp({ correct: true, firstAttempt: true })).toBe(25)
        expect(quizXp({ correct: true, firstAttempt: false })).toBe(0)
        expect(quizXp({ correct: false, firstAttempt: true })).toBe(0)
    })
})

describe('reviews', () => {
    const viewer = (watched: string[]) => ({ watched: new Set(watched), orderedSlugs: ['a', 'b', 'c'] })

    it('never collapses reviews without spoilers', () => {
        expect(shouldCollapseReview({ title_slug: 'a', contains_spoilers: false }, viewer([]))).toBe(false)
    })

    it('collapses spoiler reviews for viewers missing the title or a later one', () => {
        const review = { title_slug: 'a', contains_spoilers: true }
        expect(shouldCollapseReview(review, viewer([]))).toBe(true)
        expect(shouldCollapseReview(review, viewer(['a', 'b']))).toBe(true)
        expect(shouldCollapseReview(review, viewer(['a', 'b', 'c']))).toBe(false)
    })
})

describe('locations', () => {
    it('always returns the safe text', () => {
        const earth = catalog.locations.find(l => l.id === 'earth')
        if (!earth) throw new Error('earth missing')
        expect(locationTexts(earth, { watched: new Set(), spoilerFilterOn: true })).toEqual({ safe: earth.description_safe, extended: null })
    })
})

describe('hero title', () => {
    it('follows the mobile tiers', () => {
        expect(heroTitleStyle('Thor', 'mobile').fontSize).toBe(80)
        expect(heroTitleStyle('Avengers: Doomsday', 'mobile').fontSize).toBe(64)
        expect(heroTitleStyle('Shang-Chi and the Legend of the Ten Rings', 'mobile').fontSize).toBe(52)
        expect(heroTitleStyle('Doctor Strange in the Multiverse of Madness', 'mobile').fontSize).toBe(44)
    })

    it('steps down so the longest word fits with the fallback font', () => {
        // "INCREDIBLE" (10 chars) at 358 px: floor(358 / (10 * 0.56)) = 63 instead of the 64 tier.
        expect(heroTitleStyle('The Incredible Hulk', 'mobile').fontSize).toBe(63)
        expect(heroTitleStyle('The Incredible Hulk', 'mobile', { containerWidth: 350 }).fontSize).toBe(62)
        // "QUANTUMANIA" (11 chars) caps the 52 tier: floor(358 / (11 * 0.56)) = 58, so 52 stays.
        expect(heroTitleStyle('Ant-Man and the Wasp: Quantumania', 'mobile').fontSize).toBe(52)
        expect(longestWordMaxSize('THE INCREDIBLE HULK', 350)).toBe(62)
    })

    it('follows the desktop tiers', () => {
        expect(heroTitleStyle('Thor', 'desktop').fontSize).toBe(120)
        expect(heroTitleStyle('Avengers: Doomsday', 'desktop').fontSize).toBe(84)
        expect(heroTitleStyle('Doctor Strange in the Multiverse of Madness', 'desktop', { containerWidth: 700 }).fontSize).toBe(64)
        expect(heroTitleStyle('Thor', 'desktop').lineHeight).toBe(0.92)
    })

    it('wraps on words', () => {
        expect(estimateLines('THE LEGEND OF', 13)).toBe(1)
        expect(estimateLines('THE LEGEND OF THE', 13)).toBe(2)
    })
})

describe('search', () => {
    it('"iron" finds the three Iron Man films in Kernfilms', () => {
        const kern = titlesForMode(catalog.mcuTitles, 'simple')
        expect(searchTitles(kern, 'iron').map(t => t.slug)).toEqual(['iron-man', 'iron-man-2', 'iron-man-3'])
    })

    it('ignores case, accents and punctuation, and ranks prefixes first', () => {
        const titles = [{ title: 'Thor: Ragnarok', slug: 'r' }, { title: 'Avengers: Infinity War', slug: 'i' }, { title: 'Thor', slug: 't' }]
        expect(searchTitles(titles, 'THOR').map(t => t.slug)).toEqual(['t', 'r'])
        expect(searchTitles(titles, 'ragnarök').map(t => t.slug)).toEqual(['r'])
        expect(searchTitles(titles, '   ')).toEqual([])
    })
})
