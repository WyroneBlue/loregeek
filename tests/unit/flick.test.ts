/**
 * Swipe and wheel input of the 3D timeline (3D settings v3): which touch
 * gestures count as a flick, and wheel deltas in pixels whatever the device
 * reports (deltaMode lines and pages).
 */
import { describe, expect, it } from 'vitest'
import { FLICK_MAX_MS, FLICK_MIN_DX, flickDirection } from '~/utils/flick'
import { wheelPixels } from '~/composables/usePointerGesture'

describe('flickDirection', () => {
    it('a quick sideways touch flick has a physical direction', () => {
        expect(flickDirection(-80, 10, 150, 'touch')).toBe('left')
        expect(flickDirection(80, -10, 150, 'touch')).toBe('right')
    })

    it('needs at least 48 px sideways', () => {
        expect(FLICK_MIN_DX).toBe(48)
        expect(flickDirection(-48, 0, 100, 'touch')).toBe('left')
        expect(flickDirection(-47, 0, 100, 'touch')).toBeNull()
    })

    it('must be clearly horizontal (|dx| > 1.5 |dy|)', () => {
        expect(flickDirection(90, 59, 100, 'touch')).toBe('right')
        expect(flickDirection(90, 60, 100, 'touch')).toBeNull()
        expect(flickDirection(20, 200, 100, 'touch')).toBeNull()
    })

    it('must be quick: a slow drag keeps rotating', () => {
        expect(FLICK_MAX_MS).toBe(300)
        expect(flickDirection(-100, 0, 300, 'touch')).toBe('left')
        expect(flickDirection(-100, 0, 301, 'touch')).toBeNull()
    })

    it('only touch flicks; mouse and pen have the wheel and arrow keys', () => {
        expect(flickDirection(-100, 0, 100, 'mouse')).toBeNull()
        expect(flickDirection(-100, 0, 100, 'pen')).toBeNull()
    })

    it('ignores broken input', () => {
        expect(flickDirection(Number.NaN, 0, 100, 'touch')).toBeNull()
        expect(flickDirection(-100, 0, -5, 'touch')).toBeNull()
    })
})

describe('wheelPixels', () => {
    it('keeps pixel deltas and converts lines and pages, never flipping the sign', () => {
        expect(wheelPixels(53, 0, 800)).toBe(53)
        expect(wheelPixels(3, 1, 800)).toBe(48)
        expect(wheelPixels(-1, 1, 800)).toBe(-16)
        expect(wheelPixels(1, 2, 800)).toBe(800)
    })
})
