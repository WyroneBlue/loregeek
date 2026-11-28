import {
    cappedPixelRatio, graphicsPreset, GRAPHICS_PROFILES, sceneBehaviour, sceneColors, sceneControls, sceneMotion,
} from '~/utils/view3d'
import { looksWeakDevice, readDeviceSignals } from '~/utils/weakDevice'

/**
 * What a 3D scene needs from the device settings: the stored choices, the
 * graphics profile and its render preset, the scene colours of the chosen
 * theme, the controls as numbers and the effective motion, where "Minder
 * beweging" (or the OS preference) overrides camera flights, drift and
 * moving particles.
 *
 * On the first visit (nothing stored yet) a weak device starts on "Licht".
 * Automated test builds skip that (their headless browser renders in
 * software) unless the URL asks for it with `?autoGraphics=1`.
 */
export function useView3d() {
    const store = useView3dStore()
    store.ensureHydrated()
    if (import.meta.client) {
        const testBuild = useRuntimeConfig().public.nativeStub === true
        if (!testBuild || new URLSearchParams(window.location.search).get('autoGraphics') === '1') {
            store.autoPickGraphics(() => looksWeakDevice(readDeviceSignals()))
        }
    }
    const { reduced } = useReducedMotion()

    const settings = computed(() => store.settings)
    const profile = computed(() => GRAPHICS_PROFILES[store.settings.graphics])
    const preset = computed(() => graphicsPreset(store.settings.graphics))
    const motion = computed(() => sceneMotion(reduced.value))
    const behaviour = computed(() => sceneBehaviour(store.settings, reduced.value))
    const controls = computed(() => sceneControls(store.settings))
    const transition = computed(() => store.settings.transition)
    const colors = computed(() => sceneColors(store.settings.theme))
    const pixelRatio = computed(() =>
        cappedPixelRatio(profile.value.quality, import.meta.client ? window.devicePixelRatio : 1),
    )
    /** Remounts the canvas when something that is fixed at creation changes (antialias, particle counts, colours). */
    const canvasKey = computed(() => `${store.settings.graphics}:${store.settings.theme}`)

    return { store, settings, profile, preset, motion, behaviour, controls, transition, colors, reduced, pixelRatio, canvasKey }
}
