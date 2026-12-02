import { describe, expect, it } from 'vitest'
import { buildPrerequisiteIndex, buildRecapList, isCastVisible, recapRowVisible } from '#shared/catalog'
import { contextSummaries, publishedRecaps } from '~/data/catalog'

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

describe('recap row (review SHOULD 2, d3TY0; chain rule since "Jouw verhaal")', () => {
    const texts = new Map(publishedRecaps.flatMap(entry => (entry.summary ? [[entry.title_slug, entry.summary] as const] : [])))
    const index = buildPrerequisiteIndex(contextSummaries)
    const visible = (slug: string) => recapRowVisible(buildRecapList({ target: slug, ordered: [], index, summaries: texts, watched: new Set() }), false)

    it('shows when the chain has a published recap, also without an own recap', () => {
        expect(visible('the-avengers')).toBe(true)
        expect(visible('avengers-endgame')).toBe(true)
        // Doomsday: none of its 8 prerequisites has text yet; Iron Man and Thor have no prerequisites.
        expect(visible('avengers-doomsday')).toBe(false)
        expect(visible('iron-man')).toBe(false)
        expect(visible('thor')).toBe(false)
    })
})
