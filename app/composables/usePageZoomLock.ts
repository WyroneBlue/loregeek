import { onUnmounted, toValue, watch, type MaybeRefOrGetter } from 'vue'

/**
 * On a 3D page a zoom gesture belongs to the scene, never to the page. The
 * canvas already takes the gestures that start on it (usePointerGesture), but
 * over the HTML on top of it (band, panels, buttons) a trackpad pinch, which
 * browsers report as ctrl + wheel, a ctrl + wheel, Safari's gesture events
 * and a two-finger pinch on touch would zoom the whole page, panels and all.
 *
 * While `active`, those gestures no longer zoom the page. A pinch or
 * ctrl + wheel over the page's own HTML is passed on to the Tres canvas, so
 * it zooms the scene instead; over a dialog or sheet it does nothing.
 * Keyboard zoom (Cmd/Ctrl with + and -) is the browser's own and stays.
 */
export function usePageZoomLock(active: MaybeRefOrGetter<boolean>) {
    function onWheel(event: WheelEvent) {
        if (!event.ctrlKey) return
        event.preventDefault()
        const target = event.target
        // The canvas handles its own wheel; only gestures over the HTML are passed on.
        if (!(target instanceof Element) || target instanceof HTMLCanvasElement) return
        if (target.closest('dialog, [role="dialog"]')) return
        const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-tres]')
        canvas?.dispatchEvent(new WheelEvent('wheel', {
            deltaY: event.deltaY,
            deltaMode: event.deltaMode,
            clientX: event.clientX,
            clientY: event.clientY,
            ctrlKey: true,
            cancelable: true,
            bubbles: false,
        }))
    }

    function onTouchMove(event: TouchEvent) {
        if (event.touches.length > 1) event.preventDefault()
    }

    function onGesture(event: Event) {
        event.preventDefault()
    }

    const GESTURES = ['gesturestart', 'gesturechange', 'gestureend'] as const
    let bound = false

    function bind() {
        if (bound) return
        bound = true
        document.addEventListener('wheel', onWheel, { passive: false })
        document.addEventListener('touchmove', onTouchMove, { passive: false })
        for (const type of GESTURES) document.addEventListener(type, onGesture, { passive: false })
    }

    function unbind() {
        if (!bound) return
        bound = false
        document.removeEventListener('wheel', onWheel)
        document.removeEventListener('touchmove', onTouchMove)
        for (const type of GESTURES) document.removeEventListener(type, onGesture)
    }

    if (import.meta.client) {
        watch(() => toValue(active), (on) => {
            if (on) bind()
            else unbind()
        }, { immediate: true })
        onUnmounted(unbind)
    }
}
