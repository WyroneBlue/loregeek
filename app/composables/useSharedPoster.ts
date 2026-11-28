import type { ScreenRect } from '~/types/universe'
import { SHARED_POSTER_NAME } from '~/utils/viewTransition'

/**
 * Shared-element screen transition between a timeline row and the title page
 * (POLISH, poster morph). middleware/view-transition.global.ts sets the slug
 * for the navigation; the one poster on screen for that slug gets the
 * view-transition-name, so the browser morphs it from the old screen to the
 * new one. The plugin clears the slug when the transition has finished.
 */
export function useSharedPoster() {
    const slug = useState<string | null>('shared-poster-slug', () => null)
    /**
     * Where the 3D timeline's focused poster last sat on screen. The poster is
     * WebGL, so an HTML copy at this box stands in for it while it morphs
     * (also on the way back, before the scene has drawn again).
     */
    const sceneRect = useState<ScreenRect | null>('shared-poster-scene-rect', () => null)

    /** Inline style for the poster of `forSlug`: named only while it morphs. */
    function posterStyle(forSlug: string): { viewTransitionName: string } | undefined {
        return slug.value === forSlug ? { viewTransitionName: SHARED_POSTER_NAME } : undefined
    }

    return { slug, sceneRect, posterStyle }
}
