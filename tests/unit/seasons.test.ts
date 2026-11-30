import { describe, expect, it } from 'vitest'
import { groupByPhase, groupTitleCards, seasonsOf, sortTitles, titlesForMode } from '#shared/catalog'
import * as catalog from '~/data/catalog'

const all = sortTitles(titlesForMode(catalog.mcuTitles, 'in_depth'), 'release').filter(title => title.release_status === 'released')
const inPhase = (phase: string) => all.filter(title => title.phase === phase)
const slugs = (titles: ReadonlyArray<{ slug: string }>) => titles.map(title => title.slug)

describe('seasonsOf', () => {
    it('returns the seasons of a show in season order', () => {
        expect(slugs(seasonsOf([...all].reverse(), 'what-if'))).toEqual(['what-if', 'what-if-season-2', 'what-if-season-3'])
    })

    it('is empty for a title without a series key', () => {
        expect(seasonsOf(all, null)).toEqual([])
        expect(seasonsOf(all, undefined)).toEqual([])
    })
})

describe('groupTitleCards', () => {
    it('leaves seasons from other phases off the card', () => {
        const card = groupTitleCards(inPhase('Phase 4'), all).find(entry => entry.lead.slug === 'what-if')
        expect(slugs(card?.seasons ?? [])).toEqual(['what-if'])
    })

    it('merges the seasons of one phase into one card with the poster of the first and the name of the show', () => {
        const cards = groupTitleCards(inPhase('Phase 5'), all).filter(entry => entry.lead.series_key === 'what-if')
        expect(cards).toHaveLength(1)
        expect(cards[0]?.lead.slug).toBe('what-if-season-2')
        expect(cards[0]?.show.slug).toBe('what-if')
        expect(slugs(cards[0]?.seasons ?? [])).toEqual(['what-if-season-2', 'what-if-season-3'])
    })

    it.each(['simple', 'in_depth', 'extreme'] as const)('shows every title exactly once, in its own phase (%s)', (mode) => {
        const released = sortTitles(titlesForMode(catalog.mcuTitles, mode), 'release').filter(title => title.release_status === 'released')
        for (const [phase, titles] of groupByPhase(released)) {
            const shown = groupTitleCards(titles, released).flatMap(card => (card.seasons.length ? card.seasons : [card.lead]))
            expect(shown.every(title => title.phase === phase)).toBe(true)
            expect(slugs(shown).sort()).toEqual(slugs(titles).sort())
        }
    })

    it('keeps films and single-season shows as plain cards', () => {
        const plain = groupTitleCards(inPhase('Phase 4'), all).find(entry => entry.lead.slug === 'wandavision')
        expect(plain?.seasons).toEqual([])
    })

    it('shows no season chips when only one season is available', () => {
        const onlyFirst = all.filter(title => title.slug === 'loki')
        expect(groupTitleCards(onlyFirst, onlyFirst)).toEqual([{ lead: onlyFirst[0], show: onlyFirst[0], seasons: [] }])
    })
})

describe('older shows are split per season', () => {
    it.each([
        ['agents-of-shield', 7], ['agent-carter', 2], ['daredevil-netflix', 3], ['jessica-jones', 3],
        ['luke-cage', 2], ['iron-fist', 2], ['the-punisher', 2],
    ])('%s has %i seasons, numbered from 1, also in story order', (key, count) => {
        const seasons = seasonsOf(catalog.mcuTitles, key)
        expect(seasons.map(title => title.season_number)).toEqual(Array.from({ length: count }, (_, i) => i + 1))
        expect(slugs(sortTitles(seasons, 'story'))).toEqual(slugs(seasons))
        expect(slugs(sortTitles(seasons, 'release'))).toEqual(slugs(seasons))
    })

    it('keeps the S.H.I.E.L.D. note about the later seasons on the last one', () => {
        const withNote = seasonsOf(catalog.mcuTitles, 'agents-of-shield').filter(title => title.retcon_notes)
        expect(slugs(withNote)).toEqual(['agents-of-shield-season-7'])
    })
})
