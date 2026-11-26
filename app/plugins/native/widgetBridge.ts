/**
 * Home-screen widget bridge (local Capacitor plugin, Android implementation in
 * android/app/src/main/java/com/loregeek/mcu/plugins/WidgetBridgePlugin.java).
 *
 * update() stores the spoiler-safe payload (utils/widgetPayload.ts) in
 * SharedPreferences, downloads the next title's poster to app storage and
 * refreshes every Loregeek widget. A tap on a widget opens the app on a route,
 * delivered through consumeLaunchRoute() (cold start) or the `routeOpen` event.
 */
import { registerPlugin, WebPlugin, type PluginListenerHandle } from '@capacitor/core'
import { nativeStub, recordStubCall } from './platform'
import type { WidgetPayload } from '~/utils/widgetPayload'

export interface WidgetBridgePlugin {
    update(payload: WidgetPayload): Promise<void>
    /** The route a widget or notification tap launched the app with (read once). */
    consumeLaunchRoute(): Promise<{ route: string | null }>
    addListener(event: 'routeOpen', listener: (event: { route: string }) => void): Promise<PluginListenerHandle>
}

export class WidgetBridgeWeb extends WebPlugin implements WidgetBridgePlugin {
    async update(payload: WidgetPayload): Promise<void> {
        recordStubCall('WidgetBridge', 'update', payload)
        const stub = nativeStub()
        if (stub) stub.widget = payload
    }

    async consumeLaunchRoute(): Promise<{ route: string | null }> {
        return { route: null }
    }
}

export const WidgetBridge = registerPlugin<WidgetBridgePlugin>('WidgetBridge', {
    web: () => new WidgetBridgeWeb(),
})
