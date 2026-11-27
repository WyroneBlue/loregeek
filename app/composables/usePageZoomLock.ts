import { onUnmounted, toValue, watch, type MaybeRefOrGetter } from 'vue'

/**
 * True when a touch on `target` belongs to the 3D scene: the canvas itself or
 * the transparent layer directly on top of it. Anything inside a dialog,
 * sheet or marked text panel ([data-zoomable]) is not the scene.
 */
export function isSceneTarget(target: EventTarget | null): boolean {
    const element = target as Partial<Pick<Element, 'closest' | 'tagName'>> | null
    if (!element || typeof element.closest !== 'function') return false
    if (element.closest('dialog, [role="dialog"], [data-zoomable]')) return false
    if (element.tagName === 'CANVAS') return true
    return element.closest('[data-scene-layer]') !== null
}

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
 * A touch pinch (and Safari's gesture events) is only taken when it starts on
 * the scene; over dialogs, sheets and text panels the page keeps pinch-zoom.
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

    // A two-finger pinch is only taken from the page when it starts on the scene
    // itself. Over a dialog, a sheet or a text panel the browser's own pinch-zoom
    // stays (WCAG 1.4.4: touch users have no keyboard zoom).
    let pinchOnScene = false

    function onTouchStart(event: TouchEvent) {
        if (event.touches.length < 2) return
        pinchOnScene = Array.from(event.touches).every(touch => isSceneTarget(touch.target))
    }

    function onTouchMove(event: TouchEvent) {
        if (event.touches.length > 1 && pinchOnScene) event.preventDefault()
    }

    // Safari reports a pinch as gesture events: same rule as touch, the page keeps
    // its own pinch-zoom unless the gesture starts on the scene.
    function onGesture(event: Event) {
        if (isSceneTarget(event.target)) event.preventDefault()
    }

    const GESTURES = ['gesturestart', 'gesturechange', 'gestureend'] as const
    let bound = false

    function bind() {
        if (bound) return
        bound = true
        document.addEventListener('wheel', onWheel, { passive: false })
        document.addEventListener('touchstart', onTouchStart, { passive: true })
        document.addEventListener('touchmove', onTouchMove, { passive: false })
        for (const type of GESTURES) document.addEventListener(type, onGesture, { passive: false })
    }

    function unbind() {
        if (!bound) return
        bound = false
        document.removeEventListener('wheel', onWheel)
        document.removeEventListener('touchstart', onTouchStart)
        document.removeEventListener('touchmove', onTouchMove)
        pinchOnScene = false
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
