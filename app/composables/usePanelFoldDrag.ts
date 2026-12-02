import type { Ref } from 'vue'

/** Movement before a press on the grip becomes a drag; less is a tap that toggles. */
const ENGAGE_PX = 6
/** Release past this distance folds or unfolds the panel. */
export const PANEL_FOLD_DISTANCE_PX = 32
/** A flick faster than this (px/ms over the last 100 ms) also folds or unfolds. */
export const PANEL_FOLD_FLICK_PX_PER_MS = 0.4
const VELOCITY_WINDOW_MS = 100

export type PanelFoldOutcome = 'collapse' | 'expand' | 'stay'

/**
 * Pure release decision, shared with the unit tests. A tap toggles; a drag
 * down folds an open panel, a drag up unfolds a folded one.
 */
export function panelFoldOutcome(collapsed: boolean, offset: number, velocity: number, engaged: boolean): PanelFoldOutcome {
    if (!engaged) return collapsed ? 'expand' : 'collapse'
    const down = offset > PANEL_FOLD_DISTANCE_PX || velocity > PANEL_FOLD_FLICK_PX_PER_MS
    const up = offset < -PANEL_FOLD_DISTANCE_PX || velocity < -PANEL_FOLD_FLICK_PX_PER_MS
    if (!collapsed && down) return 'collapse'
    if (collapsed && up) return 'expand'
    return 'stay'
}

interface PanelFoldDragOptions {
    collapsed: Readonly<Ref<boolean>>
    setCollapsed: (collapsed: boolean) => void
}

/**
 * Grip at the top of a foldable bottom panel (mobile 3D timeline): tap to
 * toggle, drag down to fold, drag up to unfold. Bind the returned handlers on
 * the grip element; `dragging` is true while a drag is engaged.
 */
export function usePanelFoldDrag({ collapsed, setCollapsed }: PanelFoldDragOptions) {
    const dragging = ref(false)
    let pointerId: number | null = null
    let startY = 0
    let samples: { t: number, y: number }[] = []

    function velocity(): number {
        if (samples.length < 2) return 0
        const first = samples[0]!
        const last = samples[samples.length - 1]!
        const elapsed = last.t - first.t
        return elapsed > 0 ? (last.y - first.y) / elapsed : 0
    }

    function onPointerdown(event: PointerEvent) {
        if (event.button !== 0 || pointerId !== null) return
        pointerId = event.pointerId
        startY = event.clientY
        samples = [{ t: event.timeStamp, y: event.clientY }]
        ;(event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId)
    }

    function onPointermove(event: PointerEvent) {
        if (event.pointerId !== pointerId) return
        if (!dragging.value && Math.abs(event.clientY - startY) > ENGAGE_PX) dragging.value = true
        samples.push({ t: event.timeStamp, y: event.clientY })
        while (samples.length > 2 && event.timeStamp - samples[0]!.t > VELOCITY_WINDOW_MS) samples.shift()
    }

    function onPointerup(event: PointerEvent) {
        if (event.pointerId !== pointerId) return
        const outcome = panelFoldOutcome(collapsed.value, event.clientY - startY, velocity(), dragging.value)
        if (outcome !== 'stay') setCollapsed(outcome === 'collapse')
        onPointercancel()
    }

    function onPointercancel() {
        pointerId = null
        dragging.value = false
        samples = []
    }

    return { dragging, onPointerdown, onPointermove, onPointerup, onPointercancel }
}
