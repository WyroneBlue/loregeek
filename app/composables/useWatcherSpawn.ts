/**
 * Spawn of The Watcher easter egg in a 3D scene (rules in utils/watcherSpawn.ts).
 * One roll per mounted scene; turning the hidden extras off removes him.
 * Forced spawn: `?watcher=1` (plus `&watcherSpot=0..5` for a fixed place and
 * `&watcherDepth=0..1` for the depth of the 3D bust), only for an admin
 * account or in an automated test build (useForcedExtras), so Playwright
 * can find him without luck. For anyone else the query is ignored and the
 * normal chance applies.
 */
import { readJson, getStorage, STORAGE_KEYS, writeJson } from '~/utils/storage'
import { rollWatcher, type WatcherPlace, type WatcherScene } from '~/utils/watcherSpawn'

export function useWatcherSpawn(sceneKey: WatcherScene) {
    const settings = useSettingsStore()
    const extras = useExtrasStore()
    const route = useRoute()
    const forcing = useForcedExtras()

    const watcherPosition = ref<WatcherPlace | null>(null)
    // One roll per mounted scene: a miss is not rolled again (and not counted
    // twice) when the setting store settles; only turning the extras off resets it.
    let rolled = false
    let rolling = false
    let active = true
    onScopeDispose(() => {
        active = false
    })

    async function roll() {
        if (!settings.hiddenExtras) {
            watcherPosition.value = null
            rolled = false
            return
        }
        if (rolled || rolling) return
        rolling = true
        // Only ask who this is when the page asks to force him.
        const forced = route.query.watcher === '1' && await forcing.allowed()
        rolling = false
        if (!active || !settings.hiddenExtras || rolled) return
        rolled = true
        const storage = getStorage()
        const misses = Number(readJson<unknown>(storage, STORAGE_KEYS.watcherMisses, 0)) || 0
        const result = rollWatcher({
            scene: sceneKey,
            enabled: true,
            discovered: extras.has('the_watcher'),
            misses,
            forced,
            spot: forced && typeof route.query.watcherSpot === 'string' ? Number(route.query.watcherSpot) : undefined,
            random: Math.random,
        })
        if (result.misses !== null) writeJson(storage, STORAGE_KEYS.watcherMisses, result.misses)
        // `&watcherDepth=0..1` gives a forced spawn the depth of an unforced one.
        const depth = forced && typeof route.query.watcherDepth === 'string' ? Number(route.query.watcherDepth) : Number.NaN
        const at = result.position
        watcherPosition.value = at && Number.isFinite(depth) ? [at[0], at[1], at[2], Math.min(1, Math.max(0, depth))] : at
    }

    watch(() => settings.hiddenExtras, () => {
        void roll()
    }, { immediate: true })

    return { watcherPosition }
}
