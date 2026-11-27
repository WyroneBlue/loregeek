/**
 * 3D timeline v2 (design/canon-keeper.pen, XCpku / QSnfV, note dcgrh):
 * the camera puts the focused poster at the centre of the free zone between
 * the top band, the bottom panel or dock and the desktop side panel, for all
 * nine layouts and at every zoom level (dolly towards the poster). The other
 * scenes keep the design height (focusPoint, 40%). The insets below are the
 * free zones of the design frames.
 */
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { PhaseLabel } from '#shared/schemas'
import { mcuTitles } from '~/data/catalog'
import {
    clampDollyFactor, dollyToward, focusPoint, freeZone, orbitPosition, timelineFocusMinDistance,
    timelineFocusPose, viewOffsetFor, zoneCentre,
    NO_INSETS, TIMELINE_CARD, TIMELINE_FOV, type SceneInsets,
} from '~/utils/sceneFraming'
import { timelinePositions, type Vec3 } from '~/utils/timelineLayout'
import { VIEW3D_SHAPES } from '~/utils/view3d'

/** Poster scales to check: card size is fixed at 1 since 3D settings v3; 1.25 keeps headroom for the old large size. */
const CARD_SCALES = [0.8, 1, 1.25]

interface Viewport { name: string, width: number, height: number, insets: SceneInsets }

const VIEWPORTS: Viewport[] = [
    // Mobile (XCpku): band to 196 px, panel from 521 px, 8 px side margins.
    { name: 'mobile 390x844', width: 390, height: 844, insets: { top: 200, right: 8, bottom: 323, left: 8 } },
    // Desktop (QSnfV, scaled to 1280 wide): band to 176 px, dock 116 px, side panel to 360 px.
    { name: 'desktop 1280x900', width: 1280, height: 900, insets: { top: 180, right: 24, bottom: 132, left: 376 } },
]

const phases = mcuTitles.map(title => (title.phase ?? null) as PhaseLabel | null)

interface Rig { center: Vec3, angleX: number, angleY: number, distance: number }

/** Screen position (canvas pixels) of `point` for a camera rig, framed like UniverseScene (zone centre). */
function projectFrom(viewport: Viewport, rig: Rig, point: Vec3) {
    const { width, height, insets } = viewport
    const camera = new PerspectiveCamera(TIMELINE_FOV, width / height, 0.1, 500)
    const offset = viewOffsetFor(width, height, zoneCentre(width, height, insets))
    camera.setViewOffset(offset.fullWidth, offset.fullHeight, offset.x, offset.y, offset.width, offset.height)
    camera.position.fromArray(orbitPosition(rig.center, rig.angleX, rig.angleY, rig.distance))
    camera.lookAt(new Vector3(...rig.center))
    camera.updateMatrixWorld()
    const ndc = new Vector3(...point).project(camera)
    return { x: (ndc.x + 1) / 2 * width, y: (1 - ndc.y) / 2 * height }
}

/** Screen position (canvas pixels) of `point` with the camera framing the poster at `target`. */
function project(viewport: Viewport, target: Vec3, point: Vec3, cardScale = 1) {
    const pose = timelineFocusPose(target, cardScale, viewport.width, viewport.height, viewport.insets)
    return projectFrom(viewport, pose, point)
}

/** The rig after a dolly towards `point`. */
function dolly(rig: Rig, point: Vec3, factor: number): Rig {
    const next = dollyToward(rig.center, rig.distance, point, factor)
    return { ...rig, center: next.center, distance: next.distance }
}

describe('focusPoint', () => {
    it('is 40% of the height in the design frames (338 px mobile, 360 px desktop)', () => {
        expect(focusPoint(390, 844, VIEWPORTS[0]!.insets).y).toBeCloseTo(337.6, 1)
        expect(focusPoint(1440, 900, { top: 180, right: 24, bottom: 132, left: 376 }).y).toBeCloseTo(360, 1)
    })

    it('is centred horizontally in the free zone', () => {
        expect(focusPoint(390, 844, VIEWPORTS[0]!.insets).x).toBe(195)
        // Desktop frame: free zone 376..1416, focused poster centred at 896.
        expect(focusPoint(1440, 900, { top: 180, right: 24, bottom: 132, left: 376 }).x).toBe(896)
    })

    it('without insets (focus mode) it is still 40% high and centred', () => {
        expect(focusPoint(390, 844, NO_INSETS)).toEqual({ x: 195, y: 337.6 })
    })

    it('stays inside the free zone on a short landscape screen', () => {
        const insets = { top: 200, right: 0, bottom: 150, left: 0 }
        const point = focusPoint(844, 390, insets)
        const zone = freeZone(844, 390, insets)
        expect(point.y).toBeGreaterThanOrEqual(zone.top)
        expect(point.y).toBeLessThanOrEqual(zone.top + zone.height)
    })
})

describe('zoneCentre', () => {
    it('is the middle of the free zone in the design frames', () => {
        // Mobile: band to 200 px, panel from 521 px: 360.5 px (43% of 844), centred.
        expect(zoneCentre(390, 844, VIEWPORTS[0]!.insets)).toEqual({ x: 195, y: 360.5 })
        // Desktop: right of the side panel (376..1256), between the band (180) and the dock (768).
        expect(zoneCentre(1280, 900, VIEWPORTS[1]!.insets)).toEqual({ x: 816, y: 474 })
        expect(zoneCentre(1440, 900, { top: 180, right: 24, bottom: 132, left: 376 })).toEqual({ x: 896, y: 474 })
    })

    it('is the middle of the canvas without insets (focus mode)', () => {
        expect(zoneCentre(390, 844, NO_INSETS)).toEqual({ x: 195, y: 422 })
    })

    it('stays inside the canvas when the HTML covers almost everything', () => {
        const point = zoneCentre(844, 390, { top: 300, right: 0, bottom: 200, left: 700 })
        expect(point.x).toBeGreaterThan(0)
        expect(point.x).toBeLessThan(844)
        expect(point.y).toBeGreaterThan(0)
        expect(point.y).toBeLessThan(390)
    })
})

describe('clampDollyFactor', () => {
    const limits = { distance: 10, min: 4, max: 60 }

    it('passes a factor inside the limits through', () => {
        expect(clampDollyFactor(0.75, limits)).toBe(0.75)
        expect(clampDollyFactor(1.33, limits)).toBe(1.33)
    })

    it('stops at the rig limits', () => {
        expect(clampDollyFactor(0.1, limits)).toBeCloseTo(0.4)
        expect(clampDollyFactor(10, limits)).toBeCloseTo(6)
    })

    it('keeps the camera at least pointMin from the point it zooms towards', () => {
        expect(clampDollyFactor(0.5, { ...limits, pointDistance: 12, pointMin: 9 })).toBeCloseTo(0.75)
    })

    it('never turns a zoom in into a zoom out (or back)', () => {
        expect(clampDollyFactor(0.75, { ...limits, pointDistance: 5, pointMin: 9 })).toBe(1)
        expect(clampDollyFactor(1.33, { ...limits, distance: 70 })).toBe(1)
        expect(clampDollyFactor(Number.NaN, limits)).toBe(1)
    })
})

describe.each(VIEWPORTS)('focused poster at $name', (viewport) => {
    const zone = freeZone(viewport.width, viewport.height, viewport.insets)
    const centre = zoneCentre(viewport.width, viewport.height, viewport.insets)

    for (const shape of VIEW3D_SHAPES) {
        it(`${shape}: every poster lands at the centre of the free zone`, () => {
            const positions = timelinePositions(shape, phases.length, phases)
            for (const position of positions) {
                const screen = project(viewport, position, position)
                expect(screen.y).toBeCloseTo(centre.y, 1)
                expect(screen.x).toBeCloseTo(zone.left + zone.width / 2, 1)
            }
        })

        it(`${shape}: zooming in and out (dolly) keeps the focused poster at the centre`, () => {
            const positions = timelinePositions(shape, phases.length, phases)
            for (const position of [positions[0]!, positions[10]!, positions.at(-1)!]) {
                let rig: Rig = timelineFocusPose(position, 1, viewport.width, viewport.height, viewport.insets)
                for (const factor of [0.75, 0.75, 0.75, 1.33, 1.33, 1.33]) {
                    rig = dolly(rig, position, factor)
                    const screen = projectFrom(viewport, rig, position)
                    expect(screen.x).toBeCloseTo(centre.x, 1)
                    expect(screen.y).toBeCloseTo(centre.y, 1)
                }
            }
        })
    }

    it('a dolly towards a point off the focus point keeps it where it is on screen (overview, Vrij)', () => {
        const positions = timelinePositions('spiral', phases.length, phases)
        const overview: Rig = { center: [0, 0, 0], angleX: 0.4, angleY: 0.28, distance: 45 }
        for (const point of [positions[3]!, positions[20]!, [2, -1, 4] as Vec3]) {
            const before = projectFrom(viewport, overview, point)
            let rig = overview
            for (const factor of [0.75, 0.6, 1.33]) {
                rig = dolly(rig, point, factor)
                const after = projectFrom(viewport, rig, point)
                expect(after.x).toBeCloseTo(before.x, 1)
                expect(after.y).toBeCloseTo(before.y, 1)
            }
        }
    })

    it('at the closest zoom the focused poster (1.2x) just fits in the free zone', () => {
        const position = timelinePositions('helix', phases.length, phases)[10]!
        for (const scale of CARD_SCALES) {
            const pose = timelineFocusPose(position, scale, viewport.width, viewport.height, viewport.insets)
            const min = timelineFocusMinDistance(scale, viewport.width, viewport.height, viewport.insets)
            expect(min).toBeLessThan(pose.distance)
            const rig: Rig = { ...pose, distance: min }
            const half = (TIMELINE_CARD.height * scale * 1.2) / 2
            const top = projectFrom(viewport, rig, [position[0], position[1] + half, position[2]])
            const bottom = projectFrom(viewport, rig, [position[0], position[1] - half, position[2]])
            expect(top.y).toBeGreaterThanOrEqual(zone.top - 1)
            expect(bottom.y).toBeLessThanOrEqual(zone.top + zone.height + 1)
            // The limit is not needlessly far away: the poster nearly fills the zone.
            expect(bottom.y - top.y).toBeGreaterThan(zone.height * 0.85)
        }
    })

    it('the focused poster (scaled up 1.2x) fits in the free zone for every card size', () => {
        const zone = freeZone(viewport.width, viewport.height, viewport.insets)
        for (const shape of VIEW3D_SHAPES) {
            const position = timelinePositions(shape, phases.length, phases)[10]!
            for (const scale of CARD_SCALES) {
                const half = (TIMELINE_CARD.height * scale * 1.2) / 2
                const top = project(viewport, position, [position[0], position[1] + half, position[2]], scale)
                const bottom = project(viewport, position, [position[0], position[1] - half, position[2]], scale)
                expect(top.y).toBeGreaterThanOrEqual(zone.top)
                expect(bottom.y).toBeLessThanOrEqual(zone.top + zone.height)
            }
        }
    })
})
