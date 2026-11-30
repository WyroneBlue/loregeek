/**
 * Placement of the shared tooltip (components/ui/TooltipLayer.vue). An element
 * opts in with `data-tooltip="text"`; `data-tooltip-side="start"` puts the
 * tooltip beside it (vertical toolbars, where above would cover a neighbour).
 */
export type TooltipSide = 'top' | 'start'

export interface TooltipBox {
    left: number
    top: number
    width: number
    height: number
}

/** Space between the tooltip and its element, and the least space to the screen edge. */
export const TOOLTIP_GAP = 8

const clamp = (value: number, size: number, limit: number) =>
    Math.max(TOOLTIP_GAP, Math.min(value, limit - size - TOOLTIP_GAP))

/** Top-left corner of the tooltip: on the asked side, on the other side without room, always on screen. */
export function tooltipPosition(
    anchor: TooltipBox,
    tip: { width: number, height: number },
    viewport: { width: number, height: number },
    side: TooltipSide = 'top',
    rtl = false,
): { x: number, y: number } {
    if (side === 'start') {
        const left = anchor.left - tip.width - TOOLTIP_GAP
        const right = anchor.left + anchor.width + TOOLTIP_GAP
        const fitsLeft = left >= TOOLTIP_GAP
        const fitsRight = right + tip.width + TOOLTIP_GAP <= viewport.width
        const x = rtl ? (fitsRight ? right : left) : (fitsLeft ? left : right)
        return {
            x: clamp(x, tip.width, viewport.width),
            y: clamp(anchor.top + (anchor.height - tip.height) / 2, tip.height, viewport.height),
        }
    }
    const above = anchor.top - tip.height - TOOLTIP_GAP
    return {
        x: clamp(anchor.left + (anchor.width - tip.width) / 2, tip.width, viewport.width),
        y: clamp(above >= TOOLTIP_GAP ? above : anchor.top + anchor.height + TOOLTIP_GAP, tip.height, viewport.height),
    }
}
