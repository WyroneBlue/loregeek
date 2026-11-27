/**
 * "Starten bij" (3D settings v3): where the 3D timeline opens. The fallback
 * chain is always: the chosen target, then "Hier ben je", then the first title.
 */
import { describe, expect, it } from 'vitest'
import { startIndex, type StartOptions } from '~/utils/favoriteHeroes'

const slugs = ['iron-man', 'the-incredible-hulk', 'iron-man-2', 'thor', 'captain-america-the-first-avenger']
const base: StartOptions = { startAt: 'next', favoriteHero: null, hereSlug: 'iron-man-2', lastSlug: 'thor' }

describe('startIndex', () => {
    it('beginning opens at the first title', () => {
        expect(startIndex(slugs, { ...base, startAt: 'beginning' })).toBe(0)
    })

    it('resume opens at the last focused title', () => {
        expect(startIndex(slugs, { ...base, startAt: 'resume' })).toBe(3)
    })

    it('next opens at "Hier ben je"', () => {
        expect(startIndex(slugs, base)).toBe(2)
    })

    it('hero opens at the hero\'s first title', () => {
        expect(startIndex(slugs, { ...base, startAt: 'hero', favoriteHero: 'captain-america' })).toBe(4)
    })

    it('falls back to "Hier ben je" when the target is missing or filtered out', () => {
        expect(startIndex(slugs, { ...base, startAt: 'resume', lastSlug: null })).toBe(2)
        expect(startIndex(slugs, { ...base, startAt: 'resume', lastSlug: 'loki' })).toBe(2)
        expect(startIndex(slugs, { ...base, startAt: 'hero', favoriteHero: null })).toBe(2)
        expect(startIndex(slugs, { ...base, startAt: 'hero', favoriteHero: 'moon-knight' })).toBe(2)
    })

    it('falls back to the first title without "Hier ben je"', () => {
        expect(startIndex(slugs, { ...base, hereSlug: null })).toBe(0)
        expect(startIndex(slugs, { ...base, startAt: 'resume', lastSlug: null, hereSlug: 'unknown' })).toBe(0)
        expect(startIndex([], { ...base, startAt: 'beginning' })).toBe(0)
    })
})
