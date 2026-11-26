import { cappedPixelRatio, sceneBehaviour, sceneColors, sceneMotion, scenePreset } from '~/utils/view3d'

/**
 * What a 3D scene needs from the device settings: the stored choices, the
 * quality preset with the particle density applied, the scene colours of the
 * chosen theme and the effective motion, where "Minder beweging" (or the OS
 * preference) overrides camera flights, drift and moving particles.
 */
export function useView3d() {
    const store = useView3dStore()
    store.ensureHydrated()
    const { reduced } = useReducedMotion()

    const settings = computed(() => store.settings)
    const preset = computed(() => scenePreset(store.settings.quality, store.settings.particleDensity))
    const motion = computed(() => sceneMotion(reduced.value))
    const behaviour = computed(() => sceneBehaviour(store.settings, reduced.value))
    const colors = computed(() => sceneColors(store.settings.theme))
    const pixelRatio = computed(() =>
        cappedPixelRatio(store.settings.quality, import.meta.client ? window.devicePixelRatio : 1),
    )
    /** Remounts the canvas when something that is fixed at creation changes. */
    const canvasKey = computed(() => `${store.settings.quality}:${store.settings.particleDensity}:${store.settings.theme}`)

    return { store, settings, preset, motion, behaviour, colors, reduced, pixelRatio, canvasKey }
}
