/**
 * Native runtime of phase 13, started once from plugins/progress-sync.client.ts
 * right after the stores are hydrated. Does nothing outside Android.
 *
 * After each tick (progress.statusMap changes) and on mode, plan and
 * language changes it:
 *   1. refreshes the home-screen widgets (debounced 0.4 s);
 *   2. reschedules the watch plan reminders (debounced 1 s).
 * The widget also refreshes daily on its own (updatePeriodMillis) and
 * whenever the app comes back to the front.
 *
 * SpoilerGuard is not part of this: Loregeek only links to its website
 * (components/settings/SpoilerGuardSheet.vue).
 */
import { LocalNotifications } from '@capacitor/local-notifications'
import { watch } from 'vue'
import { sortTitles } from '#shared/catalog'
import { isAndroidApp } from './platform'
import { WidgetBridge } from './widgetBridge'
import { DEFAULT_PREFERENCES, shortTime } from '~/composables/useNotificationPreferences'
import { REMINDER_ID_BASE, REMINDER_ID_MAX, reminderSchedule, type ReminderPrefs } from '~/utils/planReminders'
import { buildWidgetPayload, type WidgetTranslate } from '~/utils/widgetPayload'
import { hereAnchorSlug } from '~/utils/jumpIn'
import { safeRedirect } from '~/utils/authErrors'
import type { Database } from '~~/types/supabase'
import type { useCatalogStore } from '~/stores/catalog'
import type { useProgressStore } from '~/stores/progress'
import type { useSettingsStore } from '~/stores/settings'
import type { useWatchPlanStore } from '~/stores/watchPlan'

const WIDGET_DEBOUNCE_MS = 400
const REMINDER_DEBOUNCE_MS = 1000

export interface NativeStores {
    catalog: ReturnType<typeof useCatalogStore>
    settings: ReturnType<typeof useSettingsStore>
    progress: ReturnType<typeof useProgressStore>
    watchPlan: ReturnType<typeof useWatchPlanStore>
}

let reminderRefresh: (() => void) | null = null

/** Re-reads notification preferences and reschedules reminders (notification settings page). No-op on web. */
export function requestReminderRefresh(): void {
    reminderRefresh?.()
}

function debounce(fn: () => void, ms: number): () => void {
    let timer: ReturnType<typeof setTimeout> | null = null
    return () => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
            timer = null
            fn()
        }, ms)
    }
}

export function startNativeBridges(stores: NativeStores): void {
    const { catalog, settings, progress, watchPlan } = stores
    if (!isAndroidApp()) return

    const nuxtApp = useNuxtApp()
    const t: WidgetTranslate = (key, params) => String(nuxtApp.$i18n.t(key, params ?? {}))
    const client = useSupabaseClient<Database>()
    const user = useSupabaseUser()

    const modeTitles = () => catalog.forMode(settings.mode)
    const planNextSlug = () => watchPlan.viewAt(new Date())?.nextSlug ?? null

    // ---- Widget ------------------------------------------------------------
    function refreshWidget(): void {
        const payload = buildWidgetPayload({
            ordered: sortTitles(modeTitles(), 'release'),
            allTitles: catalog.titles,
            watchStatusOf: progress.watchStatusOf,
            anchorSlug: hereAnchorSlug({ settings, progress }),
            planNextSlug: planNextSlug(),
            today: new Date(),
            t,
        })
        void WidgetBridge.update(payload).catch(() => {})
    }
    const scheduleWidget = debounce(refreshWidget, WIDGET_DEBOUNCE_MS)

    // ---- Plan reminders ----------------------------------------------------
    let reminderPrefs: ReminderPrefs = { ...DEFAULT_PREFERENCES }
    let prefsFor: string | null = null

    async function loadReminderPrefs(force: boolean): Promise<void> {
        const userId = user.value?.id ?? null
        if (!userId) {
            reminderPrefs = { ...DEFAULT_PREFERENCES }
            prefsFor = null
            return
        }
        if (!force && prefsFor === userId) return
        const { data, error } = await client.from('notification_preferences')
            .select('plan_reminder, quiet_hours_start, quiet_hours_end').eq('user_id', userId).maybeSingle()
        if (error) return
        reminderPrefs = data
            ? { plan_reminder: data.plan_reminder, quiet_hours_start: shortTime(data.quiet_hours_start), quiet_hours_end: shortTime(data.quiet_hours_end) }
            : { ...DEFAULT_PREFERENCES }
        prefsFor = userId
    }

    async function rescheduleReminders(forcePrefs = false): Promise<void> {
        try {
            await loadReminderPrefs(forcePrefs)
            const ids = []
            for (let id = REMINDER_ID_BASE; id <= REMINDER_ID_MAX; id++) ids.push({ id })
            await LocalNotifications.cancel({ notifications: ids })

            const view = watchPlan.viewAt(new Date())
            const instants = reminderSchedule(watchPlan.plan, reminderPrefs, new Date())
            if (!view || instants.length === 0) return
            const permission = await LocalNotifications.checkPermissions()
            const granted = permission.display === 'granted'
                || (permission.display !== 'denied' && (await LocalNotifications.requestPermissions()).display === 'granted')
            if (!granted) return
            const next = view.nextSlug ? catalog.title(view.nextSlug) : undefined
            const target = catalog.title(view.plan.targetSlug)
            await LocalNotifications.schedule({
                notifications: instants.map((at, index) => ({
                    id: REMINDER_ID_BASE + index,
                    title: t('reminder.title'),
                    body: next
                        ? t('reminder.body', { title: next.title })
                        : t('reminder.bodyTarget', { title: target?.title ?? view.plan.targetSlug }),
                    schedule: { at, allowWhileIdle: true },
                    extra: { route: '/plan' },
                })),
            })
        }
        catch {
            // No permission or plugin error: reminders are a convenience, the plan works without them.
        }
    }
    const scheduleReminders = debounce(() => void rescheduleReminders(), REMINDER_DEBOUNCE_MS)
    reminderRefresh = () => void rescheduleReminders(true)

    // ---- Routes from widget and notification taps ---------------------------
    // Same rule as the sign-in redirect: internal paths only (no "//host",
    // backslash tricks or control characters), whatever the widget extra holds.
    const openRoute = (route: unknown) => {
        const path = safeRedirect(route)
        if (path) void navigateTo(path)
    }
    void WidgetBridge.consumeLaunchRoute().then(result => openRoute(result.route)).catch(() => {})
    void WidgetBridge.addListener('routeOpen', event => openRoute(event.route)).catch(() => {})
    void LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
        openRoute((action.notification.extra as { route?: unknown } | undefined)?.route)
    }).catch(() => {})

    // ---- Triggers ------------------------------------------------------------
    watch(() => [progress.statusMap, settings.mode, catalog.titles, watchPlan.plan, settings.locale, settings.jumpInTarget, progress.hereSlug], scheduleWidget, { immediate: true })
    watch(() => [watchPlan.plan, progress.statusMap, settings.locale, user.value?.id], scheduleReminders, { immediate: true })

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') scheduleWidget()
    })
}
