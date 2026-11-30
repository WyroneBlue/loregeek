import { describe, expect, it } from 'vitest'
import { nextInCycle } from '#shared/catalog'
import { creditScenesSchema } from '#shared/schemas'
import { mcuTitles } from '~/data/catalog'
import { tooltipPosition } from '~/utils/tooltip'

describe('tooltip placement', () => {
    const tip = { width: 100, height: 24 }
    const viewport = { width: 1280, height: 800 }

    it('sits centred above its button, and below it without room above', () => {
        expect(tooltipPosition({ left: 200, top: 100, width: 44, height: 44 }, tip, viewport)).toEqual({ x: 172, y: 68 })
        expect(tooltipPosition({ left: 200, top: 10, width: 44, height: 44 }, tip, viewport)).toEqual({ x: 172, y: 62 })
    })

    it('never leaves the screen', () => {
        expect(tooltipPosition({ left: 1230, top: 100, width: 44, height: 44 }, tip, viewport).x).toBe(1172)
        expect(tooltipPosition({ left: 0, top: 100, width: 44, height: 44 }, tip, viewport).x).toBe(8)
    })

    it('"start" sits beside the button, on the other side in right-to-left', () => {
        expect(tooltipPosition({ left: 1220, top: 100, width: 44, height: 44 }, tip, viewport, 'start')).toEqual({ x: 1112, y: 110 })
        expect(tooltipPosition({ left: 16, top: 100, width: 44, height: 44 }, tip, viewport, 'start', true)).toEqual({ x: 68, y: 110 })
    })
})

describe('next missed or upcoming title', () => {
    it('goes forward, starts again after the last one, and is null without any', () => {
        expect(nextInCycle([2, 5, 9], 3)).toBe(5)
        expect(nextInCycle([2, 5, 9], 5)).toBe(9)
        expect(nextInCycle([2, 5, 9], 9)).toBe(2)
        expect(nextInCycle([], 4)).toBeNull()
    })
})

describe('credit scenes', () => {
    const of = (slug: string) => mcuTitles.find(title => title.slug === slug)?.credit_scenes

    it('tells "none", "an extra only" and "unknown" apart', () => {
        expect(of('the-incredible-hulk')).toEqual({ scenes: 0 })
        expect(of('avengers-endgame')).toEqual({ scenes: 0, extra: true })
        expect(of('avengers-doomsday')).toBeUndefined()
    })

    it('every released film has data; only series name episodes', () => {
        const films = mcuTitles.filter(title => title.type === 'movie' && title.release_status === 'released')
        expect(films.filter(title => !title.credit_scenes).map(title => title.slug)).toEqual([])
        expect(mcuTitles.filter(title => title.credit_scenes?.episodes && title.type !== 'series')).toEqual([])
    })

    it('holds numbers only, so it can never spoil a scene', () => {
        expect(creditScenesSchema.safeParse({ scenes: 1, description: 'x' }).success).toBe(false)
    })
})
