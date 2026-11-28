/**
 * Screen transitions (POLISH k0Y7sK tab switch, FRQTB push/pop).
 * middleware/view-transition.global.ts picks the kind and writes it to
 * <html data-vt>; plugins/view-transitions.client.ts runs the View Transition
 * and assets/css/motion.css animates it.
 */
export type ViewTransitionKind = 'tab' | 'push' | 'pop' | 'fade' | 'none' | 'travel' | 'travel-back'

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
    if (p === '/timeline' || p.startsWith('/title/') || p.startsWith('/location/')) return 'timeline'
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
    /**
     * Title <-> location may travel (design tuvfg). False gives the plain
     * kind, the fallback when the screen is not ready in time.
     */
    travel?: boolean
}

function isLocationPath(path: string): boolean {
    return normalize(path).startsWith('/location/')
}

/**
 * Travel between a title page and a location screen (Beweging 09): `travel`
 * from a title to one of its places (also a history step forward),
 * `travel-back` from a place to a title page. Between two places the screen
 * plays its own switch, so the router does no transition (`none`).
 * Null for every other navigation.
 */
export function travelKind(from: string, to: string): 'travel' | 'travel-back' | 'none' | null {
    const fromPlace = isLocationPath(from)
    const toPlace = isLocationPath(to)
    if (fromPlace && toPlace) return 'none'
    if (toPlace && titleSlugOf(from)) return 'travel'
    if (fromPlace && titleSlugOf(to)) return 'travel-back'
    return null
}

/**
 * Tab switch: crossfade. Going deeper: push; back (history or up to a shallower
 * screen in the same tab): pop. Desktop: always a crossfade. A query-only
 * change (filters, search) does not transition. Title <-> location travels
 * at every width (travelKind).
 */
export function viewTransitionKind({ from, to, back, forward, wide, travel = true }: ViewTransitionInput): ViewTransitionKind {
    if (normalize(from) === normalize(to)) return 'none'
    const travelling = travelKind(from, to)
    if (travelling === 'none' || (travel && travelling)) return travelling
    if (wide) return 'fade'
    if (back) return 'pop'
    if (forward) return 'push'
    const toTab = TAB_ROOTS[normalize(to)]
    if (toTab && tabOf(from) !== toTab) return 'tab'
    if (depth(to) < depth(from)) return 'pop'
    return 'push'
}

/**
 * Lets a page end the running screen transition as soon as its new state is
 * on screen, instead of waiting for Nuxt's page:finish (the 3D timeline
 * resolves that late while its scene loads). Set by the plugin.
 */
export const viewTransitionControl: { ready: () => void } = { ready: () => {} }

/** Vue Router's history position of the current entry, kept by the plugin. */
export const viewTransitionHistory = { position: 0 }

/** View-transition name of the poster that morphs between a list and the title page. */
export const SHARED_POSTER_NAME = 'title-poster'

/** The slug in a /title/<slug> path, or null. */
export function titleSlugOf(path: string): string | null {
    const match = /^\/title\/([^/]+)$/.exec(normalize(path))
    return match ? decodeURIComponent(match[1]!) : null
}

/**
 * The title whose poster morphs in this navigation (shared-element
 * transition): opening a title from the timeline list or from another title
 * page morphs into its poster; going back to the timeline morphs back into
 * that title's row. Other routes keep the plain screen transition.
 */
export function sharedPosterSlug(from: string, to: string): string | null {
    const toSlug = titleSlugOf(to)
    const fromSlug = titleSlugOf(from)
    const isTimeline = (path: string) => normalize(path) === '/timeline'
    if (toSlug && (isTimeline(from) || fromSlug)) return toSlug
    if (fromSlug && isTimeline(to)) return fromSlug
    return null
}
