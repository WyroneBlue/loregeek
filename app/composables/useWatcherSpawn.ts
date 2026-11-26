/**
 * Spawn of The Watcher easter egg in a 3D scene (rules in utils/watcherSpawn.ts).
 * One roll per mounted scene; turning the hidden extras off removes him.
 * Forced spawn: `?watcher=1` (plus `&watcherSpot=0..5` for a fixed place) in dev, and in E2E/dev-page builds
 * (LOREGEEK_DEV_PAGES=1, exposed as runtimeConfig public.nativeStub) so
 * Playwright can find him without luck. Production builds ignore it.
 */
import { readJson, getStorage, STORAGE_KEYS, writeJson } from '~/utils/storage'
import { rollWatcher, type WatcherScene } from '~/utils/watcherSpawn'
import type { Vec3 } from '~/utils/timelineLayout'

export function useWatcherSpawn(sceneKey: WatcherScene) {
    const settings = useSettingsStore()
    const extras = useExtrasStore()
    const route = useRoute()
    const config = useRuntimeConfig()

    const watcherPosition = ref<Vec3 | null>(null)

    function roll() {
        if (!settings.hiddenExtras) {
            watcherPosition.value = null
            return
        }
        if (watcherPosition.value) return
        const storage = getStorage()
        const hooks = import.meta.dev || config.public.nativeStub === true
        const misses = Number(readJson<unknown>(storage, STORAGE_KEYS.watcherMisses, 0)) || 0
        const result = rollWatcher({
            scene: sceneKey,
            enabled: true,
            discovered: extras.has('the_watcher'),
            misses,
            forced: hooks && route.query.watcher === '1',
            spot: hooks && typeof route.query.watcherSpot === 'string' ? Number(route.query.watcherSpot) : undefined,
            random: Math.random,
        })
        if (result.misses !== null) writeJson(storage, STORAGE_KEYS.watcherMisses, result.misses)
        watcherPosition.value = result.position
    }

    watch(() => settings.hiddenExtras, roll, { immediate: true })

    return { watcherPosition }
}
