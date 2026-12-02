import { describe, expect, it } from 'vitest'
import {
    applyFilters,
    characterKey,
    emptyFilters,
    hasHiddenPeopleMatches,
    peopleAllowed,
    peopleOptions,
    pruneFilters,
    sortTitles,
    teamKey,
    titlesForMode,
} from '#shared/catalog'
import * as catalog from '~/data/catalog'

const alles = sortTitles(titlesForMode(catalog.mcuTitles, 'extreme'), 'release')
const bySlug = (slug: string) => catalog.mcuTitles.find(title => title.slug === slug)!
const none = () => undefined
const filterOff = peopleAllowed({ spoilerFilterOn: false, watched: new Set(), here: null })

describe('people keys', () => {
    it('joins spellings of one person', () => {
        expect(characterKey('Sam Wilson / Falcon')).toBe(characterKey('Sam Wilson / Captain America'))
        expect(characterKey('Kingpin / Wilson Fisk')).toBe(characterKey('Wilson Fisk / Kingpin'))
        expect(characterKey('Punisher / Frank Castle')).toBe(characterKey('Frank Castle / Punisher'))
        expect(characterKey('Charles Xavier')).toBe(characterKey('Charles Xavier / Professor X'))
    })

    it('keeps different people with the same hero name apart', () => {
        expect(characterKey('Steve Rogers / Captain America')).not.toBe(characterKey('Sam Wilson / Captain America'))
        expect(characterKey('Peter Quill / Star-Lord')).not.toBe(characterKey('T\'Challa / Star-Lord'))
    })

    it('joins team spellings', () => {
        expect(teamKey('Wakanda')).toBe(teamKey('Wakandans'))
    })
})

describe('character filter', () => {
    it('matches every spelling (OR within a group, AND between groups)', () => {
        const sam = applyFilters(alles, { ...emptyFilters(), characters: [characterKey('Sam Wilson')] }, none, filterOff)
        expect(sam.length).toBeGreaterThan(2)
        expect(sam.every(title => title.characters.some(name => characterKey(name) === 'sam wilson'))).toBe(true)

        const loki = { ...emptyFilters(), characters: ['loki'] }
        const either = applyFilters(alles, { ...loki, characters: ['loki', 'sam wilson'] }, none, filterOff)
        expect(either.length).toBeGreaterThan(applyFilters(alles, loki, none, filterOff).length)
        const seriesOnly = applyFilters(alles, { ...loki, types: ['series'] }, none, filterOff)
        expect(seriesOnly.every(title => title.type === 'series')).toBe(true)
    })
})

describe('spoiler gate (filter on)', () => {
    const watched = new Set(['iron-man', 'the-incredible-hulk', 'iron-man-2'])
    const here = bySlug('thor')
    const strict = peopleAllowed({ spoilerFilterOn: true, watched, here })

    it('only offers names from watched titles, the here title and earlier ones', () => {
        const keys = peopleOptions(alles, 'characters', slug => strict(bySlug(slug) ?? here), 'nl').map(option => option.key)
        expect(keys).toContain('tony stark')
        expect(keys).toContain('loki')
        // Thanos and Peter Parker only appear in later titles.
        expect(keys).not.toContain('thanos')
        expect(keys).not.toContain('peter parker')
    })

    it('hides later matches and says so without a count', () => {
        const filters = { ...emptyFilters(), characters: ['tony stark'] }
        const shown = applyFilters(alles, filters, none, strict).map(title => title.slug)
        expect(shown).toEqual(expect.arrayContaining(['iron-man', 'iron-man-2']))
        expect(shown).not.toContain('the-avengers')
        expect(hasHiddenPeopleMatches(alles, filters, none, strict)).toBe(true)
    })

    it('chooses a label from visible titles only', () => {
        const label = peopleOptions(alles, 'characters', slug => strict(bySlug(slug) ?? here)).find(option => option.key === 'tony stark')?.label
        expect(label).toBeDefined()
        expect(peopleOptions(alles, 'characters', () => false)).toEqual([])
    })

    it('shows only watched titles when there is no here title', () => {
        const onlyWatched = peopleAllowed({ spoilerFilterOn: true, watched, here: null })
        const shown = applyFilters(alles, { ...emptyFilters(), characters: ['tony stark'] }, none, onlyWatched)
        expect(shown.every(title => watched.has(title.slug))).toBe(true)
    })

    it('does not gate the list without a character or team filter', () => {
        expect(applyFilters(alles, emptyFilters(), none, () => false)).toHaveLength(alles.length)
        expect(hasHiddenPeopleMatches(alles, emptyFilters(), none, () => false)).toBe(false)
    })
})

describe('pruneFilters with people', () => {
    it('drops names that are no longer offered', () => {
        const filters = { ...emptyFilters(), characters: ['loki', 'thanos'], teams: ['avengers'] }
        const pruned = pruneFilters(filters, alles, { characters: new Set(['loki']), teams: new Set() })
        expect(pruned.characters).toEqual(['loki'])
        expect(pruned.teams).toEqual([])
    })
})
