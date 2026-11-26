import { Capacitor } from '@capacitor/core'
import { installMode, isIosDevice, type InstallMode } from '~/utils/installPrompt'
import { getStorage, STORAGE_KEYS } from '~/utils/storage'

/** Minimal shape of the non-standard `beforeinstallprompt` event. */
interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// The event fires once per page load, so it lives outside any component.
let deferred: BeforeInstallPromptEvent | null = null

function installState() {
    return {
        canPrompt: useState('install-can-prompt', () => false),
        installed: useState('install-installed', () => false),
        ios: useState('install-ios', () => false),
        dismissedAt: useState<string | null>('install-dismissed-at', () => null),
        now: useState('install-now', () => new Date()),
    }
}

/**
 * Called once at startup by plugins/install-prompt.client.ts: reads the
 * browser facts and captures `beforeinstallprompt` early, before any page that
 * shows the card has mounted.
 */
export function startInstallPromptCapture() {
    const state = installState()
    const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
    // Inside the native shell (Capacitor) there is nothing to install.
    state.installed.value = Capacitor.isNativePlatform() || window.matchMedia('(display-mode: standalone)').matches || iosStandalone
    state.ios.value = isIosDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
    state.dismissedAt.value = getStorage()?.getItem(STORAGE_KEYS.installDismissed) ?? null
    state.now.value = new Date()

    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault()
        deferred = event as BeforeInstallPromptEvent
        state.canPrompt.value = true
    })
    window.addEventListener('appinstalled', () => {
        deferred = null
        state.canPrompt.value = false
        state.installed.value = true
    })
}

/**
 * "Zet op beginscherm" (cErMu): the install prompt on Android and desktop
 * Chrome/Edge, manual steps on iOS, and nothing when the app already runs
 * standalone or the card was dismissed recently.
 */
export function useInstallPrompt() {
    const state = installState()

    const mode = computed<InstallMode | null>(() => installMode({
        installed: state.installed.value,
        canPrompt: state.canPrompt.value,
        ios: state.ios.value,
        dismissedAt: state.dismissedAt.value,
        now: state.now.value,
    }))

    /** Shows the browser's install dialog. Returns whether the user accepted. */
    async function install(): Promise<boolean> {
        if (!deferred) return false
        const event = deferred
        deferred = null
        state.canPrompt.value = false
        await event.prompt()
        const choice = await event.userChoice
        if (choice.outcome === 'accepted') state.installed.value = true
        return choice.outcome === 'accepted'
    }

    function dismiss() {
        const at = new Date().toISOString()
        state.dismissedAt.value = at
        state.now.value = new Date()
        try {
            getStorage()?.setItem(STORAGE_KEYS.installDismissed, at)
        }
        catch {
            // Storage unavailable: the card just comes back next visit.
        }
    }

    return { mode, install, dismiss }
}
