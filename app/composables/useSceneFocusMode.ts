import type { Ref } from 'vue'

interface Focusable { focus: () => void }

export interface SceneFocusModeOptions {
    /** The way out shown in focus mode (FocusExit). */
    exit: Readonly<Ref<Focusable | null>>
    /** The Focus button in the desktop toolbar; it gets focus back when the mode ends. */
    toggle: () => Focusable | null
    isDesktop: Readonly<Ref<boolean>>
    /** Runs before every toggle (the host closes its settings). */
    beforeToggle?: () => void
}

/**
 * Focus mode of a 3D screen (the timeline and the location screens): the
 * scene alone, without navigation and panels. Keyboard focus moves to the way
 * out when it starts and back to the desktop toggle when it ends; leaving the
 * screen ends it.
 */
export function useSceneFocusMode(options: SceneFocusModeOptions) {
    const { focusMode, toggleFocusMode, exitFocusMode } = useFocusMode()
    onUnmounted(exitFocusMode)

    function toggleFocus() {
        options.beforeToggle?.()
        toggleFocusMode()
    }

    watch(focusMode, on => nextTick(() => {
        if (on) options.exit.value?.focus()
        else if (options.isDesktop.value && (document.activeElement === document.body || !document.activeElement)) options.toggle()?.focus()
    }))

    return { focusMode, toggleFocus, exitFocusMode }
}
