import { describe, expect, it } from 'vitest'
import { HOLD_SLOP_PX, HOLD_TO_ROTATE_MS, SCROLL_STEP_PX, scrollSteps, touchIntent } from '../../app/utils/touchIntent'
import { timelinePositions } from '../../app/utils/timelineLayout'
import { DEFAULT_VIEW3D_SETTINGS, parseView3dSettings, sceneControls } from '../../app/utils/view3d'

describe('3D timeline touch: scroll versus hold-to-rotate', () => {
    it('stays pending while the finger is still and the hold is short', () => {
        expect(touchIntent(0, 0, 0)).toBe('pending')
        expect(touchIntent(HOLD_SLOP_PX - 1, 0, HOLD_TO_ROTATE_MS - 1)).toBe('pending')
    })

    it('rotates after holding still long enough', () => {
        expect(touchIntent(2, 2, HOLD_TO_ROTATE_MS)).toBe('rotate')
    })

    it('scrolls as soon as the finger moves before the hold ends, in any direction', () => {
        expect(touchIntent(HOLD_SLOP_PX + 1, 0, 50)).toBe('scroll')
        expect(touchIntent(0, -(HOLD_SLOP_PX + 1), 50)).toBe('scroll')
    })

    it('turns horizontal travel into whole title steps, leftwards positive', () => {
        expect(scrollSteps(-SCROLL_STEP_PX)).toEqual({ steps: 1, rest: 0 })
        expect(scrollSteps(-2.5 * SCROLL_STEP_PX)).toEqual({ steps: 2, rest: -0.5 * SCROLL_STEP_PX })
        expect(scrollSteps(SCROLL_STEP_PX + 4)).toEqual({ steps: -1, rest: 4 })
        expect(scrollSteps(SCROLL_STEP_PX - 1).steps).toBe(0)
    })
})

describe('3D timeline "Vorm spiegelen"', () => {
    it('is off by default and reads only booleans', () => {
        expect(DEFAULT_VIEW3D_SETTINGS.mirrorLayout).toBe(false)
        expect(parseView3dSettings({ mirrorLayout: true }).mirrorLayout).toBe(true)
        expect(parseView3dSettings({ mirrorLayout: 'yes' }).mirrorLayout).toBe(false)
    })

    it('mirrors every layout left to right', () => {
        const plain = timelinePositions('ring', 12)
        const mirrored = timelinePositions('ring', 12, [], true)
        mirrored.forEach(([x, y, z], i) => {
            expect(x).toBeCloseTo(-plain[i]![0])
            expect(y).toBe(plain[i]![1])
            expect(z).toBe(plain[i]![2])
        })
    })

    it('flips the swipe step with a mirrored layout, never the wheel', () => {
        const mirrored = sceneControls({ ...DEFAULT_VIEW3D_SETTINGS, mirrorLayout: true })
        expect(mirrored.swipeStep).toBe(-1)
        expect(mirrored.wheelStep).toBe(1)
        expect(sceneControls({ ...DEFAULT_VIEW3D_SETTINGS, mirrorLayout: true, swipeForward: 'right' }).swipeStep).toBe(1)
    })
})
