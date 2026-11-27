/**
 * Screen transitions (POLISH k0Y7sK tab switch, FRQTB push/pop).
 * middleware/view-transition.global.ts picks the kind and writes it to
 * <html data-vt>; plugins/view-transitions.client.ts runs the View Transition
 * and assets/css/motion.css animates it.
 */
export type ViewTransitionKind = 'tab' | 'push' | 'pop' | 'fade' | 'none'

/** From this width (desktop, 75rem) every route change is a crossfade. */
export const VIEW_TRANSITION_WIDE_PX = 1200

type Tab = 'home' | 'timeline' | 'explore' | 'profile'

const TAB_ROOTS: Readonly<Record<string, Tab>> = {
    '/': 'home',
    '/timeline': 'timeline',
    '/explore': 'explore',
    '/profile': 'profile',
}

function normalize(path: string): string {
    return path.replace(/\/+$/, '') || '/'
}

/** The bottom-nav tab a path belongs to (same rules as useNavTabs). */
export function tabOf(path: string): Tab | null {
    const p = normalize(path)
    if (p === '/') return 'home'
    if (p === '/timeline' || p.startsWith('/title/')) return 'timeline'
    if (p === '/explore' || p.startsWith('/explore/')) return 'explore'
    if (p === '/profile' || p.startsWith('/profile/')) return 'profile'
    return null
}

function depth(path: string): number {
    return normalize(path).split('/').filter(Boolean).length
}

export interface ViewTransitionInput {
    from: string
    to: string
    /** History moved back (popstate to an earlier entry). */
    back: boolean
    /** History moved forward (popstate to a later entry). */
    forward: boolean
    /** Viewport is desktop-wide. */
    wide: boolean
}

/**
 * Tab switch: crossfade. Going deeper: push; back (history or up to a shallower
 * screen in the same tab): pop. Desktop: always a crossfade. A query-only
 * change (filters, search) does not transition.
 */
export function viewTransitionKind({ from, to, back, forward, wide }: ViewTransitionInput): ViewTransitionKind {
    if (normalize(from) === normalize(to)) return 'none'
    if (wide) return 'fade'
    if (back) return 'pop'
    if (forward) return 'push'
    const toTab = TAB_ROOTS[normalize(to)]
    if (toTab && tabOf(from) !== toTab) return 'tab'
    if (depth(to) < depth(from)) return 'pop'
    return 'push'
}

/** Vue Router's history position of the current entry, kept by the plugin. */
export const viewTransitionHistory = { position: 0 }
