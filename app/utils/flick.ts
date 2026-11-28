/**
 * Swipe in the 3D timeline (3D settings v3): a quick horizontal touch flick
 * steps one title in "Per titel". Slow drags keep rotating the camera, so a
 * flick must be short, fast and clearly sideways. Mouse and pen never flick:
 * they have the wheel and the arrow keys.
 */

/** Minimum horizontal travel in CSS pixels. */
export const FLICK_MIN_DX = 48
/** Horizontal travel must exceed the vertical travel by this factor. */
export const FLICK_AXIS_RATIO = 1.5
/** Maximum duration from pointer down to pointer up. */
export const FLICK_MAX_MS = 300

export type FlickDirection = 'left' | 'right'

/**
 * The physical direction of a flick, or null when the gesture was no flick.
 * `dx`/`dy` run from pointer down to pointer up (screen pixels, x to the right).
 */
export function flickDirection(dx: number, dy: number, ms: number, pointerType: string): FlickDirection | null {
    if (pointerType !== 'touch') return null
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(ms)) return null
    if (ms < 0 || ms > FLICK_MAX_MS) return null
    if (Math.abs(dx) < FLICK_MIN_DX || Math.abs(dx) <= FLICK_AXIS_RATIO * Math.abs(dy)) return null
    return dx < 0 ? 'left' : 'right'
}
