/**
 * 3D timeline v2 (design/canon-keeper.pen, XCpku / QSnfV, note dcgrh):
 * the camera puts the focused poster at 40% of the viewport height, in the
 * middle of the free zone between the top band and the bottom panel, for all
 * nine layouts. The insets below are the free zones of the design frames.
 */
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { PhaseLabel } from '#shared/schemas'
import { mcuTitles } from '~/data/catalog'
import {
    focusPoint, freeZone, orbitPosition, timelineFocusPose, viewOffsetFor,
    NO_INSETS, TIMELINE_CARD, TIMELINE_FOV, type SceneInsets,
} from '~/utils/sceneFraming'
import { timelinePositions, type Vec3 } from '~/utils/timelineLayout'
import { CARD_SCALES, VIEW3D_SHAPES } from '~/utils/view3d'

interface Viewport { name: string, width: number, height: number, insets: SceneInsets }

const VIEWPORTS: Viewport[] = [
    // Mobile (XCpku): band to 196 px, panel from 521 px, 8 px side margins.
    { name: 'mobile 390x844', width: 390, height: 844, insets: { top: 200, right: 8, bottom: 323, left: 8 } },
    // Desktop (QSnfV, scaled to 1280 wide): band to 176 px, dock 116 px, side panel to 360 px.
    { name: 'desktop 1280x900', width: 1280, height: 900, insets: { top: 180, right: 24, bottom: 132, left: 376 } },
]

const phases = mcuTitles.map(title => (title.phase ?? null) as PhaseLabel | null)

/** Screen position (canvas pixels) of `point` with the camera framing the poster at `target`. */
function project(viewport: Viewport, target: Vec3, point: Vec3, cardScale = 1) {
    const { width, height, insets } = viewport
    const camera = new PerspectiveCamera(TIMELINE_FOV, width / height, 0.1, 500)
    const offset = viewOffsetFor(width, height, focusPoint(width, height, insets))
    camera.setViewOffset(offset.fullWidth, offset.fullHeight, offset.x, offset.y, offset.width, offset.height)
    const pose = timelineFocusPose(target, cardScale, width, height, insets)
    camera.position.fromArray(orbitPosition(pose.center, pose.angleX, pose.angleY, pose.distance))
    camera.lookAt(new Vector3(...pose.center))
    camera.updateMatrixWorld()
    const ndc = new Vector3(...point).project(camera)
    return { x: (ndc.x + 1) / 2 * width, y: (1 - ndc.y) / 2 * height }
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

describe.each(VIEWPORTS)('focused poster at $name', (viewport) => {
    for (const shape of VIEW3D_SHAPES) {
        it(`${shape}: every poster lands at 40% of the height, centred in the free zone`, () => {
            const positions = timelinePositions(shape, phases.length, phases)
            const zone = freeZone(viewport.width, viewport.height, viewport.insets)
            for (const position of positions) {
                const screen = project(viewport, position, position)
                expect(screen.y / viewport.height).toBeCloseTo(0.4, 3)
                expect(screen.x).toBeCloseTo(zone.left + zone.width / 2, 1)
            }
        })
    }

    it('the focused poster (scaled up 1.2x) fits in the free zone for every card size', () => {
        const zone = freeZone(viewport.width, viewport.height, viewport.insets)
        for (const shape of VIEW3D_SHAPES) {
            const position = timelinePositions(shape, phases.length, phases)[10]!
            for (const scale of Object.values(CARD_SCALES)) {
                const half = (TIMELINE_CARD.height * scale * 1.2) / 2
                const top = project(viewport, position, [position[0], position[1] + half, position[2]], scale)
                const bottom = project(viewport, position, [position[0], position[1] - half, position[2]], scale)
                expect(top.y).toBeGreaterThanOrEqual(zone.top)
                expect(bottom.y).toBeLessThanOrEqual(zone.top + zone.height)
            }
        }
    })
})
