/**
 * One-finger touch in the 3D timeline ("Per titel"): a plain drag scrolls
 * through the titles; holding still first and then dragging rotates the
 * camera. Pure, so the unit tests and usePointerGesture share it.
 */

/** Hold this long without moving to switch to rotating. */
export const HOLD_TO_ROTATE_MS = 350
/** Moving further than this before the hold ends makes the touch a scroll. */
export const HOLD_SLOP_PX = 10
/** Horizontal finger travel per title step while scrolling. */
export const SCROLL_STEP_PX = 56

export type TouchIntent = 'pending' | 'scroll' | 'rotate'

/** What a single finger means so far, from its travel since pointer down and the time held. */
export function touchIntent(dx: number, dy: number, elapsedMs: number): TouchIntent {
    if (Math.hypot(dx, dy) > HOLD_SLOP_PX) return 'scroll'
    return elapsedMs >= HOLD_TO_ROTATE_MS ? 'rotate' : 'pending'
}

/**
 * Whole title steps in `travel` (horizontal px, negative = to the left) and
 * the travel left over. Steps count towards the left, as a flick does: a drag
 * to the left gives positive steps.
 */
export function scrollSteps(travel: number, stepPx = SCROLL_STEP_PX): { steps: number, rest: number } {
    const steps = Math.trunc(-travel / stepPx) || 0
    return { steps, rest: travel + steps * stepPx }
}
