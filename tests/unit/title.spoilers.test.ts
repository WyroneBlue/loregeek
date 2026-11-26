import { describe, expect, it } from 'vitest'
import { hasPublishedRecap, isCastVisible } from '#shared/catalog'
import { publishedRecaps } from '~/data/catalog'

describe('cast visibility (review SHOULD 1)', () => {
    const base = { spoilerFilterOn: true, watched: false, isHere: false, revealed: false }

    it('covered for a later unwatched title while the filter is on', () => {
        expect(isCastVisible(base)).toBe(false)
    })

    it('visible for a watched title, the next-up title, after a reveal, or with the filter off', () => {
        expect(isCastVisible({ ...base, watched: true })).toBe(true)
        expect(isCastVisible({ ...base, isHere: true })).toBe(true)
        expect(isCastVisible({ ...base, revealed: true })).toBe(true)
        expect(isCastVisible({ ...base, spoilerFilterOn: false })).toBe(true)
    })
})

describe('recap row (review SHOULD 2, d3TY0)', () => {
    const texts = new Map(publishedRecaps.flatMap(entry => (entry.summary ? [[entry.title_slug, entry.summary] as const] : [])))

    it('shows only for titles with a published recap', () => {
        expect(hasPublishedRecap('thor', texts)).toBe(true)
        expect(hasPublishedRecap('avengers-endgame', texts)).toBe(true)
        expect(hasPublishedRecap('avengers-doomsday', texts)).toBe(false)
        expect(hasPublishedRecap('iron-man', texts)).toBe(false)
    })
})
