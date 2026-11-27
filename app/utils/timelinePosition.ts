import type { KeyValueStorage } from './storage'

/**
 * Where the user was on /timeline, kept per browser tab (sessionStorage), so
 * coming back from a title page, switching tabs or reloading lands on the same
 * spot: the scroll position of the list and the focused title of the 3D view.
 * A new tab starts fresh at "Hier ben je".
 */
export const TIMELINE_POSITION_KEY = 'loregeek:timeline-position'

export interface TimelinePosition {
    /** window.scrollY of the list view. */
    listScroll: number
    /** Slug of the focused title in the 3D view. */
    focusedSlug: string | null
}

const EMPTY: TimelinePosition = { listScroll: 0, focusedSlug: null }

export function getSessionStorage(): KeyValueStorage | null {
    try {
        return (globalThis as { sessionStorage?: KeyValueStorage }).sessionStorage ?? null
    }
    catch {
        return null
    }
}

export function readTimelinePosition(storage: KeyValueStorage | null): TimelinePosition {
    try {
        const raw = JSON.parse(storage?.getItem(TIMELINE_POSITION_KEY) ?? 'null') as Partial<TimelinePosition> | null
        if (!raw || typeof raw !== 'object') return { ...EMPTY }
        return {
            listScroll: typeof raw.listScroll === 'number' && Number.isFinite(raw.listScroll) && raw.listScroll > 0 ? Math.round(raw.listScroll) : 0,
            focusedSlug: typeof raw.focusedSlug === 'string' && raw.focusedSlug.length > 0 ? raw.focusedSlug : null,
        }
    }
    catch {
        return { ...EMPTY }
    }
}

export function writeTimelinePosition(storage: KeyValueStorage | null, patch: Partial<TimelinePosition>): void {
    try {
        storage?.setItem(TIMELINE_POSITION_KEY, JSON.stringify({ ...readTimelinePosition(storage), ...patch }))
    }
    catch {
        // Storage full or blocked: the position is a convenience, never an error.
    }
}

/** The index the 3D view opens at: the remembered title when it is still listed, else `fallback`. */
export function rememberedIndex(slugs: readonly string[], focusedSlug: string | null, fallback: number): number {
    const index = focusedSlug ? slugs.indexOf(focusedSlug) : -1
    return index >= 0 ? index : fallback
}
