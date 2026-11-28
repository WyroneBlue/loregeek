import type { KeyValueStorage } from './storage'

/**
 * The Locations block on the title page (design fxqS9, rules uTVdg): at most
 * two rows of chips; when they do not all fit, row 2 ends with "+N more".
 * Pure helpers; LocationsBlock measures the chips and the row.
 */

/**
 * Rows a wrapping line of items needs (flex-wrap, greedy). An item wider than
 * the row takes a row of its own.
 */
export function rowsNeeded(widths: readonly number[], rowWidth: number, gap: number): number {
    let rows = 0
    let line = 0
    for (const width of widths) {
        if (rows === 0 || line + gap + width > rowWidth) {
            rows++
            line = width
        }
        else {
            line += gap + width
        }
    }
    return rows
}

/**
 * How many chips show before the "+N more" chip: all of them when they fit in
 * `maxRows`, else the most that still leave room for the more chip at the end
 * of the last row. Unmeasured (a row width of 0 or no widths) shows all, so
 * nothing is hidden before the first measurement.
 */
export function fitChips(widths: readonly number[], rowWidth: number, gap: number, moreWidth: number, maxRows: number): number {
    const total = widths.length
    if (rowWidth <= 0 || total === 0) return total
    if (rowsNeeded(widths, rowWidth, gap) <= maxRows) return total
    for (let visible = total - 1; visible > 0; visible--) {
        if (rowsNeeded([...widths.slice(0, visible), moreWidth], rowWidth, gap) <= maxRows) return visible
    }
    return 0
}

/** DOM id of a chip: the route key, so a locked place never puts its id in the DOM. */
export function locationChipDomId(key: string): string {
    return `location-chip-${key}`
}

/**
 * The chip a viewer left the title page through, kept per browser tab, so
 * Back from the location screen (history back or a push) can put focus on it
 * and restore the scroll position.
 */
export const LOCATION_CHIP_RETURN_KEY = 'loregeek:location-chip-return'

export interface LocationChipReturn {
    slug: string
    /** Route key of the chip (the alias for a locked place). */
    key: string
    /** window.scrollY when the chip was opened. */
    scroll: number
    /** The block was expanded ("Show less" visible). */
    expanded: boolean
}

export function readLocationChipReturn(storage: KeyValueStorage | null): LocationChipReturn | null {
    try {
        const raw = JSON.parse(storage?.getItem(LOCATION_CHIP_RETURN_KEY) ?? 'null') as Partial<LocationChipReturn> | null
        if (!raw || typeof raw !== 'object' || typeof raw.slug !== 'string' || typeof raw.key !== 'string') return null
        const scroll = typeof raw.scroll === 'number' && Number.isFinite(raw.scroll) && raw.scroll > 0 ? Math.round(raw.scroll) : 0
        return { slug: raw.slug, key: raw.key, scroll, expanded: raw.expanded === true }
    }
    catch {
        return null
    }
}

export function writeLocationChipReturn(storage: KeyValueStorage | null, value: LocationChipReturn | null): void {
    try {
        if (value) storage?.setItem(LOCATION_CHIP_RETURN_KEY, JSON.stringify(value))
        else storage?.removeItem(LOCATION_CHIP_RETURN_KEY)
    }
    catch {
        // Storage full or blocked: the return focus is a convenience, never an error.
    }
}

/** True for a path of the location screen (/location/<key>, with or without a query). */
export function isLocationPath(path: unknown): boolean {
    return typeof path === 'string' && path.startsWith('/location/')
}

/**
 * The title page is entered from the location screen and a chip of this
 * title was the way out: restore focus and scroll instead of scrolling to the top.
 */
export function isLocationChipReturn(entry: LocationChipReturn | null, slug: string, fromPath: unknown): boolean {
    return entry !== null && entry.slug === slug && isLocationPath(fromPath)
}
