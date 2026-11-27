import { VIEW_TRANSITION_WIDE_PX, sharedPosterSlug, viewTransitionHistory, viewTransitionKind } from '~/utils/viewTransition'

/**
 * Writes the kind of screen transition for this navigation to
 * <html data-vt="tab|push|pop|fade|none"> (POLISH k0Y7sK / FRQTB). The plugin
 * plugins/view-transitions.client.ts reads it; motion.css animates it.
 */
export default defineNuxtRouteMiddleware((to, from) => {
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
    const back = position !== null && position < viewTransitionHistory.position
    const forward = position !== null && position > viewTransitionHistory.position
    root.dataset.vt = viewTransitionKind({
        from: from.path,
        to: to.path,
        back,
        forward,
        wide: window.innerWidth >= VIEW_TRANSITION_WIDE_PX,
    })
    // Set before the plugin captures the old screen, so the poster on it is named.
    sharedPoster.value = root.dataset.vt === 'none' ? null : sharedPosterSlug(from.path, to.path)
})
