import { QUALITY_PRESETS, cappedPixelRatio, sceneMotion } from '~/utils/view3d'

/**
 * What a 3D scene needs from the device settings: the stored choices, the
 * quality preset (pixel ratio and particle caps) and the effective motion,
 * where "Minder beweging" (or the OS preference) overrides camera flights and
 * freezes stars and nebulae.
 */
export function useView3d() {
    const store = useView3dStore()
    store.ensureHydrated()
    const { reduced } = useReducedMotion()

    const settings = computed(() => store.settings)
    const preset = computed(() => QUALITY_PRESETS[store.settings.quality])
    const motion = computed(() => sceneMotion(reduced.value))
    const pixelRatio = computed(() =>
        cappedPixelRatio(store.settings.quality, import.meta.client ? window.devicePixelRatio : 1),
    )

    return { store, settings, preset, motion, reduced, pixelRatio }
}
