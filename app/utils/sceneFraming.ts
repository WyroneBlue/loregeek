/**
 * Camera framing for the 3D scenes behind HTML panels (3D timeline v2,
 * callouts 3 and 6 in design/canon-keeper.pen, note dcgrh).
 *
 * The HTML around a scene (top band, bottom panel or dock, desktop side
 * panel) leaves a free zone. The camera keeps looking at its target, but the
 * frustum is shifted with PerspectiveCamera.setViewOffset so the target lands
 * at the focus point: horizontally in the middle of the free zone and
 * vertically at 40% of the viewport height (338 px on a 844 px phone, 360 px
 * on a 900 px desktop). All of this is pure so it can be unit-tested.
 */

/** Pixels the HTML covers on each side of the canvas. */
export interface SceneInsets {
    top: number
    right: number
    bottom: number
    left: number
}

export const NO_INSETS: Readonly<SceneInsets> = { top: 0, right: 0, bottom: 0, left: 0 }

/** Height of the focus point as a share of the viewport (design: 40%). */
export const FOCUS_HEIGHT_RATIO = 0.4

/**
 * The focus point may move inside the free zone, but never closer than this
 * share of the zone to its top or bottom edge (short landscape screens).
 */
const ZONE_MARGIN = 0.25

export interface ScreenPoint {
    x: number
    y: number
}

export interface Zone {
    left: number
    top: number
    width: number
    height: number
}

/** The part of the canvas the HTML leaves free (never narrower than a third of the canvas). */
export function freeZone(width: number, height: number, insets: SceneInsets): Zone {
    const minWidth = width / 3
    const minHeight = height / 3
    const zoneWidth = Math.max(minWidth, width - insets.left - insets.right)
    const zoneHeight = Math.max(minHeight, height - insets.top - insets.bottom)
    const left = Math.min(insets.left, width - zoneWidth)
    const top = Math.min(insets.top, height - zoneHeight)
    return { left, top, width: zoneWidth, height: zoneHeight }
}

/** Where the camera target lands on screen, in canvas pixels from the top left. */
export function focusPoint(width: number, height: number, insets: SceneInsets, ratio = FOCUS_HEIGHT_RATIO): ScreenPoint {
    const zone = freeZone(width, height, insets)
    const margin = zone.height * ZONE_MARGIN
    const y = Math.min(zone.top + zone.height - margin, Math.max(zone.top + margin, height * ratio))
    return { x: zone.left + zone.width / 2, y }
}

/** Arguments for PerspectiveCamera.setViewOffset that put the view centre on `point`. */
export interface ViewOffset {
    fullWidth: number
    fullHeight: number
    x: number
    y: number
    width: number
    height: number
}

export function viewOffsetFor(width: number, height: number, point: ScreenPoint): ViewOffset {
    return { fullWidth: width, fullHeight: height, x: width / 2 - point.x, y: height / 2 - point.y, width, height }
}

/**
 * Camera distance at which a world-space box of `worldWidth` x `worldHeight`
 * just fits in the free zone. Pixels per world unit at distance d are
 * height / (2 d tan(fov / 2)), the same horizontally and vertically.
 */
export function fitDistanceInZone(opts: {
    worldWidth: number
    worldHeight: number
    fovDegrees: number
    viewportHeight: number
    zone: Pick<Zone, 'width' | 'height'>
}): number {
    const tanHalf = Math.tan((opts.fovDegrees / 2) * Math.PI / 180)
    const forHeight = (opts.worldHeight * opts.viewportHeight) / (2 * tanHalf * opts.zone.height)
    const forWidth = (opts.worldWidth * opts.viewportHeight) / (2 * tanHalf * opts.zone.width)
    return Math.max(forHeight, forWidth)
}

/** Camera position on the orbit rig: around `center` at yaw `angleX`, pitch `angleY` and `distance`. */
export function orbitPosition(
    center: readonly [number, number, number],
    angleX: number,
    angleY: number,
    distance: number,
    out: [number, number, number] = [0, 0, 0],
): [number, number, number] {
    out[0] = center[0] + Math.sin(angleX) * Math.cos(angleY) * distance
    out[1] = center[1] + Math.sin(angleY) * distance
    out[2] = center[2] + Math.cos(angleX) * Math.cos(angleY) * distance
    return out
}

/** Yaw that puts the camera on the outside of a poster at `position` (seen from the layout's axis). */
export function facingAngle(position: readonly [number, number, number]): number {
    return Math.atan2(position[0], position[2])
}

/** Camera and poster sizes of the 3D timeline (UniverseScene). */
export const TIMELINE_FOV = 55
export const TIMELINE_CARD = { width: 2.2, height: 3.15 } as const
export const TIMELINE_MAX_DISTANCE = 60
/** Camera pitch when it frames one poster. */
export const TIMELINE_FOCUS_PITCH = 0.05

/**
 * Distance that frames the focused poster with its neighbours around it
 * (LRGUI): about three posters wide and two tall, whichever needs more room,
 * measured in the free zone (v2 callout 6), so a narrow phone screen pulls
 * back further than a wide desktop.
 */
export function timelineFocusDistance(cardScale: number, width: number, height: number, insets: SceneInsets): number {
    if (width <= 0 || height <= 0) return 18
    const fit = fitDistanceInZone({
        worldWidth: TIMELINE_CARD.width * cardScale * 3.2,
        worldHeight: TIMELINE_CARD.height * cardScale * 2,
        fovDegrees: TIMELINE_FOV,
        viewportHeight: height,
        zone: freeZone(width, height, insets),
    })
    return Math.min(TIMELINE_MAX_DISTANCE, fit + 2)
}

export interface FocusPose {
    center: [number, number, number]
    angleX: number
    angleY: number
    distance: number
}

/** Where the camera rig goes to frame the poster at `position` (Naar Hier ben je, prev/next, auto-reset). */
export function timelineFocusPose(position: readonly [number, number, number], cardScale: number, width: number, height: number, insets: SceneInsets): FocusPose {
    return {
        center: [position[0], position[1], position[2]],
        angleX: facingAngle(position),
        angleY: TIMELINE_FOCUS_PITCH,
        distance: timelineFocusDistance(cardScale, width, height, insets),
    }
}

/** Same insets within 1 px (avoids recomputing the projection on sub-pixel noise). */
export function sameInsets(a: SceneInsets, b: SceneInsets): boolean {
    return Math.abs(a.top - b.top) < 1 && Math.abs(a.right - b.right) < 1
        && Math.abs(a.bottom - b.bottom) < 1 && Math.abs(a.left - b.left) < 1
}
