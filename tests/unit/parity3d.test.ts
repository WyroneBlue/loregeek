/**
 * 3D and Watcher parity with the pre-rebuild app (docs/3d-parity.md):
 * settings persistence and migration, the nine layouts per view, scene theme
 * colours, the Watcher spawn rules and the "Minder beweging" overrides.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import type { PhaseLabel } from '#shared/schemas'
import { locations, mcuTitles } from '~/data/catalog'
import { useView3dStore } from '~/stores/view3d'
import { worldsLayoutPositions } from '~/composables/usePlanetLayout'
import { FAVORITE_HEROES, startIndex } from '~/utils/favoriteHeroes'
import { LEGACY_SETTINGS_KEY, migrateLegacySettings, STORAGE_KEYS, type KeyValueStorage } from '~/utils/storage'
import { PHASE_CLUSTERS, phaseStarts, timelinePositions, type Vec3 } from '~/utils/timelineLayout'
import {
    DEFAULT_SCENE_BG,
    DEFAULT_VIEW3D_SETTINGS,
    driftOffset,
    flightDuration,
    graphicsPreset,
    nebulaTint,
    parseView3dSettings,
    QUALITY_PRESETS,
    SCENE_THEMES,
    sceneBehaviour,
    sceneColors,
    sceneMotion,
    scenePreset,
    VIEW3D_SETTINGS_VERSION,
    VIEW3D_SHAPES,
    WORLDS_LAYOUTS,
} from '~/utils/view3d'
import {
    rollWatcher,
    seededRandom,
    turnSpot,
    WATCHER_CHANCE_AGAIN,
    WATCHER_CHANCE_FIRST,
    WATCHER_PITY_MISSES,
    WATCHER_SPOTS,
    type WatcherRollInput,
} from '~/utils/watcherSpawn'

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

const isFiniteVec = (p: Vec3) => p.every(Number.isFinite)
const key = (p: Vec3) => p.map(v => v.toFixed(3)).join(',')

describe('3D settings: defaults, persistence and migration', () => {
    let storage: MemoryStorage

    beforeEach(() => {
        storage = new MemoryStorage()
        setActivePinia(createPinia())
    })

    it('defaults keep the rebuilt look (spiral, orbital, MCU colours, standard graphics, smooth flights)', () => {
        expect(DEFAULT_VIEW3D_SETTINGS).toEqual({
            shape: 'spiral',
            worldsLayout: 'orbital',
            theme: 'default',
            graphics: 'standard',
            movement: 'snap',
            scrollForward: 'down',
            scrollSpeed: 'normal',
            swipeForward: 'left',
            posterClick: 'focus',
            startAt: 'next',
            favoriteHero: null,
            invertGlobeDrag: false,
            transition: 'smooth',
        })
        expect(sceneColors(DEFAULT_VIEW3D_SETTINGS.theme).background).toBe(DEFAULT_SCENE_BG)
        // Standard renders exactly what the medium quality preset did before v3.
        expect(graphicsPreset(DEFAULT_VIEW3D_SETTINGS.graphics)).toEqual(QUALITY_PRESETS.medium)
    })

    it('reads every option and falls back field by field on broken values', () => {
        const full = {
            v: 3, shape: 'vortex', worldsLayout: 'ring', theme: 'void', graphics: 'fast', movement: 'free',
            scrollForward: 'up', scrollSpeed: 'calm', swipeForward: 'right', posterClick: 'open', startAt: 'resume',
            favoriteHero: 'loki', invertGlobeDrag: true, transition: 'cinematic',
        }
        const { v: _v, ...expected } = full
        expect(parseView3dSettings(full)).toEqual(expected)
        expect(parseView3dSettings({ shape: 'cube', theme: 'pink', favoriteHero: 'batman', graphics: 'ultra', transition: 'warp', startAt: 'end' }))
            .toEqual(DEFAULT_VIEW3D_SETTINGS)
        // A phase 10 blob (no version) still reads; low quality is nearest to Snel.
        expect(parseView3dSettings({ shape: 'helix', quality: 'low' })).toEqual({ ...DEFAULT_VIEW3D_SETTINGS, shape: 'helix', graphics: 'fast' })
    })

    it('persists per device under loregeek:3d-settings with a version', () => {
        const store = useView3dStore()
        store.hydrate(storage)
        store.update({ shape: 'phase', theme: 'asgard', graphics: 'best', transition: 'swift' })
        const stored = JSON.parse(storage.getItem(STORAGE_KEYS.settings3d)!)
        expect(stored.v).toBe(VIEW3D_SETTINGS_VERSION)
        expect(stored).toMatchObject({ shape: 'phase', theme: 'asgard', graphics: 'best', transition: 'swift' })

        setActivePinia(createPinia())
        const again = useView3dStore()
        again.hydrate(storage)
        expect(again.settings).toMatchObject({ shape: 'phase', theme: 'asgard', graphics: 'best', transition: 'swift' })
    })

    it('migrates every 3D option of lorely:settings once', () => {
        storage.setItem(LEGACY_SETTINGS_KEY, JSON.stringify({
            scrollBehavior: 'free', scrollToNextEnabled: false, theme: 'quantum-realm', favoriteCharacter: 'black-widow',
            reducedMotion: false, showPhaseLabels: true, cardSize: 'small', autoplayTrailers: 'wifi', particleDensity: 'low',
            showEasterEggs: true, watcherStyle: '3d', invertGlobeDrag: true, language: 'nl', layoutDrift: true, cameraAutoReset: false,
        }))
        expect(migrateLegacySettings(storage)).toEqual({ locale: 'nl', hiddenExtras: true })
        expect(storage.getItem(LEGACY_SETTINGS_KEY)).toBeNull()
        const store = useView3dStore()
        store.hydrate(storage)
        // Card size, phase labels, prev/next and camera follow are fixed since v3;
        // low particles + 3D Watcher + drift is nearest to Standaard.
        expect(store.settings).toEqual({
            ...DEFAULT_VIEW3D_SETTINGS,
            movement: 'free', theme: 'quantum-realm', favoriteHero: 'black-widow', startAt: 'hero',
            graphics: 'standard', invertGlobeDrag: true,
        })
        // Once: a second run changes nothing, and existing 3D settings are never overwritten.
        storage.setItem(LEGACY_SETTINGS_KEY, JSON.stringify({ theme: 'void' }))
        migrateLegacySettings(storage)
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.settings3d)!).theme).toBe('quantum-realm')
    })
})

describe('3D timeline: the nine layouts', () => {
    const titles = mcuTitles.filter(title => title.phase !== undefined)
    const phases = titles.map(title => (title.phase ?? null) as PhaseLabel | null)
    const count = titles.length

    it('offers the nine layouts of the old app', () => {
        expect([...VIEW3D_SHAPES]).toEqual(['phase', 'galaxy', 'spiral', 'helix', 'grid', 'sphere', 'ring', 'zigzag', 'vortex'])
    })

    for (const shape of VIEW3D_SHAPES) {
        it(`${shape}: one finite, distinct position per title`, () => {
            const positions = timelinePositions(shape, count, phases)
            expect(positions).toHaveLength(count)
            expect(positions.every(isFiniteVec)).toBe(true)
            expect(new Set(positions.map(key)).size).toBe(count)
            expect(timelinePositions(shape, 0, [])).toEqual([])
            expect(timelinePositions(shape, 1, [phases[0] ?? null])).toHaveLength(1)
        })
    }

    it('phase: every title sits on the arc of its own phase cluster', () => {
        const positions = timelinePositions('phase', count, phases)
        positions.forEach((p, i) => {
            const cluster = PHASE_CLUSTERS[phases[i] ?? 'none']
            const dx = p[0] - cluster.center[0]
            expect(Math.abs(dx)).toBeLessThanOrEqual(cluster.arcRadius + 1e-9)
        })
    })

    it('geometric layouts keep their shape (sphere radius, ring radius, zigzag order)', () => {
        for (const p of timelinePositions('sphere', 40)) expect(Math.hypot(...p)).toBeCloseTo(22, 5)
        for (const p of timelinePositions('ring', 40)) expect(Math.hypot(p[0], p[2])).toBeGreaterThan(22)
        const zig = timelinePositions('zigzag', 10)
        for (let i = 1; i < zig.length; i++) expect(zig[i]![0]).toBeGreaterThan(zig[i - 1]![0])
        const vortex = timelinePositions('vortex', 30)
        expect(Math.hypot(vortex[0]![0], vortex[0]![2])).toBeGreaterThan(Math.hypot(vortex.at(-1)![0], vortex.at(-1)![2]))
    })

    it('phase labels sit at the first title of each phase run', () => {
        expect(phaseStarts(['Phase 1', 'Phase 1', 'Phase 2', null, null, 'Phase 1'])).toEqual([0, 2, 3, 5])
        expect(phaseStarts([])).toEqual([])
    })
})

describe('Werelden: the nine layouts', () => {
    const worlds = locations.filter(location => location.type !== 'region')

    it('offers orbital plus the eight other old planet layouts', () => {
        expect([...WORLDS_LAYOUTS]).toEqual(['orbital', 'galaxy', 'spiral', 'helix', 'grid', 'sphere', 'ring', 'zigzag', 'vortex'])
    })

    for (const layout of WORLDS_LAYOUTS) {
        it(`${layout}: one finite, distinct position per world`, () => {
            const positions = worldsLayoutPositions(layout, worlds)
            expect(positions).toHaveLength(worlds.length)
            expect(positions.every(isFiniteVec)).toBe(true)
            expect(new Set(positions.map(key)).size).toBe(worlds.length)
        })
    }

    it('galaxy puts the busiest world in the core', () => {
        const positions = worldsLayoutPositions('galaxy', worlds)
        const busiest = worlds.reduce((best, w, i) => (w.title_slugs.length > worlds[best]!.title_slugs.length ? i : best), 0)
        const radii = positions.map(p => Math.hypot(p[0], p[2]))
        expect(radii[busiest]).toBe(Math.min(...radii))
    })
})

describe('scene themes', () => {
    it('maps the six old themes onto scene colours only', () => {
        expect([...SCENE_THEMES]).toEqual(['default', 'sacred-timeline', 'quantum-realm', 'dark-dimension', 'asgard', 'void'])
        expect(sceneColors('default')).toMatchObject({ background: DEFAULT_SCENE_BG, nebulae: null, stars: null })
        expect(sceneColors('sacred-timeline').background).toBe('#0a0804')
        expect(sceneColors('quantum-realm')).toMatchObject({ background: '#020208', stars: '#22D3EE' })
        expect(sceneColors('dark-dimension')).toMatchObject({ background: '#080205', stars: '#EF4444' })
        expect(sceneColors('asgard')).toMatchObject({ background: '#050508', stars: '#FDE047' })
        expect(sceneColors('void')).toMatchObject({ background: '#020504', stars: '#4ADE80' })
    })

    it('nebulae keep their own colour by default and cycle the theme palette otherwise', () => {
        expect(nebulaTint(sceneColors('default'), 3, '#123456')).toBe('#123456')
        const quantum = sceneColors('quantum-realm')
        expect(nebulaTint(quantum, 0, '#123456')).toBe(quantum.nebulae![0])
        expect(nebulaTint(quantum, quantum.nebulae!.length, '#123456')).toBe(quantum.nebulae![0])
    })

    it('never touches the UI tokens: no app code writes CSS variables from a scene theme', () => {
        const root = resolve(import.meta.dirname, '../../app')
        const offenders: string[] = []
        const walk = (dir: string) => {
            for (const name of readdirSync(dir)) {
                const path = join(dir, name)
                if (statSync(path).isDirectory()) walk(path)
                else if (/\.(vue|ts)$/.test(name)) {
                    const code = readFileSync(path, 'utf8')
                    if (/sceneColors|SCENE_THEME_COLORS/.test(code) && /setProperty\(\s*['"`]--/.test(code)) offenders.push(path)
                }
            }
        }
        walk(root)
        expect(offenders).toEqual([])
        const tokens = readFileSync(resolve(root, 'assets/css/tokens.css'), 'utf8')
        expect(tokens).toContain(DEFAULT_SCENE_BG)
    })
})

describe('"Minder beweging" and the camera options', () => {
    const settings = { graphics: 'best' as const, invertGlobeDrag: false }

    it('switches drift off and turns flights into jumps', () => {
        expect(sceneBehaviour(settings, false).drift).toBe(true)
        expect(sceneBehaviour(settings, true).drift).toBe(false)
        expect(flightDuration(sceneMotion(true), 1.2)).toBe(0)
        expect(sceneMotion(true).animateBackground).toBe(false)
    })

    it('drift comes from the graphics preset; globe direction stays as chosen', () => {
        expect(sceneBehaviour({ ...settings, graphics: 'standard' }, false).drift).toBe(false)
        expect(sceneBehaviour(settings, false).globeDragDirection).toBe(-1)
        expect(sceneBehaviour({ ...settings, invertGlobeDrag: true }, false).globeDragDirection).toBe(1)
    })

    it('drift stays within the old amplitude', () => {
        for (let t = 0; t < 60; t += 7) {
            for (const v of driftOffset(5, t)) expect(Math.abs(v)).toBeLessThanOrEqual(1.2)
        }
    })

    it('particle density scales stars and sparkles of the quality preset', () => {
        expect(scenePreset('high', 'low').stars).toBeLessThan(QUALITY_PRESETS.high.stars)
        expect(scenePreset('low', 'high').stars).toBeGreaterThan(QUALITY_PRESETS.low.stars)
        expect(scenePreset('low', 'high').antialias).toBe(false)
    })
})

describe('start at favourite hero', () => {
    const slugs = ['iron-man', 'the-incredible-hulk', 'iron-man-2', 'thor']

    it('opens at the hero\'s first title, else at "Hier ben je", else at the start', () => {
        const hero = (favoriteHero: string | null, hereSlug: string | null) => startIndex(slugs, { startAt: 'hero', favoriteHero, hereSlug, lastSlug: null })
        expect(hero('black-widow', 'thor')).toBe(2)
        expect(hero('shang-chi', 'thor')).toBe(3)
        expect(hero(null, 'the-incredible-hulk')).toBe(1)
        expect(hero(null, null)).toBe(0)
    })

    it('every hero starts at a title in the catalogue', () => {
        const all = new Set(mcuTitles.map(title => title.slug))
        expect(FAVORITE_HEROES).toHaveLength(17)
        for (const hero of FAVORITE_HEROES) expect(all.has(hero.startSlug), hero.slug).toBe(true)
    })
})

describe('The Watcher spawn rules', () => {
    const base = (over: Partial<WatcherRollInput> = {}): WatcherRollInput => ({
        scene: 'universe', enabled: true, discovered: false, misses: 0, forced: false, random: seededRandom(7), ...over,
    })

    it('never appears with the hidden extras off, and leaves the miss counter alone', () => {
        expect(rollWatcher(base({ enabled: false, forced: true }))).toEqual({ position: null, misses: null })
    })

    it('a miss counts up; the sixth scene after five misses always has him', () => {
        expect(rollWatcher(base({ random: () => 0.99, misses: 2 }))).toEqual({ position: null, misses: 3 })
        const pity = rollWatcher(base({ random: () => 0.99, misses: WATCHER_PITY_MISSES }))
        expect(pity.position).not.toBeNull()
        expect(pity.misses).toBe(0)
    })

    it('15% before discovery, 20% after (seeded)', () => {
        const rate = (discovered: boolean) => {
            const random = seededRandom(42)
            let hits = 0
            const n = 20000
            // Fresh counter every time, so the pity rule never kicks in.
            for (let i = 0; i < n; i++) if (rollWatcher(base({ discovered, random })).position) hits++
            return hits / n
        }
        expect(rate(false)).toBeCloseTo(WATCHER_CHANCE_FIRST, 1)
        expect(rate(true)).toBeCloseTo(WATCHER_CHANCE_AGAIN, 1)
        expect(rate(true)).toBeGreaterThan(rate(false))
    })

    it('after discovery the miss counter is not touched', () => {
        expect(rollWatcher(base({ discovered: true, random: () => 0.99 })).misses).toBeNull()
    })

    it('stands on one of the six spots of the scene; forced and fixed spot for tests', () => {
        for (const scene of ['universe', 'planet'] as const) {
            const random = seededRandom(3)
            for (let i = 0; i < 50; i++) {
                const roll = rollWatcher(base({ scene, forced: true, random }))
                expect(WATCHER_SPOTS[scene].map(key)).toContain(key(roll.position!))
            }
        }
        // A forced spawn has no depth: the bust stands at its designed place.
        expect(rollWatcher(base({ forced: true, spot: 4 })).position).toEqual(WATCHER_SPOTS.universe[4])
        expect(rollWatcher(base({ scene: 'planet', forced: true, spot: 99, random: () => 0 })).position).toEqual(WATCHER_SPOTS.planet[0])
    })

    it('an unforced spawn turns the spot to a random direction: same height and distance, another place every visit', () => {
        for (const scene of ['universe', 'planet'] as const) {
            const random = seededRandom(11)
            const directions = new Set<number>()
            for (let i = 0; i < 400; i++) {
                const roll = rollWatcher(base({ scene, discovered: true, random }))
                if (!roll.position) continue
                const [x, y, z, depth] = roll.position
                // The 3D bust gets its own depth, anywhere from near to far.
                expect(depth).toBeGreaterThanOrEqual(0)
                expect(depth).toBeLessThan(1)
                const match = WATCHER_SPOTS[scene].some(spot => Math.abs(spot[1] - y) < 1e-9 && Math.abs(Math.hypot(spot[0], spot[2]) - Math.hypot(x, z)) < 1e-9)
                expect(match, `(${x}, ${y}, ${z}) keeps the height and distance of a spot`).toBe(true)
                directions.add(Math.round(Math.atan2(x, z) * 180 / Math.PI / 30))
            }
            // All around the scene, not only the six directions of the spots.
            expect(directions.size).toBeGreaterThan(8)
        }
        expect(turnSpot([3, 7, 0], 0)).toEqual([3, 7, 0])
        const quarter = turnSpot([3, 7, 0], 0.25)
        expect(quarter[0]).toBeCloseTo(0, 9)
        expect(quarter[1]).toBe(7)
        expect(quarter[2]).toBeCloseTo(-3, 9)
    })

    it('seeded random is deterministic and in [0, 1)', () => {
        const a = seededRandom(9)
        const b = seededRandom(9)
        for (let i = 0; i < 100; i++) {
            const v = a()
            expect(v).toBe(b())
            expect(v).toBeGreaterThanOrEqual(0)
            expect(v).toBeLessThan(1)
        }
    })
})
