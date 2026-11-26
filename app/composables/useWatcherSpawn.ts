// Spawn logic for The Watcher easter egg. He no longer appears on every
// visit: 15% chance before discovery (with a pity guarantee on the 6th miss)
// and 20% afterwards, so he still watches, rarely. Dev override: ?watcher=1.
import { STORAGE_KEYS } from '~/utils/storage'


const SPAWN_SPOTS: Record<'universe' | 'planet', [number, number, number][]> = {
    universe: [
        [-18, 14, -10],
        [35, 16, -20],
        [-10, 12, -30],
        [55, 10, -8],
        [20, 18, -38],
        [-40, 11, 5],
    ],
    planet: [
        [-25, 12, -15],
        [22, 18, -25],
        [-15, 20, -35],
        [30, 14, -12],
        [0, 22, -40],
        [-30, 10, 8],
    ],
}

function readMisses(): number {
    if (typeof localStorage === 'undefined') return 0
    return Number(localStorage.getItem(STORAGE_KEYS.watcherMisses) ?? '0') || 0
}

function writeMisses(n: number) {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEYS.watcherMisses, String(n))
}

export function useWatcherSpawn(sceneKey: 'universe' | 'planet') {
    const settings = useSettingsStore()
    const extras = useExtrasStore()
    const route = useRoute()

    const watcherPosition = ref<[number, number, number] | null>(null)

    function roll() {
        if (!settings.hiddenExtras) {
            watcherPosition.value = null
            return
        }
        if (watcherPosition.value) return

        const forced = import.meta.dev && route.query.watcher === '1'
        let spawn: boolean
        if (forced) {
            spawn = true
        } else if (extras.has('the_watcher')) {
            spawn = Math.random() < 0.2
        } else {
            const misses = readMisses()
            spawn = misses >= 5 || Math.random() < 0.15
            writeMisses(spawn ? 0 : misses + 1)
        }

        if (spawn) {
            const spots = SPAWN_SPOTS[sceneKey]
            watcherPosition.value = spots[Math.floor(Math.random() * spots.length)] ?? null
        }
    }

    watch(() => settings.hiddenExtras, roll, { immediate: true })

    return { watcherPosition }
}
