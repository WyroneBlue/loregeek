import { describe, expect, it } from 'vitest'
import {
    fitChips,
    isLocationChipReturn,
    isLocationPath,
    locationChipDomId,
    LOCATION_CHIP_RETURN_KEY,
    readLocationChipReturn,
    rowsNeeded,
    writeLocationChipReturn,
} from '../../app/utils/locationChips'
import { locationAlias } from '../../shared/catalog/locations'

function memory() {
    const data = new Map<string, string>()
    return {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => { data.set(key, value) },
        removeItem: (key: string) => { data.delete(key) },
    }
}

const GAP = 8
const MORE = 90

describe('rowsNeeded', () => {
    it('wraps greedily and counts the gap only between items on one row', () => {
        expect(rowsNeeded([], 300, GAP)).toBe(0)
        expect(rowsNeeded([100, 100], 208, GAP)).toBe(1)
        expect(rowsNeeded([100, 100], 207, GAP)).toBe(2)
        expect(rowsNeeded([100, 100, 100], 208, GAP)).toBe(2)
    })

    it('gives an item wider than the row a row of its own', () => {
        expect(rowsNeeded([50, 400, 50], 300, GAP)).toBe(3)
    })
})

describe('fitChips', () => {
    it('shows every chip when they fit in the rows (no "+N more")', () => {
        expect(fitChips([80, 90, 100], 358, GAP, MORE, 2)).toBe(3)
        // Two full rows exactly.
        expect(fitChips([175, 175, 175, 175], 358, GAP, MORE, 2)).toBe(4)
    })

    it('ends row 2 with the more chip when the chips need a third row', () => {
        // Row width 300: [100,100,84] per row; with the more chip (90) row 2 holds 100+100+90 = 306 > 300.
        const widths = [100, 100, 84, 100, 100, 84, 100]
        expect(rowsNeeded(widths, 300, GAP)).toBe(3)
        const visible = fitChips(widths, 300, GAP, MORE, 2)
        expect(visible).toBe(4)
        expect(rowsNeeded([...widths.slice(0, visible), MORE], 300, GAP)).toBeLessThanOrEqual(2)
        expect(rowsNeeded([...widths.slice(0, visible + 1), MORE], 300, GAP)).toBeGreaterThan(2)
    })

    it('follows the row width, not the chip count (Infinity War: 10 chips)', () => {
        // Roughly the measured chip widths of Avengers: Infinity War in nl.
        const widths = [72, 96, 56, 70, 86, 70, 136, 130, 128, 160]
        const mobile = fitChips(widths, 358, GAP, MORE, 2)
        expect(mobile).toBeLessThan(widths.length)
        expect(mobile).toBeGreaterThan(0)
        expect(fitChips(widths, 704, GAP, MORE, 2)).toBe(widths.length)
    })

    it('shows all chips before the first measurement', () => {
        expect(fitChips([100, 100, 100], 0, GAP, MORE, 2)).toBe(3)
        expect(fitChips([], 300, GAP, MORE, 2)).toBe(0)
    })

    it('respects maxRows', () => {
        const widths = [100, 100, 100, 100, 100, 100]
        expect(fitChips(widths, 208, GAP, MORE, 3)).toBe(widths.length)
        expect(fitChips(widths, 208, GAP, MORE, 1)).toBe(1)
        expect(fitChips(widths, 208, GAP, MORE, 2)).toBe(3)
    })

    it('returns 0 when even the more chip alone fills the rows', () => {
        expect(fitChips([300, 300, 300], 100, GAP, 100, 1)).toBe(0)
    })
})

describe('chip return target', () => {
    it('uses the route key in the DOM id, so a locked place keeps its id out of the DOM', () => {
        const alias = locationAlias('the-void')
        expect(locationChipDomId(alias)).toBe(`location-chip-${alias}`)
        expect(locationChipDomId(alias)).not.toMatch(/void/)
    })

    it('round-trips through session storage and clears', () => {
        const storage = memory()
        expect(readLocationChipReturn(storage)).toBeNull()
        writeLocationChipReturn(storage, { slug: 'thor', key: 'asgard', scroll: 412.4, expanded: true })
        expect(readLocationChipReturn(storage)).toEqual({ slug: 'thor', key: 'asgard', scroll: 412, expanded: true })
        writeLocationChipReturn(storage, null)
        expect(storage.getItem(LOCATION_CHIP_RETURN_KEY)).toBeNull()
    })

    it('ignores broken values and blocked storage', () => {
        const storage = memory()
        storage.setItem(LOCATION_CHIP_RETURN_KEY, '{nope')
        expect(readLocationChipReturn(storage)).toBeNull()
        storage.setItem(LOCATION_CHIP_RETURN_KEY, JSON.stringify({ slug: 'thor', key: 'asgard', scroll: -5 }))
        expect(readLocationChipReturn(storage)).toEqual({ slug: 'thor', key: 'asgard', scroll: 0, expanded: false })
        expect(readLocationChipReturn(null)).toBeNull()
        expect(() => writeLocationChipReturn(null, null)).not.toThrow()
    })

    it('only counts as a return when coming from the location screen to the same title', () => {
        const entry = { slug: 'thor', key: 'asgard', scroll: 0, expanded: false }
        expect(isLocationPath('/location/asgard?from=thor')).toBe(true)
        expect(isLocationPath('/timeline')).toBe(false)
        expect(isLocationPath(undefined)).toBe(false)
        expect(isLocationChipReturn(entry, 'thor', '/location/asgard')).toBe(true)
        expect(isLocationChipReturn(entry, 'loki', '/location/asgard')).toBe(false)
        expect(isLocationChipReturn(entry, 'thor', '/timeline')).toBe(false)
        expect(isLocationChipReturn(null, 'thor', '/location/asgard')).toBe(false)
    })
})
