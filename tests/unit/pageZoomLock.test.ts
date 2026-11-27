import { describe, expect, it } from 'vitest'
import { isSceneTarget } from '~/composables/usePageZoomLock'

/** Minimal element stand-in: `ancestors` lists the selectors its closest() matches. */
function el(tagName: string, ancestors: string[]): EventTarget {
    return {
        tagName,
        closest: (selector: string) => selector.split(',').map(s => s.trim()).some(s => ancestors.includes(s)) ? {} : null,
    } as unknown as EventTarget
}

describe('usePageZoomLock: which pinches belong to the scene', () => {
    it('takes a pinch that starts on the canvas or the scene layer', () => {
        expect(isSceneTarget(el('CANVAS', []))).toBe(true)
        expect(isSceneTarget(el('SPAN', ['[data-scene-layer]']))).toBe(true)
    })

    it('leaves pinch-zoom to the page over dialogs, sheets and text panels', () => {
        expect(isSceneTarget(el('P', ['dialog']))).toBe(false)
        expect(isSceneTarget(el('P', ['[role="dialog"]']))).toBe(false)
        expect(isSceneTarget(el('P', ['[data-zoomable]', '[data-scene-layer]']))).toBe(false)
        expect(isSceneTarget(el('P', []))).toBe(false)
    })

    it('ignores targets that are not elements', () => {
        expect(isSceneTarget(null)).toBe(false)
        expect(isSceneTarget({} as EventTarget)).toBe(false)
    })
})
