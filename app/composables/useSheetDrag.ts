import type { Ref } from 'vue'
import { motionSettled } from './useNativeDialog'

/** Release past this share of the sheet height closes it (Beweging 02, Xqtlv). */
export const SHEET_CLOSE_RATIO = 0.25
/** A downward flick faster than this (px/ms over the last 100 ms) also closes. */
export const SHEET_FLICK_PX_PER_MS = 0.4
const VELOCITY_WINDOW_MS = 100
/** Movement before a press becomes a drag, so taps and horizontal swipes stay untouched. */
const ENGAGE_PX = 6
/** Dragging up meets resistance: the sheet moves a third of the finger. */
const UPWARD_RESISTANCE = 1 / 3
/** Gestures that start on these never drag the sheet. */
const NO_DRAG_SELECTOR = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="slider"], [data-no-sheet-drag]'

export type SheetReleaseOutcome = 'close' | 'settle'

/** Pure release decision, shared with the unit tests. */
export function sheetReleaseOutcome(offset: number, height: number, velocity: number): SheetReleaseOutcome {
    if (height > 0 && offset > height * SHEET_CLOSE_RATIO) return 'close'
    if (velocity > SHEET_FLICK_PX_PER_MS) return 'close'
    return 'settle'
}

interface SheetDragOptions {
    dialog: Ref<HTMLDialogElement | null>
    panel: Ref<HTMLElement | null>
    /** Grip and header: a drag can always start here. */
    zone: Ref<HTMLElement | null>
    /** Scrolling content: a drag starts here only at scrollTop 0 and downward. */
    body: Ref<HTMLElement | null>
    onClose: () => void
}

/**
 * Drag-to-dismiss for a bottom sheet. Pointer events on the document with a
 * contains-check; the panel follows the finger 1:1 through --lg-sheet-y and the
 * scrim lightens through --lg-sheet-progress (assets/css/motion.css). On
 * release it closes past 25 % of the height or on a flick faster than
 * 0.4 px/ms; otherwise it springs back in 250 ms.
 */
export function useSheetDrag({ dialog, panel, zone, body, onClose }: SheetDragOptions) {
    let pointerId: number | null = null
    let startX = 0
    let startY = 0
    let height = 0
    let offset = 0
    let engaged = false
    let fromBody = false
    let samples: { t: number, y: number }[] = []

    function reset() {
        pointerId = null
        engaged = false
        samples = []
    }

    function velocity(): number {
        if (samples.length < 2) return 0
        const first = samples[0]!
        const last = samples[samples.length - 1]!
        const elapsed = last.t - first.t
        return elapsed > 0 ? (last.y - first.y) / elapsed : 0
    }

    function onPointerDown(event: PointerEvent) {
        const el = dialog.value
        const surface = panel.value
        if (!el?.open || !surface || pointerId !== null) return
        if (el.dataset.closing !== undefined || event.button !== 0) return
        const target = event.target instanceof Element ? event.target : null
        if (!target || !surface.contains(target) || target.closest(NO_DRAG_SELECTOR)) return
        const inZone = !!zone.value?.contains(target)
        const scroller = body.value
        const inBody = !!scroller?.contains(target)
        if (!inZone && !(inBody && scroller!.scrollTop <= 0)) return
        pointerId = event.pointerId
        startX = event.clientX
        startY = event.clientY
        fromBody = !inZone
        offset = 0
        height = surface.getBoundingClientRect().height
        samples = [{ t: event.timeStamp, y: event.clientY }]
    }

    function onPointerMove(event: PointerEvent) {
        if (event.pointerId !== pointerId) return
        const el = dialog.value
        const surface = panel.value
        if (!el || !surface) return reset()
        const dy = event.clientY - startY
        const dx = event.clientX - startX
        if (!engaged) {
            if (Math.abs(dy) < ENGAGE_PX && Math.abs(dx) < ENGAGE_PX) return
            const scrolled = (body.value?.scrollTop ?? 0) > 0
            if (Math.abs(dx) > Math.abs(dy) || (fromBody && (dy < 0 || scrolled))) return reset()
            engaged = true
            delete el.dataset.settling
            el.dataset.dragging = ''
            try {
                surface.setPointerCapture(event.pointerId)
            }
            catch {
                // The pointer is already gone; the next up/cancel ends the drag.
            }
        }
        offset = dy >= 0 ? dy : dy * UPWARD_RESISTANCE
        el.style.setProperty('--lg-sheet-y', `${offset}px`)
        el.style.setProperty('--lg-sheet-progress', String(height > 0 ? Math.min(Math.max(offset / height, 0), 1) : 0))
        samples.push({ t: event.timeStamp, y: event.clientY })
        while (samples.length > 2 && event.timeStamp - samples[0]!.t > VELOCITY_WINDOW_MS) samples.shift()
    }

    function settle() {
        const el = dialog.value
        if (!el) return
        el.dataset.settling = ''
        delete el.dataset.dragging
        el.style.removeProperty('--lg-sheet-y')
        el.style.removeProperty('--lg-sheet-progress')
        void motionSettled(panel.value).then(() => {
            if (el.dataset.dragging === undefined) delete el.dataset.settling
        })
    }

    /** A drag that ends over the scrim must not count as a backdrop click. */
    function swallowNextClick() {
        const stop = (event: Event) => {
            event.stopPropagation()
            event.preventDefault()
        }
        window.addEventListener('click', stop, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0)
    }

    function onPointerUp(event: PointerEvent) {
        if (event.pointerId !== pointerId) return
        const wasEngaged = engaged
        const v = velocity()
        reset()
        if (!wasEngaged) return
        swallowNextClick()
        if (sheetReleaseOutcome(offset, height, v) === 'close') onClose()
        else settle()
    }

    function onPointerCancel(event: PointerEvent) {
        if (event.pointerId !== pointerId) return
        const wasEngaged = engaged
        reset()
        if (wasEngaged) settle()
    }

    /** Keeps the browser from scrolling (or overscrolling) the body while it drags the sheet. */
    function onTouchMove(event: TouchEvent) {
        if (pointerId === null) return
        if (engaged) {
            if (event.cancelable) event.preventDefault()
            return
        }
        const touch = event.touches[0]
        if (fromBody && touch && touch.clientY > startY && (body.value?.scrollTop ?? 0) <= 0 && event.cancelable) event.preventDefault()
    }

    onMounted(() => {
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('pointermove', onPointerMove)
        document.addEventListener('pointerup', onPointerUp)
        document.addEventListener('pointercancel', onPointerCancel)
        panel.value?.addEventListener('touchmove', onTouchMove, { passive: false })
    })
    onBeforeUnmount(() => {
        document.removeEventListener('pointerdown', onPointerDown)
        document.removeEventListener('pointermove', onPointerMove)
        document.removeEventListener('pointerup', onPointerUp)
        document.removeEventListener('pointercancel', onPointerCancel)
        panel.value?.removeEventListener('touchmove', onTouchMove)
    })
}
