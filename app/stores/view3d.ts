/**
 * Device settings for the 3D views (OJBCX / mqcvj) and the List/3D choice on
 * /timeline. Both live only on this device (`loregeek:3d-settings`,
 * `loregeek:timeline-view`); they are never synced to the account.
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
    DEFAULT_TIMELINE_VIEW,
    DEFAULT_VIEW3D_SETTINGS,
    parseTimelineView,
    parseView3dSettings,
    type TimelineView,
    type View3dSettings,
} from '~/utils/view3d'
import { getStorage, readJson, STORAGE_KEYS, writeJson, type KeyValueStorage } from '~/utils/storage'

export const useView3dStore = defineStore('view3d', () => {
    const settings = ref<View3dSettings>({ ...DEFAULT_VIEW3D_SETTINGS })
    const timelineView = ref<TimelineView>(DEFAULT_TIMELINE_VIEW)
    const hydrated = ref(false)
    let storage: KeyValueStorage | null = null

    function hydrate(target: KeyValueStorage | null = getStorage()): void {
        storage = target
        settings.value = parseView3dSettings(readJson<unknown>(storage, STORAGE_KEYS.settings3d, null))
        timelineView.value = parseTimelineView(readJson<unknown>(storage, STORAGE_KEYS.timelineView, null))
        hydrated.value = true
    }

    function ensureHydrated(): void {
        if (!hydrated.value) hydrate()
    }

    function update(patch: Partial<View3dSettings>): void {
        ensureHydrated()
        settings.value = parseView3dSettings({ ...settings.value, ...patch })
        writeJson(storage, STORAGE_KEYS.settings3d, settings.value)
    }

    function setTimelineView(view: TimelineView): void {
        ensureHydrated()
        timelineView.value = parseTimelineView(view)
        writeJson(storage, STORAGE_KEYS.timelineView, timelineView.value)
    }

    return { settings, timelineView, hydrated, hydrate, ensureHydrated, update, setTimelineView }
})
