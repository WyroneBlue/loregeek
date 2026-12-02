import { describe, expect, it } from 'vitest'
import { PANEL_FOLD_DISTANCE_PX, PANEL_FOLD_FLICK_PX_PER_MS, panelFoldOutcome } from '../../app/composables/usePanelFoldDrag'

describe('mobile 3D panel grip (panelFoldOutcome)', () => {
    it('toggles on a tap', () => {
        expect(panelFoldOutcome(false, 2, 0, false)).toBe('collapse')
        expect(panelFoldOutcome(true, -2, 0, false)).toBe('expand')
    })

    it('folds an open panel when dragged down far enough or flicked down', () => {
        expect(panelFoldOutcome(false, PANEL_FOLD_DISTANCE_PX + 1, 0, true)).toBe('collapse')
        expect(panelFoldOutcome(false, 10, PANEL_FOLD_FLICK_PX_PER_MS + 0.1, true)).toBe('collapse')
        expect(panelFoldOutcome(false, PANEL_FOLD_DISTANCE_PX - 1, 0, true)).toBe('stay')
    })

    it('unfolds a folded panel when dragged up far enough or flicked up', () => {
        expect(panelFoldOutcome(true, -PANEL_FOLD_DISTANCE_PX - 1, 0, true)).toBe('expand')
        expect(panelFoldOutcome(true, -10, -PANEL_FOLD_FLICK_PX_PER_MS - 0.1, true)).toBe('expand')
        expect(panelFoldOutcome(true, -PANEL_FOLD_DISTANCE_PX + 1, 0, true)).toBe('stay')
    })

    it('ignores a drag in the direction the panel already is', () => {
        expect(panelFoldOutcome(false, -100, -1, true)).toBe('stay')
        expect(panelFoldOutcome(true, 100, 1, true)).toBe('stay')
    })
})
