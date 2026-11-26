/**
 * Legacy 3D view options used by the pre-rebuild 3D timeline and planet
 * scenes (phase 10 replaces them with the 3D settings sheet, OJBCX/mqcvj).
 *
 * The six user themes, the favourite character and the unused card-size,
 * phase-label and autoplay settings are gone. Language, "Minder beweging" and
 * "Verborgen extra's" live in the settings store (stores/settings.ts).
 */
import { getStorage, readJson, STORAGE_KEYS, writeJson } from '~/utils/storage'

export type ScrollBehavior = 'snap' | 'free'

export interface ViewSettings {
    scrollBehavior: ScrollBehavior
    scrollToNextEnabled: boolean
    particleDensity: 'low' | 'medium' | 'high'
    watcherStyle: 'sprite' | '3d'
    invertGlobeDrag: boolean
    layoutDrift: boolean
    cameraAutoReset: boolean
}

const defaults: ViewSettings = {
    scrollBehavior: 'snap',
    scrollToNextEnabled: true,
    particleDensity: 'medium',
    watcherStyle: 'sprite',
    invertGlobeDrag: false,
    layoutDrift: false,
    cameraAutoReset: true,
}

function load(): ViewSettings {
    const stored = readJson<Partial<ViewSettings> | null>(getStorage(), STORAGE_KEYS.view3d, null)
    return { ...defaults, ...(stored && typeof stored === 'object' ? stored : {}) }
}

/**
 * Fixed MCU colours for the legacy WebGL scenes (clear colour, spinners).
 * They mirror --lg-bg and --lg-accent in assets/css/tokens.css; the scenes
 * cannot read CSS variables.
 */
export const SCENE_COLORS = { bgColor: '#070A12', accentColor: '#F5A623' } as const

let state: ViewSettings | null = null

export function useSettings() {
    if (!state) {
        state = reactive<ViewSettings>(load())
        watch(state, value => writeJson(getStorage(), STORAGE_KEYS.view3d, value), { deep: true })
    }
    return { settings: state, sceneColors: SCENE_COLORS }
}
