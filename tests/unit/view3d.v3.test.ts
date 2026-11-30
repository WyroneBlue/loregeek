/**
 * 3D view settings v3 (docs/plan-3d-settings-v3.md): the graphics preset,
 * migration of v2 and legacy blobs onto it, transition profiles, scroll and
 * swipe controls and the behaviour after "Minder beweging".
 */
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useView3dStore } from '~/stores/view3d'
import { STORAGE_KEYS, type KeyValueStorage } from '~/utils/storage'
import { isSoftwareRenderer, looksWeakDevice } from '~/utils/weakDevice'
import {
    DEFAULT_VIEW3D_SETTINGS,
    flightProfile,
    fromLegacyViewOptions,
    graphicsPreset,
    GRAPHICS_PROFILES,
    nearestGraphics,
    parseView3dSettings,
    QUALITY_PRESETS,
    RAPID_FLIGHT_SECONDS,
    sceneBehaviour,
    sceneControls,
    sceneMotion,
    SCROLL_PROFILES,
    serializeView3dSettings,
    TRANSITION_PROFILES,
    VIEW3D_SETTINGS_VERSION,
} from '~/utils/view3d'

const moving = sceneMotion(false)
const still = sceneMotion(true)

describe('graphics presets', () => {
    it('bundle quality, particles, Watcher style and drift', () => {
        expect(GRAPHICS_PROFILES).toEqual({
            best: { quality: 'high', particles: 'high', watcherStyle: '3d', drift: true },
            standard: { quality: 'medium', particles: 'medium', watcherStyle: '3d', drift: false },
            fast: { quality: 'low', particles: 'low', watcherStyle: 'sprite', drift: false },
        })
        expect(DEFAULT_VIEW3D_SETTINGS.graphics).toBe('standard')
    })

    it('render with fewer stars and a lower pixel ratio from best to fast', () => {
        const best = graphicsPreset('best')
        const standard = graphicsPreset('standard')
        const fast = graphicsPreset('fast')
        expect(standard).toEqual(QUALITY_PRESETS.medium)
        expect(best.stars).toBeGreaterThan(standard.stars)
        expect(standard.stars).toBeGreaterThan(fast.stars)
        expect(fast.maxPixelRatio).toBe(1)
        expect(fast.antialias).toBe(false)
        expect(fast.pathDotsPerTitle).toBe(0)
    })
})

describe('nearestGraphics (v2 blobs)', () => {
    it('maps a blob without any of the four fields to standard', () => {
        expect(nearestGraphics({})).toBe('standard')
        expect(nearestGraphics({ shape: 'helix', quality: 'ultra' })).toBe('standard')
    })

    it('maps the v2 defaults to standard', () => {
        expect(nearestGraphics({ quality: 'medium', particleDensity: 'medium', watcherStyle: 'sprite', layoutDrift: false })).toBe('standard')
    })

    it('maps exact profiles onto themselves', () => {
        expect(nearestGraphics({ quality: 'high', particleDensity: 'high', watcherStyle: '3d', layoutDrift: true })).toBe('best')
        expect(nearestGraphics({ quality: 'low', particleDensity: 'low', watcherStyle: 'sprite', layoutDrift: false })).toBe('fast')
    })

    it('weighs quality double and counts only the fields present', () => {
        // Only quality low: 0 from fast, 2 from standard.
        expect(nearestGraphics({ quality: 'low' })).toBe('fast')
        // Only quality high: 0 from best, 2 from standard.
        expect(nearestGraphics({ quality: 'high' })).toBe('best')
        // High quality, many particles and drift: 0 from best.
        expect(nearestGraphics({ quality: 'high', particleDensity: 'high', layoutDrift: true })).toBe('best')
    })

    it('keeps a legacy light choice light (no quality field in the old app)', () => {
        // Few particles + the sprite Watcher: 0 from fast, 2 from standard.
        expect(nearestGraphics({ particleDensity: 'low', watcherStyle: 'sprite' })).toBe('fast')
    })

    it('lands mixed blobs on the closest preset', () => {
        // (-, low, 3d, on): best 2+0+0 = 2, standard 1+0+1 = 2, fast 0+1+1 = 2 -> a tie goes to standard.
        expect(nearestGraphics({ particleDensity: 'low', watcherStyle: '3d', layoutDrift: true })).toBe('standard')
        // (low, high, -, on): best 4+0+0 = 4, standard 2+1+1 = 4, fast 0+2+1 = 3 -> fast.
        expect(nearestGraphics({ quality: 'low', particleDensity: 'high', layoutDrift: true })).toBe('fast')
    })
})

describe('parseView3dSettings (v3)', () => {
    it('reads a stored v2 blob onto v3 without losing the kept fields', () => {
        const v2 = {
            v: 2, shape: 'vortex', worldsLayout: 'ring', cardSize: 'large', phaseLabels: false, posterTitles: false,
            movement: 'free', prevNext: false, cameraAutoReset: false, layoutDrift: true, invertGlobeDrag: true,
            favoriteHero: null, theme: 'void', particleDensity: 'high', quality: 'high', watcherStyle: '3d',
        }
        expect(parseView3dSettings(v2)).toEqual({
            ...DEFAULT_VIEW3D_SETTINGS,
            shape: 'vortex', movement: 'free', invertGlobeDrag: true, theme: 'void', graphics: 'best',
        })
    })

    it('phase labels are off by default and keep a stored choice', () => {
        expect(DEFAULT_VIEW3D_SETTINGS.phaseLabels).toBe(false)
        expect(parseView3dSettings({ v: 3, shape: 'helix' }).phaseLabels).toBe(false)
        expect(parseView3dSettings({ v: 2, phaseLabels: true }).phaseLabels).toBe(true)
        expect(parseView3dSettings({ v: 3, phaseLabels: 'yes' }).phaseLabels).toBe(false)
    })

    it('ignores the retired Werelden layout in a stored blob and never writes it back', () => {
        const stored = { v: 3, ...DEFAULT_VIEW3D_SETTINGS, shape: 'helix', worldsLayout: 'vortex', theme: 'asgard' }
        const parsed = parseView3dSettings(stored)
        expect(parsed).toEqual({ ...DEFAULT_VIEW3D_SETTINGS, shape: 'helix', theme: 'asgard' })
        expect(parsed).not.toHaveProperty('worldsLayout')
        expect(serializeView3dSettings(parsed)).not.toHaveProperty('worldsLayout')
        // Any value of the old field, also a broken one, reads the same.
        for (const worldsLayout of ['orbital', 'ring', 42, null, { x: 1 }]) {
            expect(parseView3dSettings({ ...stored, worldsLayout })).toEqual(parsed)
        }
    })

    it('keys on the fields present, not on v: a re-parsed store object keeps graphics', () => {
        const parsed = parseView3dSettings({ ...DEFAULT_VIEW3D_SETTINGS, graphics: 'fast', quality: 'high' })
        expect(parsed.graphics).toBe('fast')
        expect(parseView3dSettings(parsed)).toEqual(parsed)
    })

    it('start at: hero when a valid favourite hero was stored before v3, else next', () => {
        expect(parseView3dSettings({ favoriteHero: 'thor' }).startAt).toBe('hero')
        expect(parseView3dSettings({ favoriteHero: 'batman' }).startAt).toBe('next')
        expect(parseView3dSettings({}).startAt).toBe('next')
        expect(parseView3dSettings({ favoriteHero: 'thor', startAt: 'resume' }).startAt).toBe('resume')
    })

    it('writes the v3 version and drops nothing it reads back', () => {
        const stored = serializeView3dSettings(DEFAULT_VIEW3D_SETTINGS)
        expect(stored.v).toBe(VIEW3D_SETTINGS_VERSION)
        expect(VIEW3D_SETTINGS_VERSION).toBe(3)
        expect(parseView3dSettings(stored)).toEqual(DEFAULT_VIEW3D_SETTINGS)
    })
})

describe('fromLegacyViewOptions', () => {
    it('keeps movement, globe drag, theme and hero; graphics only when one of its sources is set', () => {
        expect(fromLegacyViewOptions({ scrollBehavior: 'snap', invertGlobeDrag: true, theme: 'asgard', favoriteCharacter: 'hulk' }))
            .toEqual({ movement: 'snap', invertGlobeDrag: true, theme: 'asgard', favoriteHero: 'hulk', startAt: 'hero' })
        // The old app had no quality setting; only the fields it had count, so a light choice stays light.
        expect(fromLegacyViewOptions({ watcherStyle: 'sprite', particleDensity: 'low' })).toEqual({ graphics: 'fast' })
        expect(fromLegacyViewOptions({ watcherStyle: '3d', particleDensity: 'high', layoutDrift: true })).toEqual({ graphics: 'best' })
        expect(fromLegacyViewOptions({ cardSize: 'large', showPhaseLabels: false, scrollToNextEnabled: false, cameraAutoReset: false })).toEqual({})
    })
})

describe('transition profiles', () => {
    it('smooth equals the look before v3', () => {
        expect(flightProfile('smooth', moving, 0.85)).toEqual({ duration: 0.85, ease: 'power3.inOut' })
        expect(flightProfile('smooth', moving, 1.3)).toEqual({ duration: 1.3, ease: 'power3.inOut' })
    })

    it('swift, cinematic and cut scale the base duration', () => {
        expect(flightProfile('swift', moving, 1).duration).toBeCloseTo(0.55, 9)
        expect(flightProfile('swift', moving, 1).ease).toBe('power2.out')
        expect(flightProfile('cinematic', moving, 0.85)).toEqual({ duration: 1.7, ease: 'sine.inOut' })
        expect(flightProfile('cut', moving, 0.85).duration).toBe(0)
        expect(TRANSITION_PROFILES.cut.scale).toBe(0)
    })

    it('rapid stepping caps at 0.4 s power2.out, but never lengthens a short flight', () => {
        expect(flightProfile('cinematic', moving, 0.85, true)).toEqual({ duration: RAPID_FLIGHT_SECONDS, ease: 'power2.out' })
        expect(flightProfile('smooth', moving, 0.5, true)).toEqual({ duration: 0.4, ease: 'power2.out' })
        expect(flightProfile('swift', moving, 0.5, true).duration).toBeCloseTo(0.275, 9)
        expect(flightProfile('cut', moving, 0.85, true).duration).toBe(0)
    })

    it('"Minder beweging" forces 0 for every transition', () => {
        for (const key of ['smooth', 'swift', 'cinematic', 'cut'] as const) {
            expect(flightProfile(key, still, 0.85).duration).toBe(0)
            expect(flightProfile(key, still, 0.85, true).duration).toBe(0)
        }
    })
})

describe('scene controls', () => {
    it('wheel and swipe directions become title steps', () => {
        expect(sceneControls(DEFAULT_VIEW3D_SETTINGS)).toMatchObject({ wheelStep: 1, swipeStep: 1, posterClick: 'focus', globeDragDirection: -1 })
        expect(sceneControls({ ...DEFAULT_VIEW3D_SETTINGS, scrollForward: 'up', swipeForward: 'right', invertGlobeDrag: true }))
            .toMatchObject({ wheelStep: -1, swipeStep: -1, globeDragDirection: 1 })
    })

    it('scroll speed sets the step, cooldown and zoom factor', () => {
        expect(SCROLL_PROFILES).toEqual({
            calm: { step: 100, cooldownMs: 250, zoomFactor: 0.6 },
            normal: { step: 40, cooldownMs: 0, zoomFactor: 1 },
            fast: { step: 20, cooldownMs: 0, zoomFactor: 1.7 },
        })
        expect(sceneControls({ ...DEFAULT_VIEW3D_SETTINGS, scrollSpeed: 'calm' }).scroll).toBe(SCROLL_PROFILES.calm)
    })

    it('drift follows the preset and stops under "Minder beweging"', () => {
        expect(sceneBehaviour({ graphics: 'best', invertGlobeDrag: false }, false)).toEqual({ drift: true, globeDragDirection: -1 })
        expect(sceneBehaviour({ graphics: 'best', invertGlobeDrag: false }, true).drift).toBe(false)
        expect(sceneBehaviour({ graphics: 'fast', invertGlobeDrag: true }, false)).toEqual({ drift: false, globeDragDirection: 1 })
    })
})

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

describe('store: reset and first-visit auto-pick', () => {
    let storage: MemoryStorage

    beforeEach(() => {
        storage = new MemoryStorage()
        setActivePinia(createPinia())
    })

    it('reset restores every default and returns the settings before, for undo', () => {
        const store = useView3dStore()
        store.hydrate(storage)
        store.update({ graphics: 'best', transition: 'cut', posterClick: 'open', theme: 'void' })
        const before = store.reset()
        expect(store.settings).toEqual(DEFAULT_VIEW3D_SETTINGS)
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.settings3d)!)).toEqual({ v: 3, ...DEFAULT_VIEW3D_SETTINGS })
        store.update(before)
        expect(store.settings).toMatchObject({ graphics: 'best', transition: 'cut', posterClick: 'open', theme: 'void' })
    })

    it('a weak device starts on fast on the first visit only, and stores it', () => {
        const store = useView3dStore()
        store.hydrate(storage)
        store.autoPickGraphics(() => true)
        expect(store.settings.graphics).toBe('fast')
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.settings3d)!).graphics).toBe('fast')
    })

    it('never overrides stored settings and probes at most once', () => {
        storage.setItem(STORAGE_KEYS.settings3d, JSON.stringify({ v: 3, graphics: 'best' }))
        const store = useView3dStore()
        store.hydrate(storage)
        let probes = 0
        store.autoPickGraphics(() => ++probes > 0)
        expect(probes).toBe(0)
        expect(store.settings.graphics).toBe('best')

        setActivePinia(createPinia())
        const fresh = useView3dStore()
        fresh.hydrate(new MemoryStorage())
        fresh.autoPickGraphics(() => ++probes > 0 && false)
        fresh.autoPickGraphics(() => ++probes > 0)
        expect(probes).toBe(1)
        expect(fresh.settings.graphics).toBe('standard')
    })

    it('recognises software renderers and the data saver', () => {
        expect(isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')).toBe(true)
        expect(isSoftwareRenderer('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true)
        expect(isSoftwareRenderer('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe(false)
        expect(isSoftwareRenderer(null)).toBe(false)
        expect(looksWeakDevice({ renderer: 'Apple M2', saveData: true })).toBe(true)
        expect(looksWeakDevice({ renderer: 'Apple M2', saveData: false })).toBe(false)
    })
})
