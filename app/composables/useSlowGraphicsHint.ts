import { FPS_HINT_DURATION_MS, FPS_MONITOR_DEFAULTS, fpsHintAllowed } from '~/utils/fpsMonitor'
import { getStorage, readJson, STORAGE_KEYS, writeJson } from '~/utils/storage'

/**
 * "Loopt het stroef? Zet graphics op Licht." (3D settings v3): when a 3D
 * scene runs below 30 fps (FpsGuard, utils/fpsMonitor.ts) a toast offers the
 * "Licht" preset. Shown once, then snoozed for 30 days
 * (`loregeek:3d-fps-hint`); never when "Licht" is already on or the tab is
 * hidden. Automated test builds skip it unless the URL has `?fpsHint=1`;
 * then every window counts as slow, so the test does not depend on the
 * speed of the machine.
 */
export function useSlowGraphicsHint() {
    const store = useView3dStore()
    const toast = useToast()
    const { t } = useI18n()
    const testBuild = useRuntimeConfig().public.nativeStub === true
    const forced = import.meta.client && new URLSearchParams(window.location.search).get('fpsHint') === '1'
    const storage = import.meta.client ? getStorage() : null

    // A ref, not a storage read inside the computed: a theme change remounts
    // the canvas (canvasKey), and a stale `enabled` would show the hint again.
    const lastShown = ref(readJson<string | null>(storage, STORAGE_KEYS.fpsHint3d, null))
    const enabled = computed(() => import.meta.client && fpsHintAllowed({
        graphics: store.settings.graphics,
        lastShown: lastShown.value,
        now: new Date(),
        testBuild,
        forced,
    }))
    const minFps = testBuild && forced ? Number.POSITIVE_INFINITY : FPS_MONITOR_DEFAULTS.minFps

    function onSlow() {
        if (document.hidden || store.settings.graphics === 'fast') return
        lastShown.value = new Date().toISOString()
        writeJson(storage, STORAGE_KEYS.fpsHint3d, lastShown.value)
        toast.show({
            message: t('three.settings.fpsHint.message'),
            action: { label: t('three.settings.fpsHint.action'), handler: () => store.update({ graphics: 'fast' }) },
            duration: FPS_HINT_DURATION_MS,
        })
    }

    return { enabled, minFps, onSlow }
}
