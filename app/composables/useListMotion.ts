/** More than this many rows changing at once (filter, mark all, import) shows directly. */
export const LIST_BULK_LIMIT = 2

type ListMotionKind = 'enter' | 'leave'

interface PendingRow {
    el: HTMLElement
    done: () => void
    kind: ListMotionKind
    skip: boolean
}

function cssToken(name: string, fallback: string): string {
    if (typeof document === 'undefined') return fallback
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

function durationMs(name: string, fallback: number): number {
    const raw = cssToken(name, `${fallback}ms`)
    const value = Number.parseFloat(raw)
    if (Number.isNaN(value)) return fallback
    return raw.endsWith('ms') ? value : value * 1000
}

/**
 * Duration and easing of the list motion (grow open 250 ms ease-out, collapse
 * 200 ms ease-in; 1 ms with reduced motion), for a block that grows or
 * collapses in place as a whole (the Locations chips).
 */
export function listMotionTiming(kind: ListMotionKind): { duration: number, easing: string } {
    return kind === 'enter'
        ? { duration: durationMs('--lg-dur-list-in', 250), easing: cssToken('--lg-ease-out', 'ease-out') }
        : { duration: durationMs('--lg-dur-list-out', 200), easing: cssToken('--lg-ease-in', 'ease-in') }
}

/** Pure bulk rule, shared with the unit tests. */
export function listChangeAnimates(changedRows: number): boolean {
    return changedRows > 0 && changedRows <= LIST_BULK_LIMIT
}

/**
 * JS hooks for <TransitionGroup :css="false" v-bind="listMotion">: a row that
 * is inserted grows open (height + opacity, 250 ms ease-out) and a removed row
 * fades and collapses (200 ms ease-in), so the rows below slide along
 * (POLISH HL78e). When more than two rows change in one update nothing
 * animates. Durations come from the --lg-dur-list-* tokens, so reduced motion
 * is 1 ms. The list container must stay mounted when empty, so the first row
 * animates too: hide it with `empty:hidden` (not v-show), which also keeps it
 * visible while the last row collapses.
 *
 * `suppress()` skips the very next update (filter or mode changes);
 * `enabled` turns the motion off entirely.
 */
export function useListMotion(options: { enabled?: () => boolean } = {}) {
    let pending: PendingRow[] = []
    let suppressed = false

    function animate({ el, done, kind }: PendingRow) {
        if (!el.isConnected || typeof el.animate !== 'function') return done()
        const style = getComputedStyle(el)
        const height = el.getBoundingClientRect().height
        const parent = el.parentElement
        const gap = parent ? Number.parseFloat(getComputedStyle(parent).rowGap) || 0 : 0
        const hasSiblings = !!parent && parent.children.length > 1
        // The gap next to the row goes with it: after it, or before it for the last row.
        const gapSide = el.nextElementSibling ? 'marginBottom' : 'marginTop'
        // min-height (rows with a 44px touch target) would keep the row open.
        const open: Keyframe = { height: `${height}px`, minHeight: '0px', paddingTop: style.paddingTop, paddingBottom: style.paddingBottom, opacity: 1 }
        const shut: Keyframe = { height: '0px', minHeight: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0 }
        if (gap > 0 && hasSiblings) {
            open[gapSide] = '0px'
            shut[gapSide] = `${-gap}px`
        }
        const enter = kind === 'enter'
        const previousOverflow = el.style.overflow
        el.style.overflow = 'hidden'
        const animation = el.animate(enter ? [shut, open] : [open, shut], {
            duration: enter ? durationMs('--lg-dur-list-in', 250) : durationMs('--lg-dur-list-out', 200),
            easing: enter ? cssToken('--lg-ease-out', 'ease-out') : cssToken('--lg-ease-in', 'ease-in'),
            fill: enter ? 'none' : 'forwards',
        })
        const finish = () => {
            el.style.overflow = previousOverflow
            done()
        }
        animation.onfinish = finish
        animation.oncancel = finish
    }

    function flush() {
        const rows = pending
        pending = []
        const run = listChangeAnimates(rows.length)
        for (const row of rows) {
            if (run && !row.skip) animate(row)
            else row.done()
        }
    }

    function queue(el: Element, done: () => void, kind: ListMotionKind) {
        const skip = suppressed || options.enabled?.() === false
        pending.push({ el: el as HTMLElement, done, kind, skip })
        // Rows of one update are inserted/removed in one synchronous patch:
        // decide for the whole batch once it is done, before the next paint.
        if (pending.length === 1) queueMicrotask(flush)
    }

    /** Skips the motion for the update that follows (filter or mode change). */
    function suppress() {
        suppressed = true
        setTimeout(() => {
            suppressed = false
        }, 0)
    }

    const hooks = {
        onEnter: (el: Element, done: () => void) => queue(el, done, 'enter'),
        onLeave: (el: Element, done: () => void) => queue(el, done, 'leave'),
    }

    return { hooks, suppress }
}
