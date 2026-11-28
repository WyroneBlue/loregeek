/**
 * Locations from the title page (docs/plan-locations.md phase 1; design rules
 * uTVdg): chips per title, the name lock, neutral URL keys, the origin title
 * and the travel effect per place.
 */
import { describe, expect, it } from 'vitest'
import {
    isNameLocked,
    isOriginOf,
    locationAlias,
    locationRouteKey,
    locationsForTitle,
    resolveLocationKey,
    splitLocationTitles,
    titleLocationChips,
    transitionPresetFor,
} from '#shared/catalog'
import { locationsSchema } from '#shared/schemas'
import { locations, mcuTitles } from '~/data/catalog'

const NAME_LOCKED = ['new-asgard', 'the-void', 'citadel-end-of-time', 'ego']
const guest = { watched: new Set<string>(), spoilerFilterOn: true }
const byId = (id: string) => {
    const location = locations.find(entry => entry.id === id)
    if (!location) throw new Error(`missing location ${id}`)
    return location
}

describe('locations per title', () => {
    it('keeps the Earth chip only when the title has no specific Earth place', () => {
        expect(locationsForTitle('thor', locations).map(location => location.id)).toContain('earth')
        const ironMan3 = locationsForTitle('iron-man-3', locations).map(location => location.id)
        expect(ironMan3).not.toContain('earth')
        expect(ironMan3.length).toBeGreaterThan(0)
    })

    it('Infinity War has the most chips: 11 places minus Earth', () => {
        const all = locations.filter(location => location.title_slugs.includes('avengers-infinity-war'))
        expect(all.length).toBe(11)
        expect(locationsForTitle('avengers-infinity-war', locations).length).toBe(10)
    })

    it('every title has at most 10 chips, and titles without places have none', () => {
        const counts = mcuTitles.map(title => locationsForTitle(title.slug, locations).length)
        expect(Math.max(...counts)).toBe(10)
        expect(counts.some(count => count === 0)).toBe(true)
    })
})

describe('name lock', () => {
    it('marks exactly the four places whose name gives the story away, each with a lifting title', () => {
        const marked = locations.filter(location => location.name_spoiler === true).map(location => location.id).sort()
        expect(marked).toEqual([...NAME_LOCKED].sort())
        for (const id of NAME_LOCKED) expect(byId(id).spoiler_after_slug).not.toBeNull()
    })

    it('locks while the spoiler title is unwatched and the filter is on', () => {
        const voidPlace = byId('the-void')
        expect(isNameLocked(voidPlace, guest)).toBe(true)
        expect(isNameLocked(voidPlace, { watched: new Set(['loki']), spoilerFilterOn: true })).toBe(false)
        expect(isNameLocked(voidPlace, { watched: new Set(), spoilerFilterOn: false })).toBe(false)
        expect(isNameLocked(byId('asgard'), guest)).toBe(false)
    })

    it('the schema refuses a name lock without a lifting title', () => {
        const broken = [{ ...byId('the-void'), spoiler_after_slug: null }]
        expect(locationsSchema.safeParse(broken).success).toBe(false)
    })

    it('numbers two locked chips on Loki as Verborgen plek 1 and 2', () => {
        const chips = titleLocationChips('loki', locations, guest)
        const locked = chips.filter(chip => chip.kind === 'locked')
        expect(locked.map(chip => chip.hiddenIndex)).toEqual([1, 2])
        expect(locked.every(chip => chip.key.startsWith('hidden-'))).toBe(true)
        expect(chips.filter(chip => chip.kind === 'place').every(chip => chip.hiddenIndex === null)).toBe(true)
    })

    it('a single locked chip has no number', () => {
        const chips = titleLocationChips('guardians-of-the-galaxy-vol-2', locations, guest)
        const locked = chips.filter(chip => chip.kind === 'locked')
        expect(locked.length).toBe(1)
        expect(locked[0]!.hiddenIndex).toBeNull()
    })

    it('after watching Loki the chips show the real places again', () => {
        const chips = titleLocationChips('loki', locations, { watched: new Set(['loki']), spoilerFilterOn: true })
        expect(chips.every(chip => chip.kind === 'place' && chip.key === chip.id)).toBe(true)
    })
})

describe('neutral URL key', () => {
    it('gives every place a unique alias that contains neither its id nor its name', () => {
        const aliases = locations.map(location => locationAlias(location.id))
        expect(new Set(aliases).size).toBe(locations.length)
        for (const location of locations) {
            const alias = locationAlias(location.id)
            expect(alias).toMatch(/^hidden-[0-9a-z]+$/)
            expect(alias).not.toContain(location.id)
            expect(alias.toLowerCase()).not.toContain(location.name.toLowerCase().replace(/\s+/g, '-'))
        }
    })

    it('resolves both the id and the alias, and nothing else', () => {
        const voidPlace = byId('the-void')
        expect(resolveLocationKey('the-void', locations)?.id).toBe('the-void')
        expect(resolveLocationKey(locationAlias('the-void'), locations)?.id).toBe('the-void')
        expect(resolveLocationKey('hidden-nope', locations)).toBeNull()
        expect(resolveLocationKey('nowhere', locations)).toBeNull()
        expect(locationRouteKey(voidPlace, true)).toBe(locationAlias('the-void'))
        expect(locationRouteKey(voidPlace, false)).toBe('the-void')
    })
})

describe('origin title (?from=)', () => {
    const newYork = locations.find(location => location.parent_code === 'earth' && location.title_slugs.includes('the-avengers'))!

    it('counts only when the place lists the title', () => {
        expect(isOriginOf('the-avengers', newYork)).toBe(true)
        expect(isOriginOf('loki', byId('asgard'))).toBe(true)
        expect(isOriginOf('black-panther', byId('asgard'))).toBe(false)
        expect(isOriginOf(null, byId('asgard'))).toBe(false)
    })

    it('stays listed while unwatched and is not counted as a later title', () => {
        const titles = newYork.title_slugs.map(slug => ({ slug }))
        const withFrom = splitLocationTitles(titles, { watched: new Set(), spoilerFilterOn: true, hereSlug: null, fromSlug: 'the-avengers' })
        expect(withFrom.visible.map(title => title.slug)).toEqual(['the-avengers'])
        expect(withFrom.hidden).toBe(titles.length - 1)
        const without = splitLocationTitles(titles, { watched: new Set(), spoilerFilterOn: true, hereSlug: null })
        expect(without.visible).toEqual([])
    })
})

describe('travel effect', () => {
    it('uses the signature preset, Earth for every Earth place, the type default otherwise, none while locked', () => {
        expect(transitionPresetFor(byId('vormir'), false)).toBe('vormir')
        expect(transitionPresetFor(byId('quantum-realm'), false)).toBe('quantum')
        expect(transitionPresetFor(byId('earth'), false)).toBe('earth')
        const pin = locations.find(location => location.parent_code === 'earth')!
        expect(transitionPresetFor(pin, false)).toBe('earth')
        const plain = locations.find(location => location.parent_code === null && !location.transition_preset && location.name_spoiler !== true)!
        expect(transitionPresetFor(plain, false)).toBe(plain.type)
        expect(transitionPresetFor(byId('the-void'), true)).toBe('none')
    })

    it('has exactly eight signature presets', () => {
        expect(locations.filter(location => location.transition_preset).length).toBe(8)
    })
})
