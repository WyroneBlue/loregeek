import type { Ref } from 'vue'

/** Fired on window after a modal opened, so the toast region can move above it. */
export const TOP_LAYER_EVENT = 'lg:top-layer'

/** Upper bound for an exit animation; also covers a cancelled or missing one. */
const SETTLE_TIMEOUT_MS = 1000

/**
 * True when a closed <dialog> can stay in the top layer while it animates out
 * (transition-behavior: allow-discrete on `overlay`, see assets/css/motion.css).
 * Elsewhere the exit runs before close() is called.
 */
export function nativeDialogExitSupported(): boolean {
    return typeof CSS !== 'undefined'
        && typeof CSS.supports === 'function'
        && CSS.supports('transition-behavior', 'allow-discrete')
        && CSS.supports('overlay', 'auto')
}

/**
 * Resolves once the CSS transitions and animations running on `el` have
 * ended. Reading getAnimations() flushes styles, so call it right after the
 * change that starts them. Cancelled animations count as ended.
 */
export function motionSettled(el: Element | null | undefined): Promise<void> {
    if (!el || typeof el.getAnimations !== 'function') return Promise.resolve()
    const running = el.getAnimations().map(animation => animation.finished.then(() => undefined, () => undefined))
    if (running.length === 0) return Promise.resolve()
    return Promise.race([
        Promise.all(running).then(() => undefined),
        new Promise<void>(resolve => setTimeout(resolve, SETTLE_TIMEOUT_MS)),
    ])
}

interface NativeDialogOptions {
    /** The animated surface (sheet or dialog panel); its exit is awaited. */
    panel?: Ref<HTMLElement | null>
    /** Called once the exit animation has finished and the dialog is closed. */
    onClosed?: () => void
}

/**
 * Drives a native <dialog> as a modal from a boolean `open` prop.
 * showModal() makes the rest of the page inert (focus stays inside, which is
 * the focus trap), sets aria-modal semantics, and closes on Esc via the
 * `cancel` event. Focus returns to the opener when the dialog closes.
 *
 * Motion (assets/css/motion.css): the enter runs on @starting-style. For the
 * exit, browsers that keep a closed dialog in the top layer close at once and
 * the CSS transitions play; elsewhere [data-closing] starts the exit keyframes
 * and close() waits until they end. `rendered` stays true until the exit is
 * over, so content can stay mounted while it animates out.
 */
export function useNativeDialog(
    dialog: Ref<HTMLDialogElement | null>,
    open: () => boolean,
    onClose: () => void,
    options: NativeDialogOptions = {},
) {
    let opener: HTMLElement | null = null
    /** Bumped on every open/close request; a stale exit never finishes a newer state. */
    let token = 0
    let closing = false
    const rendered = ref(false)

    function clearMotionState(el: HTMLDialogElement) {
        delete el.dataset.closing
        delete el.dataset.dragging
        delete el.dataset.settling
        el.style.removeProperty('--lg-sheet-y')
        el.style.removeProperty('--lg-sheet-progress')
    }

    function finish(request: number) {
        if (request !== token) return
        closing = false
        const el = dialog.value
        if (el) clearMotionState(el)
        rendered.value = false
        options.onClosed?.()
    }

    function sync(isOpen: boolean) {
        const el = dialog.value
        if (!el) return
        if (isOpen) {
            token++
            closing = false
            rendered.value = true
            // Reopened while the exit keyframes were still running.
            if (el.dataset.closing !== undefined) delete el.dataset.closing
            if (!el.open) {
                opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
                el.showModal()
                document.documentElement.style.overflow = 'hidden'
                window.dispatchEvent(new Event(TOP_LAYER_EVENT))
            }
            return
        }
        if (!el.open || closing) return
        const request = ++token
        closing = true
        if (nativeDialogExitSupported()) {
            // Dropping [data-dragging] in the same frame as close() makes the
            // exit transition start from wherever a drag let go.
            delete el.dataset.dragging
            delete el.dataset.settling
            el.close()
            void motionSettled(options.panel?.value).then(() => finish(request))
            return
        }
        el.dataset.closing = ''
        void motionSettled(options.panel?.value).then(() => {
            if (request !== token) return
            el.close()
            finish(request)
        })
    }

    function handleClose() {
        document.documentElement.style.overflow = ''
        opener?.focus()
        opener = null
        // Closed natively (not through `open`): still let the exit play out.
        if (!closing && rendered.value) {
            const request = ++token
            closing = true
            void motionSettled(options.panel?.value).then(() => finish(request))
        }
        if (open()) onClose()
    }

    function handleCancel(event: Event) {
        event.preventDefault()
        onClose()
    }

    /** The last press started on the backdrop, not inside the panel. */
    let pressedBackdrop = false

    function handlePress(event: PointerEvent) {
        pressedBackdrop = event.target === dialog.value
    }

    /**
     * Closes when the backdrop (the dialog element itself) is clicked. A press
     * that starts in the panel and ends outside it also clicks the dialog (the
     * panel can shrink or move under the pointer), so the press must have
     * started on the backdrop too.
     */
    function handleBackdropClick(event: MouseEvent) {
        if (event.target === dialog.value && pressedBackdrop) onClose()
    }

    onMounted(() => {
        dialog.value?.addEventListener('pointerdown', handlePress)
        sync(open())
    })
    watch(open, sync, { flush: 'post' })
    onBeforeUnmount(() => {
        if (dialog.value?.open) dialog.value.close()
        document.documentElement.style.overflow = ''
    })

    return { handleClose, handleCancel, handleBackdropClick, rendered }
}
