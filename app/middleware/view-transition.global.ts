import { VIEW_TRANSITION_WIDE_PX, sharedPosterSlug, viewTransitionHistory, viewTransitionKind, type ViewTransitionInput } from '~/utils/viewTransition'

/**
 * Writes the kind of screen transition for this navigation to
 * <html data-vt="tab|push|pop|fade|travel|travel-back|none"> (POLISH k0Y7sK /
 * FRQTB, travel tuvfg). The plugin plugins/view-transitions.client.ts reads
 * it; motion.css animates it.
 *
 * Travel (title -> location) first waits up to 400 ms for the location
 * screen and its 3D chunk (preloaded on chip hover, focus or touchstart);
 * when they are not there in time, or "Overgang" is "Direct", the
 * navigation falls back to the plain push or crossfade. <html
 * data-travel-mode> and <html data-travel-preset> tell motion.css which
 * departure to play (Quantum shrinks the title page to a point).
 */
export default defineNuxtRouteMiddleware(async (to, from) => {
    if (import.meta.server) return
    const root = document.documentElement
    const { slug: sharedPoster } = useSharedPoster()
    if (from.matched.length === 0) {
        sharedPoster.value = null
        root.dataset.vt = 'none'
        return
    }
    // On a popstate the history entry has already changed: compare positions.
    const position = typeof window.history.state?.position === 'number' ? window.history.state.position as number : null
    const input: ViewTransitionInput = {
        from: from.path,
        to: to.path,
        back: position !== null && position < viewTransitionHistory.position,
        forward: position !== null && position > viewTransitionHistory.position,
        wide: window.innerWidth >= VIEW_TRANSITION_WIDE_PX,
    }
    let kind = viewTransitionKind(input)
    delete root.dataset.travelMode
    delete root.dataset.travelPreset

    if (kind === 'travel' || (kind === 'none' && from.path !== to.path && to.path.startsWith('/location/'))) {
        // Loaded on demand: the catalogue and the travel logic stay out of the entry chunk.
        const travel = await import('~/composables/useLocationTravel')
        if (kind === 'none') travel.planLocationSwitch(to, from)
        else {
            const plan = await travel.planLocationTravel(to, useRouter())
            if (plan) {
                root.dataset.travelMode = plan.mode
                root.dataset.travelPreset = plan.effect
            }
            else kind = viewTransitionKind({ ...input, travel: false })
        }
    }
    else if (kind === 'travel-back') {
        const settings = useSettingsStore()
        const reduced = settings.reducedMotion ?? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
        root.dataset.travelMode = reduced ? 'reduced' : 'back'
    }

    root.dataset.vt = kind
    // Set before the plugin captures the old screen, so the poster on it is named.
    sharedPoster.value = kind === 'none' ? null : sharedPosterSlug(from.path, to.path)
})
