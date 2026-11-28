/**
 * The location screen (docs/plan-locations.md phase 2; design rules uTVdg):
 * which place a key opens, the canonical key in the address bar, ?from= as
 * origin only when the place lists that title, Back, the switcher row and
 * the timeline tab.
 */
import { describe, expect, it } from 'vitest'
import { locationAlias } from '#shared/catalog'
import { locations, mcuTitles } from '~/data/catalog'
import { firstQueryValue, locationLabel, locationPageKey, locationScreenRoute, locationScreenState, titlePath } from '~/utils/locationScreen'
import { tabOf } from '~/utils/viewTransition'

const slugs = new Set(mcuTitles.map(title => title.slug))
const titleExists = (slug: string) => slugs.has(slug)
const guest = { watched: new Set<string>(), spoilerFilterOn: true }
const sawLoki = { watched: new Set(['loki']), spoilerFilterOn: true }
const filterOff = { watched: new Set<string>(), spoilerFilterOn: false }

function open(key: string, from: string | null, viewer = guest) {
    return locationScreenState({ key, from, locations, viewer, titleExists })
}

describe('location screen state', () => {
    it('opens a plain place by id with its origin title and switcher', () => {
        const state = open('asgard', 'thor')
        expect(state.location?.id).toBe('asgard')
        expect(state.locked).toBe(false)
        expect(state.canonicalKey).toBe('asgard')
        expect(state.originSlug).toBe('thor')
        expect(state.backPath).toBe('/title/thor')
        expect(state.switcher.map(chip => chip.id)).toEqual(['earth', 'asgard', 'jotunheim'])
        // Phase 5b: the start panel and the island walk the same places.
        expect(state.chips.map(chip => chip.id)).toEqual(['earth', 'asgard', 'jotunheim'])
        expect(state.hiddenIndex).toBeNull()
    })

    it('goes back to the timeline without ?from=', () => {
        const state = open('asgard', null)
        expect(state.originSlug).toBeNull()
        expect(state.backPath).toBe('/timeline')
        expect(state.switcher).toEqual([])
        expect(state.chips).toEqual([])
    })

    it('ignores ?from= when the place does not list that title, or the title does not exist', () => {
        expect(open('asgard', 'iron-man').originSlug).toBeNull()
        expect(open('asgard', 'iron-man').backPath).toBe('/timeline')
        expect(open('asgard', 'no-such-title').originSlug).toBeNull()
    })

    it('hides the switcher when the origin title has a single place', () => {
        const single = mcuTitles.find(title => locations.filter(location => location.title_slugs.includes(title.slug)).length === 1)
        expect(single).toBeDefined()
        const place = locations.find(location => location.title_slugs.includes(single!.slug))!
        expect(open(place.id, single!.slug).switcher).toEqual([])
        // The single place is still the title's place list (the island then has no previous/next).
        expect(open(place.id, single!.slug).chips.map(chip => chip.id)).toEqual([place.id])
    })

    it('wants the alias in the URL while the name is locked, whatever key opened it', () => {
        const alias = locationAlias('the-void')
        for (const key of ['the-void', alias]) {
            const state = open(key, 'loki')
            expect(state.location?.id).toBe('the-void')
            expect(state.locked).toBe(true)
            expect(state.canonicalKey).toBe(alias)
            expect(state.canonicalKey).not.toContain('void')
        }
    })

    it('wants the plain id once the lock is lifted (spoiler title watched or filter off)', () => {
        const alias = locationAlias('the-void')
        expect(open(alias, 'loki', sawLoki).canonicalKey).toBe('the-void')
        expect(open(alias, 'loki', filterOff).canonicalKey).toBe('the-void')
        expect(open(alias, 'loki', sawLoki).locked).toBe(false)
    })

    it('numbers a locked place among the origin title\'s locked places', () => {
        expect(open('the-void', 'loki').hiddenIndex).toBe(1)
        expect(open('citadel-end-of-time', 'loki').hiddenIndex).toBe(2)
        // Without an origin there is nothing to number against.
        expect(open('the-void', null).hiddenIndex).toBeNull()
        // A single locked place on a title is not numbered.
        expect(open('ego', 'guardians-of-the-galaxy-vol-2').hiddenIndex).toBeNull()
    })

    it('switcher chips of a locked title link to aliases, never to the names', () => {
        const keys = open('asgard', 'loki').switcher.map(chip => chip.key)
        expect(keys).toContain(locationAlias('the-void'))
        expect(keys).toContain(locationAlias('citadel-end-of-time'))
        expect(keys.join(' ')).not.toMatch(/void|citadel/)
    })

    it('an unknown key has no place; Back goes to an existing ?from= title, else the timeline', () => {
        expect(open('atlantis', 'thor')).toMatchObject({ location: null, canonicalKey: null, backPath: '/title/thor' })
        expect(open('atlantis', 'no-such-title').backPath).toBe('/timeline')
        expect(open('hidden-zzzz', null).location).toBeNull()
    })
})

describe('location screen, Earth variant (phase 3)', () => {
    it('keeps Back on the title after a pin switch to a place that title does not list', () => {
        // The Avengers plays in New York; London is another pin on the same globe.
        const ny = open('new-york-sanctum', 'the-avengers')
        expect(ny.originSlug).toBe('the-avengers')
        expect(ny.backSlug).toBe('the-avengers')
        const london = open('london', 'the-avengers')
        expect(london.originSlug).toBeNull()
        expect(london.backSlug).toBe('the-avengers')
        expect(london.backPath).toBe('/title/the-avengers')
        // The whole globe lists the title itself.
        expect(open('earth', 'the-avengers').originSlug).toBe('the-avengers')
    })

    it('still ignores ?from= off Earth, or for a title that never plays on Earth', () => {
        expect(open('asgard', 'iron-man').backSlug).toBeNull()
        const offEarth = mcuTitles.find(title => !locations.some(location => (location.id === 'earth' || location.parent_code === 'earth') && location.title_slugs.includes(title.slug)))
        expect(offEarth).toBeDefined()
        expect(open('london', offEarth!.slug).backPath).toBe('/timeline')
        expect(open('london', 'no-such-title').backSlug).toBeNull()
    })

    it('shows Earth in the viewer\'s language and every other place as in the data', () => {
        const t = (key: string) => (key === 'location.onEarth' ? 'Aarde' : key)
        expect(locationLabel({ id: 'earth', name: 'Earth' }, t)).toBe('Aarde')
        expect(locationLabel({ id: 'london', name: 'London' }, t)).toBe('London')
        expect(locationLabel({ id: 'new-york-sanctum', name: 'New York City' }, t)).toBe('New York City')
    })

    it('gives every place on the globe one page key, so a pin switch keeps the globe', () => {
        expect(locationPageKey('new-york-sanctum', locations)).toBe('location:earth')
        expect(locationPageKey('earth', locations)).toBe('location:earth')
        expect(locationPageKey(locationAlias('new-asgard'), locations)).toBe('location:earth')
        expect(locationPageKey('asgard', locations)).toBe('location:asgard')
        expect(locationPageKey('jotunheim', locations)).toBe('location:jotunheim')
        expect(locationPageKey('atlantis', locations)).toBe('location:atlantis')
    })
})

describe('location screen routes', () => {
    it('keeps ?from= on a location route', () => {
        expect(locationScreenRoute('asgard', 'thor')).toEqual({ path: '/location/asgard', query: { from: 'thor' } })
        expect(locationScreenRoute('asgard', null)).toEqual({ path: '/location/asgard', query: {} })
        expect(titlePath('thor')).toBe('/title/thor')
    })

    it('reads the first query value', () => {
        expect(firstQueryValue('thor')).toBe('thor')
        expect(firstQueryValue(['loki', 'thor'])).toBe('loki')
        expect(firstQueryValue('')).toBeNull()
        expect(firstQueryValue(undefined)).toBeNull()
    })

    it('puts the location screen in the timeline tab', () => {
        expect(tabOf('/location/asgard')).toBe('timeline')
        expect(tabOf(`/location/${locationAlias('the-void')}`)).toBe('timeline')
    })
})
