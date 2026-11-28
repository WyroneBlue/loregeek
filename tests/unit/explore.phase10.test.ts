import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { locationTexts } from '#shared/catalog'
import { locations, mcuTitles } from '~/data/catalog'
import { useView3dStore } from '~/stores/view3d'
import { countByLocationType, orderLocationsByChronology, WORLD_TYPES } from '~/composables/usePlanetMode'
import { orbitalLayout, ORBITAL_RINGS } from '~/composables/usePlanetLayout'
import { detectWebglSupport } from '~/composables/useWebglSupport'
import {
    boundsOf,
    helixPositions,
    HELIX_HEIGHT,
    HELIX_RADIUS,
    overviewDistance,
    SPIRAL_SPACING,
    spiralPositions,
    stepIndex,
    timelinePositions,
} from '~/utils/timelineLayout'
import { STORAGE_KEYS, migrateLegacySettings, LEGACY_SETTINGS_KEY, type KeyValueStorage } from '~/utils/storage'
import {
    cappedPixelRatio,
    DEFAULT_VIEW3D_SETTINGS,
    flightDuration,
    fromLegacyViewOptions,
    parseTimelineView,
    parseView3dSettings,
    QUALITY_PRESETS,
    sceneMotion,
} from '~/utils/view3d'

class MemoryStorage implements KeyValueStorage {
    data = new Map<string, string>()
    getItem(key: string) {
        return this.data.get(key) ?? null
    }

    setItem(key: string, value: string) {
        this.data.set(key, value)
    }

    removeItem(key: string) {
        this.data.delete(key)
    }
}

describe('location texts (spoiler-safe)', () => {
    const guest = { watched: new Set<string>(), spoilerFilterOn: true }
    const gated = locations.filter(location => location.spoiler_after_slug !== null)

    it('always shows the safe base text', () => {
        for (const location of locations) {
            expect(locationTexts(location, guest).safe).toBe(location.description_safe)
        }
    })

    it('hides the extended text from a guest until spoiler_after_slug is watched', () => {
        expect(gated.length).toBeGreaterThan(0)
        for (const location of gated) {
            expect(locationTexts(location, guest).extended).toBeNull()
            const watched = new Set([location.spoiler_after_slug as string])
            expect(locationTexts(location, { watched, spoilerFilterOn: true }).extended).toBe(location.description)
        }
    })

    it('shows the extended text when the spoiler filter is off', () => {
        for (const location of gated) {
            expect(locationTexts(location, { watched: new Set(), spoilerFilterOn: false }).extended).toBe(location.description)
        }
    })

    it('Asgard stays hidden for someone who only watched the first Thor films', () => {
        // The gating title is editorial content (docs/content-drafts.md); the rule holds whichever title it is.
        const asgard = locations.find(location => location.id === 'asgard')
        expect(asgard?.spoiler_after_slug).toBeTruthy()
        expect(locationTexts(asgard!, guest).extended).toBeNull()
        expect(locationTexts(asgard!, { watched: new Set(['thor', 'thor-the-dark-world']), spoilerFilterOn: true }).extended).toBeNull()
    })
})

describe('3D settings', () => {
    let storage: MemoryStorage

    beforeEach(() => {
        storage = new MemoryStorage()
        setActivePinia(createPinia())
    })

    it('falls back to the defaults field by field', () => {
        expect(parseView3dSettings(null)).toEqual(DEFAULT_VIEW3D_SETTINGS)
        expect(parseView3dSettings({ shape: 'helix', graphics: 'ultra', movement: 'yes' })).toEqual({ ...DEFAULT_VIEW3D_SETTINGS, shape: 'helix' })
        expect(parseTimelineView('3d')).toBe('3d')
        expect(parseTimelineView('grid')).toBe('list')
    })

    it('persists per device under loregeek:3d-settings and loregeek:timeline-view', () => {
        const store = useView3dStore()
        store.hydrate(storage)
        store.update({ shape: 'helix', graphics: 'fast', posterClick: 'open' })
        store.setTimelineView('3d')
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.settings3d)!)).toEqual({ v: 3, ...DEFAULT_VIEW3D_SETTINGS, shape: 'helix', graphics: 'fast', posterClick: 'open' })
        expect(storage.getItem(STORAGE_KEYS.timelineView)).toBe('"3d"')

        setActivePinia(createPinia())
        const again = useView3dStore()
        again.hydrate(storage)
        expect(again.settings.shape).toBe('helix')
        expect(again.settings.graphics).toBe('fast')
        expect(again.settings.posterClick).toBe('open')
        expect(again.timelineView).toBe('3d')
    })

    it('carries the legacy view options over once (graphics from the fields present only)', () => {
        // Particle density and drift pick the nearest graphics preset (low particles weigh most: Licht);
        // prev/next is fixed since v3 (docs/3d-parity.md).
        expect(fromLegacyViewOptions({ scrollBehavior: 'free', scrollToNextEnabled: false, particleDensity: 'low', layoutDrift: true })).toEqual({ movement: 'free', graphics: 'fast' })
        storage.setItem(LEGACY_SETTINGS_KEY, JSON.stringify({ scrollBehavior: 'free' }))
        migrateLegacySettings(storage)
        const store = useView3dStore()
        store.hydrate(storage)
        expect(store.settings.movement).toBe('free')
        expect(store.settings.shape).toBe('spiral')
    })

    it('"Minder beweging" turns camera flights into jumps and freezes the background', () => {
        expect(sceneMotion(true)).toEqual({ animateCamera: false, animateBackground: false })
        expect(sceneMotion(false)).toEqual({ animateCamera: true, animateBackground: true })
        expect(flightDuration(sceneMotion(true), 1.2)).toBe(0)
        expect(flightDuration(sceneMotion(false), 1.2)).toBe(1.2)
    })

    it('quality presets cap the pixel ratio and the particle counts', () => {
        expect(cappedPixelRatio('low', 3)).toBe(1)
        expect(cappedPixelRatio('medium', 3)).toBe(1.5)
        expect(cappedPixelRatio('high', 3)).toBe(2)
        expect(cappedPixelRatio('high', 1)).toBe(1)
        expect(cappedPixelRatio('medium', Number.NaN)).toBe(1)
        expect(QUALITY_PRESETS.low.stars).toBeLessThan(QUALITY_PRESETS.medium.stars)
        expect(QUALITY_PRESETS.medium.stars).toBeLessThan(QUALITY_PRESETS.high.stars)
        expect(QUALITY_PRESETS.low.pathDotsPerTitle).toBe(0)
        expect(QUALITY_PRESETS.low.antialias).toBe(false)
    })
})

describe('WebGL support detection', () => {
    const doc = (getContext: (id: string) => unknown) => ({ createElement: () => ({ getContext }) })

    it('is true when any WebGL context can be created', () => {
        let lost = false
        const context = { getExtension: () => ({ loseContext: () => { lost = true } }) }
        expect(detectWebglSupport(doc(id => (id === 'webgl' ? context : null)))).toBe(true)
        expect(lost).toBe(true)
    })

    it('falls back to false without a context, on errors and without a document', () => {
        expect(detectWebglSupport(doc(() => null))).toBe(false)
        expect(detectWebglSupport(doc(() => {
            throw new Error('blocked')
        }))).toBe(false)
        expect(detectWebglSupport(null)).toBe(false)
    })
})

describe('3D timeline layout', () => {
    it('keeps neighbours evenly spaced along the spiral', () => {
        const positions = spiralPositions(68)
        expect(positions).toHaveLength(68)
        for (let i = 1; i < positions.length; i++) {
            const [a, b] = [positions[i - 1]!, positions[i]!]
            const gap = Math.hypot(b[0] - a[0], b[2] - a[2])
            expect(gap).toBeGreaterThan(SPIRAL_SPACING * 0.85)
            // The radius grows within a step, so the chord runs slightly longer than the arc step.
            expect(gap).toBeLessThan(SPIRAL_SPACING * 1.15)
        }
    })

    it('keeps the helix inside its radius and height', () => {
        const positions = helixPositions(40)
        for (const [x, y, z] of positions) {
            expect(Math.hypot(x, z)).toBeCloseTo(HELIX_RADIUS, 6)
            expect(Math.abs(y)).toBeLessThanOrEqual(HELIX_HEIGHT / 2 + 1e-9)
        }
        expect(positions[0]![1]).toBeCloseTo(-HELIX_HEIGHT / 2)
        expect(positions.at(-1)![1]).toBeCloseTo(HELIX_HEIGHT / 2)
        expect(helixPositions(1)).toEqual([[HELIX_RADIUS, -HELIX_HEIGHT / 2, 0]])
    })

    it('picks the shape and frames it', () => {
        expect(timelinePositions('helix', 5)).toEqual(helixPositions(5))
        expect(timelinePositions('spiral', 5)).toEqual(spiralPositions(5))
        expect(boundsOf([])).toEqual({ center: [0, 0, 0], radius: 0 })
        expect(boundsOf([[-2, 0, 0], [2, 0, 0]])).toEqual({ center: [0, 0, 0], radius: 2 })
        expect(overviewDistance(0, 55)).toBe(12)
        expect(overviewDistance(1000, 55)).toBe(60)
    })

    it('clamps prev/next to the list', () => {
        expect(stepIndex(0, -1, 10)).toBe(0)
        expect(stepIndex(9, 1, 10)).toBe(9)
        expect(stepIndex(4, 1, 10)).toBe(5)
        expect(stepIndex(3, 1, 0)).toBe(0)
    })
})

describe('Werelden and Aarde data', () => {
    const worlds = locations.filter(location => location.parent_code === null)
    const earth = locations.filter(location => location.parent_code === 'earth' && location.lat != null && location.lng != null)

    it('matches the frames: 28 worlds (10 / 8 / 6 / 4) and 21 places on Earth', () => {
        expect(worlds).toHaveLength(28)
        expect(earth).toHaveLength(21)
        const counts = countByLocationType(worlds)
        expect(WORLD_TYPES.map(type => counts[type])).toEqual([10, 8, 6, 4])
    })

    it('orders locations by their earliest title in story order', () => {
        const ordered = orderLocationsByChronology(worlds, mcuTitles)
        expect(ordered).toHaveLength(worlds.length)
        expect(ordered[0]?.id).toBe('earth')
    })

    it('puts the busiest world in the middle of the orbital rings', () => {
        const positions = orbitalLayout(worlds)
        const busiest = worlds.reduce((best, world, index) => (world.title_slugs.length > worlds[best]!.title_slugs.length ? index : best), 0)
        expect(positions[busiest]).toEqual([0, 0, 0])
        const keys = new Set(positions.map(p => p.map(v => v.toFixed(3)).join(',')))
        expect(keys.size).toBe(worlds.length)
        const maxRadius = Math.max(...positions.map(([x, , z]) => Math.hypot(x, z)))
        expect(maxRadius).toBeCloseTo(ORBITAL_RINGS.at(-1)!.radius, 5)
    })
})
