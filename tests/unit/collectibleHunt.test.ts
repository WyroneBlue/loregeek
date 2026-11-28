/**
 * The daily hunt (utils/collectibleHunt.ts): where every collectible hides
 * for one person on one day, the slot it shows at per visit, and the
 * admin/test hook `?hunt=`.
 */
import { describe, expect, it } from 'vitest'
import { COLLECTIBLE_AREA_IDS, COLLECTIBLE_AREAS, COLLECTIBLE_STORY_LOCATIONS, DEFAULT_COLLECTIBLES, isOnEarth, type CollectibleAreaId } from '#shared/catalog'
import type { Collectible } from '#shared/schemas'
import { locations } from '~/data/catalog'
import {
    areaEntries, areaOpen, areaShown, hashUnit, huntLabel, localDay, parseHuntForce, pickSlot, planHunt, rankAreas,
    type HuntInput, type HuntPlan,
} from '~/utils/collectibleHunt'

const SEEDS = Array.from({ length: 1000 }, (_, i) => `seed-${i}`)
const NO_ONE_FOUND: ReadonlySet<string> = new Set()
/** Every world off Earth: the pool of someone who has watched everything. */
const ALL_WORLDS = locations.filter(location => !isOnEarth(location)).map(location => location.id)

function input(overrides: Partial<HuntInput> = {}): HuntInput {
    return { items: DEFAULT_COLLECTIBLES, found: NO_ONE_FOUND, seedKey: 'user-1', day: '2026-11-27', signedIn: true, webgl: true, locationPool: ALL_WORLDS, ...overrides }
}

function fixed(code: string, area: string, slot: string | null): Collectible {
    const base = DEFAULT_COLLECTIBLES.find(item => item.code === code)!
    return { ...base, placement: { mode: 'fixed', area, slot } }
}

const areasOf = (plan: ReturnType<typeof planHunt>) => Object.values(plan).map(place => place.area)
const sceneCount = (plan: ReturnType<typeof planHunt>) => areasOf(plan).filter(area => COLLECTIBLE_AREAS[area].kind === 'scene').length

describe('hashUnit and localDay', () => {
    it('is the same for the same text, strictly between 0 and 1, and spreads evenly', () => {
        expect(hashUnit('a|b|c')).toBe(hashUnit('a|b|c'))
        expect(hashUnit('a|b|c')).not.toBe(hashUnit('a|b|d'))
        const values = SEEDS.map(seed => hashUnit(seed))
        for (const value of values) {
            expect(value).toBeGreaterThan(0)
            expect(value).toBeLessThan(1)
        }
        const mean = values.reduce((sum, value) => sum + value, 0) / values.length
        expect(mean).toBeGreaterThan(0.45)
        expect(mean).toBeLessThan(0.55)
        // Every tenth of the range is used.
        expect(new Set(values.map(value => Math.floor(value * 10))).size).toBe(10)
    })

    it('localDay is the local calendar date', () => {
        expect(localDay(new Date(2026, 10, 27, 23, 59))).toBe('2026-11-27')
        expect(localDay(new Date(2027, 0, 5, 0, 0))).toBe('2027-01-05')
    })
})

describe('planHunt', () => {
    it('the same input gives the same plan', () => {
        for (const seedKey of SEEDS.slice(0, 50)) {
            expect(planHunt(input({ seedKey }))).toEqual(planHunt(input({ seedKey })))
        }
        // The order of the list does not matter: items are planned in sort_order.
        expect(planHunt(input({ items: [...DEFAULT_COLLECTIBLES].reverse() }))).toEqual(planHunt(input()))
    })

    it('plans every enabled item that is not found, one item per area', () => {
        for (const seedKey of SEEDS) {
            const plan = planHunt(input({ seedKey }))
            expect(Object.keys(plan).sort()).toEqual(DEFAULT_COLLECTIBLES.map(item => item.code).sort())
            const areas = areasOf(plan)
            expect(new Set(areas).size).toBe(areas.length)
            // A random item has no slot of its own: it is picked per visit.
            for (const place of Object.values(plan)) expect(place.slot).toBeNull()
        }
    })

    it('another day gives a different plan for most seeds, another person too', () => {
        const moved = SEEDS.filter(seedKey => JSON.stringify(planHunt(input({ seedKey }))) !== JSON.stringify(planHunt(input({ seedKey, day: '2026-11-28' }))))
        expect(moved.length).toBeGreaterThan(SEEDS.length * 0.99)
        const plans = new Set(SEEDS.map(seedKey => JSON.stringify(planHunt(input({ seedKey })))))
        expect(plans.size).toBeGreaterThan(SEEDS.length * 0.99)
    })

    it('every single item moves to another area on most days', () => {
        const days = Array.from({ length: 200 }, (_, i) => `day-${i}`)
        for (const item of DEFAULT_COLLECTIBLES) {
            let moves = 0
            for (let i = 1; i < days.length; i++) {
                if (planHunt(input({ day: days[i]! }))[item.code]!.area !== planHunt(input({ day: days[i - 1]! }))[item.code]!.area) moves++
            }
            expect(moves, item.code).toBeGreaterThan((days.length - 1) * 0.8)
        }
    })

    it('never plans a found or disabled item', () => {
        const found = new Set(['mind_stone', 'soul_stone'])
        const items = DEFAULT_COLLECTIBLES.map(item => (item.code === 'time_stone' ? { ...item, enabled: false } : item))
        for (const seedKey of SEEDS.slice(0, 200)) {
            const plan = planHunt(input({ seedKey, found, items }))
            expect(Object.keys(plan).sort()).toEqual(['power_stone', 'reality_stone', 'space_stone'])
        }
        expect(planHunt(input({ found: new Set(DEFAULT_COLLECTIBLES.map(item => item.code)) }))).toEqual({})
        expect(planHunt(input({ items: [] }))).toEqual({})
    })

    it('finding an item moves none of the others', () => {
        for (const seedKey of SEEDS.slice(0, 200)) {
            const before = planHunt(input({ seedKey }))
            const found = new Set<string>()
            for (const item of DEFAULT_COLLECTIBLES) {
                found.add(item.code)
                const after = planHunt(input({ seedKey, found: new Set(found) }))
                expect(after[item.code]).toBeUndefined()
                for (const [code, place] of Object.entries(after)) expect(place).toEqual(before[code])
            }
        }
    })

    it('a guest never gets an account area', () => {
        const accountAreas = COLLECTIBLE_AREA_IDS.filter(area => COLLECTIBLE_AREAS[area].audience === 'account')
        expect(accountAreas.length).toBeGreaterThan(0)
        let signedInUses = 0
        for (const seedKey of SEEDS) {
            for (const area of areasOf(planHunt(input({ seedKey, signedIn: false })))) expect(accountAreas).not.toContain(area)
            signedInUses += areasOf(planHunt(input({ seedKey }))).filter(area => accountAreas.includes(area)).length
        }
        expect(signedInUses).toBeGreaterThan(0)
    })

    it('without WebGL no item hides in a 3D scene', () => {
        for (const seedKey of SEEDS) {
            const plan = planHunt(input({ seedKey, webgl: false }))
            expect(sceneCount(plan)).toBe(0)
            expect(Object.keys(plan)).toHaveLength(DEFAULT_COLLECTIBLES.length)
        }
    })

    it('over 1000 seeds every area is used, and one to three of the six items hide in a 3D scene on average', () => {
        const used = new Map<CollectibleAreaId, number>()
        const perDay: number[] = []
        for (const seedKey of SEEDS) {
            const plan = planHunt(input({ seedKey }))
            for (const area of areasOf(plan)) used.set(area, (used.get(area) ?? 0) + 1)
            perDay.push(sceneCount(plan))
        }
        for (const area of COLLECTIBLE_AREA_IDS) expect(used.get(area) ?? 0, area).toBeGreaterThan(0)
        const average = perDay.reduce((sum, n) => sum + n, 0) / perDay.length
        const share = (n: number) => perDay.filter(count => count === n).length / perDay.length
        console.log(`hunt: on average ${average.toFixed(2)} of 6 items in a 3D scene (0: ${share(0)}, 1: ${share(1)}, 2: ${share(2)}, 3: ${share(3)})`)
        expect(average).toBeGreaterThanOrEqual(1)
        expect(average).toBeLessThanOrEqual(3)
        // "On most days one to three items hide in a 3D view".
        expect(1 - share(0)).toBeGreaterThan(0.8)
        // A heavier area is used more often than a page.
        expect(used.get('scene_universe')!).toBeGreaterThan(used.get('home')! * 1.5)
        expect(used.get('scene_location')!).toBeGreaterThan(used.get('home')!)
    })

    it('a fixed item takes its area and slot, and reserves the area before the random items', () => {
        const items = DEFAULT_COLLECTIBLES.map((item) => {
            if (item.code === 'soul_stone') return fixed('soul_stone', 'legal', 'page_end')
            if (item.code === 'time_stone') return fixed('time_stone', 'scene_earth', null)
            return item
        })
        for (const seedKey of SEEDS.slice(0, 300)) {
            const plan = planHunt(input({ seedKey, items }))
            // The last item in sort order still gets its own area.
            expect(plan.soul_stone).toEqual({ area: 'legal', slot: 'page_end' })
            expect(plan.time_stone).toEqual({ area: 'scene_earth', slot: null })
            const areas = areasOf(plan)
            expect(new Set(areas).size).toBe(areas.length)
        }
    })

    it('a fixed item is skipped where its area is closed or unknown; an unknown slot becomes any slot', () => {
        const community = [fixed('space_stone', 'community', 'page_end')]
        expect(planHunt(input({ items: community, signedIn: false }))).toEqual({})
        expect(planHunt(input({ items: community }))).toEqual({ space_stone: { area: 'community', slot: 'page_end' } })
        const scene = [fixed('space_stone', 'scene_earth', 'scene')]
        expect(planHunt(input({ items: scene, webgl: false }))).toEqual({})
        // The retired Werelden area is unknown now (the migration moved fixed rows to scene_location).
        expect(planHunt(input({ items: [fixed('space_stone', 'scene_worlds', 'scene')] }))).toEqual({})
        expect(planHunt(input({ items: [fixed('space_stone', 'nowhere', null)] }))).toEqual({})
        expect(planHunt(input({ items: [fixed('space_stone', 'home', 'attic')] }))).toEqual({ space_stone: { area: 'home', slot: null } })
    })

    it('with more items than areas they share, spread as evenly as possible', () => {
        const items: Collectible[] = Array.from({ length: 40 }, (_, i) => ({ ...DEFAULT_COLLECTIBLES[0]!, code: `item_${i}`, sort_order: i }))
        const plan = planHunt(input({ items }))
        expect(Object.keys(plan)).toHaveLength(40)
        const counts = new Map<string, number>()
        for (const area of areasOf(plan)) counts.set(area, (counts.get(area) ?? 0) + 1)
        expect(counts.size).toBe(COLLECTIBLE_AREA_IDS.length)
        expect(Math.max(...counts.values())).toBe(3)
        expect(Math.min(...counts.values())).toBe(2)
    })
})

describe('planHunt: the location screens (scene_location)', () => {
    const locationPlaces = (pool: readonly string[], seeds = SEEDS) => seeds.flatMap((seedKey) => {
        const plan = planHunt(input({ seedKey, locationPool: pool }))
        return Object.entries(plan).filter(([, place]) => place.area === 'scene_location').map(([code, place]) => ({ code, location: place.location, seedKey }))
    })

    it('every item placed there gets one location; other areas get none', () => {
        let placed = 0
        for (const seedKey of SEEDS) {
            for (const place of Object.values(planHunt(input({ seedKey })))) {
                if (place.area === 'scene_location') {
                    placed++
                    expect(typeof place.location).toBe('string')
                }
                else expect(place).not.toHaveProperty('location')
            }
        }
        expect(placed).toBeGreaterThan(0)
    })

    it('never on its story location', () => {
        const places = locationPlaces(ALL_WORLDS)
        expect(places.length).toBeGreaterThan(100)
        for (const { code, location } of places) expect(COLLECTIBLE_STORY_LOCATIONS[code] ?? [], `${code} at ${location}`).not.toContain(location)
        // The Soul Stone is never on Vormir, the Power Stone never on Morag or Xandar.
        expect(places.filter(place => place.code === 'soul_stone').map(place => place.location)).not.toContain('vormir')
        expect(places.filter(place => place.code === 'power_stone').some(place => place.location === 'morag' || place.location === 'xandar')).toBe(false)
    })

    it('only pool locations, and with a small pool every location gets its turn', () => {
        const pool = ['asgard', 'sakaar', 'titan']
        const places = locationPlaces(pool)
        for (const { location } of places) expect(pool).toContain(location)
        expect(new Set(places.map(place => place.location))).toEqual(new Set(pool))
    })

    it('an empty pool closes the area', () => {
        for (const seedKey of SEEDS) {
            const plan = planHunt(input({ seedKey, locationPool: [] }))
            expect(Object.values(plan).map(place => place.area)).not.toContain('scene_location')
            expect(Object.keys(plan)).toHaveLength(DEFAULT_COLLECTIBLES.length)
        }
        // Without the input at all too.
        const { locationPool: _pool, ...withoutPool } = input()
        expect(Object.values(planHunt(withoutPool)).map(place => place.area)).not.toContain('scene_location')
    })

    it('a pool of only story locations closes the area for that item, not for the others', () => {
        const places = locationPlaces(['vormir'])
        expect(places.length).toBeGreaterThan(0)
        for (const { code, location } of places) {
            expect(code).not.toBe('soul_stone')
            expect(location).toBe('vormir')
        }
    })

    it('the location is stable for the day and stays put as the pool grows (or moves to the new place)', () => {
        const small = ['asgard', 'sakaar', 'titan', 'hala']
        for (const seedKey of SEEDS.slice(0, 300)) {
            const before = planHunt(input({ seedKey, locationPool: small }))
            expect(planHunt(input({ seedKey, locationPool: [...small].reverse() }))).toEqual(before)
            for (const extra of ['vanaheim', 'ego', 'tva']) {
                const after = planHunt(input({ seedKey, locationPool: [...small, extra] }))
                for (const [code, place] of Object.entries(before)) {
                    if (place.area !== 'scene_location' || after[code]?.area !== 'scene_location') continue
                    expect([place.location, extra]).toContain(after[code]!.location)
                }
            }
        }
    })

    it('a fixed item there gets a location too, and is skipped when the pool has none for it', () => {
        const items = [fixed('reality_stone', 'scene_location', null)]
        const plan = planHunt(input({ items }))
        expect(plan.reality_stone!.area).toBe('scene_location')
        expect(ALL_WORLDS).toContain(plan.reality_stone!.location)
        expect(['svartalfheim', 'knowhere']).not.toContain(plan.reality_stone!.location)
        expect(planHunt(input({ items, locationPool: ['svartalfheim', 'knowhere'] }))).toEqual({})
        expect(planHunt(input({ items, locationPool: [] }))).toEqual({})
    })

    it('the story locations are real places', () => {
        const ids = new Set(locations.map(location => location.id))
        for (const item of DEFAULT_COLLECTIBLES) expect(COLLECTIBLE_STORY_LOCATIONS[item.code]?.length ?? 0, item.code).toBeGreaterThan(0)
        for (const [code, places] of Object.entries(COLLECTIBLE_STORY_LOCATIONS)) {
            for (const id of places) expect(ids.has(id), `${code}: ${id}`).toBe(true)
        }
    })
})

describe('areaOpen and rankAreas', () => {
    it('account areas need an account, scene areas need WebGL', () => {
        expect(areaOpen('community', false, true)).toBe(false)
        expect(areaOpen('community', true, true)).toBe(true)
        expect(areaOpen('scene_earth', true, false)).toBe(false)
        expect(areaOpen('scene_earth', false, true)).toBe(true)
        expect(areaOpen('home', false, false)).toBe(true)
    })

    it('ranks every given area once, heavier areas first more often', () => {
        const first = new Map<string, number>()
        for (const seedKey of SEEDS) {
            const ranked = rankAreas('space_stone', seedKey, '2026-11-27', COLLECTIBLE_AREA_IDS)
            expect([...ranked].sort()).toEqual([...COLLECTIBLE_AREA_IDS].sort())
            first.set(ranked[0]!, (first.get(ranked[0]!) ?? 0) + 1)
        }
        // Weights 4 : 1 of 21 in total: about 190 and 48 of 1000.
        expect(first.get('scene_universe')!).toBeGreaterThan(120)
        expect(first.get('scene_universe')!).toBeLessThan(230)
        expect(first.get('home')!).toBeGreaterThan(20)
        expect(first.get('home')!).toBeLessThan(75)
    })
})

describe('pickSlot', () => {
    it('a fixed slot that is mounted wins, whatever the roll', () => {
        for (const roll of [0, 0.3, 0.99]) expect(pickSlot('home', 'section_heading', ['page_end', 'section_heading'], roll)).toBe('section_heading')
    })

    it('a fixed slot that is not on screen falls back to a mounted one', () => {
        expect(pickSlot('home', 'section_heading', ['page_end'], 0.7)).toBe('page_end')
    })

    it('no fixed slot: the roll picks one of the mounted slots, in the area\'s order', () => {
        expect(pickSlot('home', null, ['section_heading', 'page_end'], 0)).toBe('page_end')
        expect(pickSlot('home', null, ['section_heading', 'page_end'], 0.49)).toBe('page_end')
        expect(pickSlot('home', null, ['section_heading', 'page_end'], 0.5)).toBe('section_heading')
        expect(pickSlot('home', null, ['section_heading', 'page_end'], 1)).toBe('section_heading')
        expect(pickSlot('home', null, ['page_end'], 0.99)).toBe('page_end')
        expect(pickSlot('scene_earth', null, ['scene'], 0.4)).toBe('scene')
    })

    it('every mounted slot gets its turn over many visits', () => {
        const picks = new Set(Array.from({ length: 50 }, (_, i) => pickSlot('title', null, ['page_end', 'facts_heading'], hashUnit(`visit-${i}`))))
        expect(picks).toEqual(new Set(['page_end', 'facts_heading']))
    })

    it('null while no slot of the area is mounted; slots of other areas do not count', () => {
        expect(pickSlot('home', null, [], 0.5)).toBeNull()
        expect(pickSlot('home', 'page_end', [], 0.5)).toBeNull()
        expect(pickSlot('quiz', null, ['list_end', 'prompt'], 0.5)).toBeNull()
        expect(pickSlot('home', null, ['page_end'], Number.NaN)).toBe('page_end')
    })
})

describe('areaEntries: what hides in an area, and the forced item', () => {
    const items = DEFAULT_COLLECTIBLES
    const byCode = (code: string) => items.find(item => item.code === code)!
    const plan: HuntPlan = {
        space_stone: { area: 'explore', slot: null },
        mind_stone: { area: 'scene_universe', slot: null },
        soul_stone: { area: 'legal', slot: 'page_end' },
    }
    const codesIn = (...args: Parameters<typeof areaEntries>) => areaEntries(...args).map(entry => entry.item.code)

    it('gives the planned items of the area with their slot rule', () => {
        expect(areaEntries('explore', items, plan, NO_ONE_FOUND, null)).toEqual([{ item: byCode('space_stone'), slot: null }])
        expect(areaEntries('legal', items, plan, NO_ONE_FOUND, null)).toEqual([{ item: byCode('soul_stone'), slot: 'page_end' }])
        expect(areaEntries('home', items, plan, NO_ONE_FOUND, null)).toEqual([])
        // Found since the plan was made: gone.
        expect(areaEntries('explore', items, plan, new Set(['space_stone']), null)).toEqual([])
    })

    it('a forced item takes its area over and leaves its planned place', () => {
        const force = parseHuntForce('mind_stone:explore')
        expect(areaEntries('explore', items, plan, NO_ONE_FOUND, force)).toEqual([{ item: byCode('mind_stone'), slot: null }])
        expect(codesIn('scene_universe', items, plan, NO_ONE_FOUND, force)).toEqual([])
        // Other areas keep their plan.
        expect(codesIn('legal', items, plan, NO_ONE_FOUND, force)).toEqual(['soul_stone'])
    })

    it('a forced item works without a plan (a test build) and with a slot', () => {
        const force = parseHuntForce('time_stone:home:section_heading')
        expect(areaEntries('home', items, {}, NO_ONE_FOUND, force)).toEqual([{ item: byCode('time_stone'), slot: 'section_heading' }])
        expect(areaEntries('explore', items, {}, NO_ONE_FOUND, force)).toEqual([])
    })

    it('a force without an area applies to whatever area is asked for', () => {
        const force = parseHuntForce('power_stone')
        for (const area of ['home', 'explore', 'scene_earth'] as const) expect(codesIn(area, items, plan, NO_ONE_FOUND, force)).toEqual(['power_stone'])
    })

    it('an item on a location screen carries its location; a forced one has none (any location)', () => {
        const located: HuntPlan = { ...plan, reality_stone: { area: 'scene_location', slot: null, location: 'sakaar' } }
        expect(areaEntries('scene_location', items, located, NO_ONE_FOUND, null)).toEqual([{ item: byCode('reality_stone'), slot: null, location: 'sakaar' }])
        expect(areaEntries('scene_location', items, located, NO_ONE_FOUND, parseHuntForce('power_stone:scene_location'))).toEqual([{ item: byCode('power_stone'), slot: null }])
    })

    it('a found item stays gone when forced, and a code that is not an enabled item forces nothing', () => {
        expect(areaEntries('explore', items, plan, new Set(['mind_stone']), parseHuntForce('mind_stone:explore'))).toEqual([])
        expect(codesIn('explore', items, plan, NO_ONE_FOUND, parseHuntForce('caps_shield:explore'))).toEqual(['space_stone'])
        const withoutMind = items.filter(item => item.code !== 'mind_stone')
        expect(codesIn('explore', withoutMind, plan, NO_ONE_FOUND, parseHuntForce('mind_stone:explore'))).toEqual(['space_stone'])
    })
})

describe('areaShown: the slot of this visit', () => {
    const space = { item: DEFAULT_COLLECTIBLES[0]!, slot: null }
    const soul = { item: DEFAULT_COLLECTIBLES[5]!, slot: 'section_heading' }

    it('nothing while no slot of the area is mounted', () => {
        expect(areaShown('home', [space], [], 0.4)).toEqual([])
        expect(areaShown('home', [space], ['list_end'], 0.4)).toEqual([])
    })

    it('stays at one slot for the whole visit and uses every slot over many visits', () => {
        const mounted = ['page_end', 'section_heading']
        const slots = new Set<string>()
        for (let i = 0; i < 60; i++) {
            const visit = hashUnit(`v${i}`)
            const [first] = areaShown('home', [space], mounted, visit)
            expect(areaShown('home', [space], mounted, visit)).toEqual([first])
            expect(first!.area).toBe('home')
            slots.add(first!.slot)
        }
        expect(slots).toEqual(new Set(mounted))
    })

    it('a fixed slot is kept while it is mounted, and falls back when it is not', () => {
        for (const visit of [0.1, 0.5, 0.9]) {
            expect(areaShown('home', [soul], ['page_end', 'section_heading'], visit)[0]!.slot).toBe('section_heading')
            expect(areaShown('home', [soul], ['page_end'], visit)[0]!.slot).toBe('page_end')
        }
    })

    it('a location screen only shows an item planned for a location that is on screen; one without a location shows anywhere', () => {
        const atSakaar = { ...space, location: 'sakaar' }
        expect(areaShown('scene_location', [atSakaar], ['scene'], 0.3)).toEqual([])
        expect(areaShown('scene_location', [atSakaar], ['scene'], 0.3, ['asgard'])).toEqual([])
        expect(areaShown('scene_location', [atSakaar], ['scene'], 0.3, ['asgard', 'sakaar'])).toEqual([{ item: space.item, area: 'scene_location', slot: 'scene', location: 'sakaar' }])
        expect(areaShown('scene_location', [space], ['scene'], 0.3, ['asgard'])).toEqual([{ item: space.item, area: 'scene_location', slot: 'scene' }])
    })

    it('a scene shows every item of its area at its one slot', () => {
        expect(areaShown('scene_earth', [space, { ...soul, slot: null }], ['scene'], 0.3).map(entry => [entry.item.code, entry.slot])).toEqual([
            ['space_stone', 'scene'],
            ['soul_stone', 'scene'],
        ])
    })
})

describe('parseHuntForce and huntLabel', () => {
    it('reads code, code:area and code:area:slot', () => {
        expect(parseHuntForce('mind_stone')).toEqual({ code: 'mind_stone', area: null, slot: null })
        expect(parseHuntForce('mind_stone:scene_universe')).toEqual({ code: 'mind_stone', area: 'scene_universe', slot: null })
        expect(parseHuntForce('space_stone:home:section_heading')).toEqual({ code: 'space_stone', area: 'home', slot: 'section_heading' })
        expect(parseHuntForce(' caps_shield : explore ')).toEqual({ code: 'caps_shield', area: 'explore', slot: null })
    })

    it('null for anything else', () => {
        for (const value of ['', ':', 'Mind Stone', 'mind-stone', 'mind_stone:', 'mind_stone:nowhere', 'mind_stone:home:attic', 'mind_stone:home:page_end:more', 'mind_stone::page_end']) {
            expect(parseHuntForce(value), value).toBeNull()
        }
    })

    it('labels what is shown as code@area:slot', () => {
        expect(huntLabel('mind_stone', 'scene_universe', 'scene')).toBe('mind_stone@scene_universe:scene')
    })
})
