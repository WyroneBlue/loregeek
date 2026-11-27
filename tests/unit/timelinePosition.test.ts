import { describe, expect, it } from 'vitest'
import { readTimelinePosition, rememberedIndex, TIMELINE_POSITION_KEY, writeTimelinePosition } from '../../app/utils/timelinePosition'

function memory() {
    const data = new Map<string, string>()
    return {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => { data.set(key, value) },
        removeItem: (key: string) => { data.delete(key) },
    }
}

describe('timeline position (per tab)', () => {
    it('starts empty and keeps both fields across partial writes', () => {
        const storage = memory()
        expect(readTimelinePosition(storage)).toEqual({ listScroll: 0, focusedSlug: null })
        writeTimelinePosition(storage, { listScroll: 1234.6 })
        writeTimelinePosition(storage, { focusedSlug: 'thor' })
        expect(readTimelinePosition(storage)).toEqual({ listScroll: 1235, focusedSlug: 'thor' })
    })

    it('ignores broken or hostile values', () => {
        const storage = memory()
        storage.setItem(TIMELINE_POSITION_KEY, '{nope')
        expect(readTimelinePosition(storage)).toEqual({ listScroll: 0, focusedSlug: null })
        storage.setItem(TIMELINE_POSITION_KEY, JSON.stringify({ listScroll: -5, focusedSlug: 42 }))
        expect(readTimelinePosition(storage)).toEqual({ listScroll: 0, focusedSlug: null })
        expect(readTimelinePosition(null)).toEqual({ listScroll: 0, focusedSlug: null })
    })

    it('opens 3D at the remembered title only while it is listed', () => {
        const slugs = ['iron-man', 'thor', 'loki']
        expect(rememberedIndex(slugs, 'thor', 0)).toBe(1)
        expect(rememberedIndex(slugs, 'ant-man', 2)).toBe(2)
        expect(rememberedIndex(slugs, null, 0)).toBe(0)
    })
})
