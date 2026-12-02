/**
 * Device settings for the 3D views (OJBCX / mqcvj plus the options restored
 * from the pre-rebuild app, docs/3d-parity.md) and the List/3D choice on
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
    serializeView3dSettings,
    type TimelineView,
    type View3dSettings,
} from '~/utils/view3d'
import { getStorage, readJson, STORAGE_KEYS, writeJson, type KeyValueStorage } from '~/utils/storage'

export const useView3dStore = defineStore('view3d', () => {
    const settings = ref<View3dSettings>({ ...DEFAULT_VIEW3D_SETTINGS })
    const timelineView = ref<TimelineView>(DEFAULT_TIMELINE_VIEW)
    /** Desktop 3D timeline: the "Overzicht" panel; open unless the user collapsed it. */
    const overviewOpen = ref(true)
    /** Desktop 3D timeline: the island shows the scrubber with legend, or just previous/next. */
    const dockMode = ref<'detailed' | 'simple'>('detailed')
    /** Mobile and tablet 3D timeline: the bottom panel shows only previous/next. */
    const panelCollapsed = ref(false)
    const hydrated = ref(false)
    let storage: KeyValueStorage | null = null
    /** Nothing was stored under `loregeek:3d-settings` at hydration: the first-visit auto-pick may still run. */
    let firstVisit = false

    function hydrate(target: KeyValueStorage | null = getStorage()): void {
        storage = target
        const stored = readJson<unknown>(storage, STORAGE_KEYS.settings3d, null)
        firstVisit = stored === null
        settings.value = parseView3dSettings(stored)
        timelineView.value = parseTimelineView(readJson<unknown>(storage, STORAGE_KEYS.timelineView, null))
        overviewOpen.value = readJson<unknown>(storage, STORAGE_KEYS.timelineOverview, true) !== false
        dockMode.value = readJson<unknown>(storage, STORAGE_KEYS.timelineDock, 'detailed') === 'simple' ? 'simple' : 'detailed'
        panelCollapsed.value = readJson<unknown>(storage, STORAGE_KEYS.timelinePanelCollapsed, false) === true
        hydrated.value = true
    }

    function ensureHydrated(): void {
        if (!hydrated.value) hydrate()
    }

    function update(patch: Partial<View3dSettings>): void {
        ensureHydrated()
        firstVisit = false
        settings.value = parseView3dSettings({ ...settings.value, ...patch })
        writeJson(storage, STORAGE_KEYS.settings3d, serializeView3dSettings(settings.value))
    }

    /**
     * "Standaard herstellen": every 3D setting back to its default. Returns the
     * settings before the reset, so the toast's "Ongedaan maken" can restore them.
     */
    function reset(): View3dSettings {
        const before = { ...settings.value }
        update({ ...DEFAULT_VIEW3D_SETTINGS })
        return before
    }

    /**
     * First visit on a weak device (software WebGL, data saver): start on
     * "Licht" (key `fast`) and store it, so the menu shows what is used. Runs at most once,
     * and never once settings are stored. `weakDevice` is only called when it
     * can still matter, because probing WebGL costs a context.
     */
    function autoPickGraphics(weakDevice: () => boolean): void {
        ensureHydrated()
        if (!firstVisit) return
        firstVisit = false
        if (weakDevice()) update({ graphics: 'fast' })
    }

    function setTimelineView(view: TimelineView): void {
        ensureHydrated()
        timelineView.value = parseTimelineView(view)
        writeJson(storage, STORAGE_KEYS.timelineView, timelineView.value)
    }

    function setOverviewOpen(open: boolean): void {
        ensureHydrated()
        overviewOpen.value = open
        writeJson(storage, STORAGE_KEYS.timelineOverview, open)
    }

    function setDockMode(mode: 'detailed' | 'simple'): void {
        ensureHydrated()
        dockMode.value = mode
        writeJson(storage, STORAGE_KEYS.timelineDock, mode)
    }

    function setPanelCollapsed(collapsed: boolean): void {
        ensureHydrated()
        panelCollapsed.value = collapsed
        writeJson(storage, STORAGE_KEYS.timelinePanelCollapsed, collapsed)
    }

    return { settings, timelineView, overviewOpen, dockMode, panelCollapsed, hydrated, hydrate, ensureHydrated, update, reset, autoPickGraphics, setTimelineView, setOverviewOpen, setDockMode, setPanelCollapsed }
})
