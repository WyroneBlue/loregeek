import { sharedPosterSlug, viewTransitionControl, viewTransitionHistory } from '~/utils/viewTransition'

/** A page that has not finished by then shows without waiting any longer. */
const MAX_WAIT_MS = 1500

/**
 * Runs route changes inside document.startViewTransition() (POLISH k0Y7sK,
 * FRQTB). The kind comes from <html data-vt> (middleware/view-transition.global.ts);
 * the animation lives in assets/css/motion.css, with every duration from the
 * motion tokens (1 ms with reduced motion). Browsers without the API switch
 * screens directly.
 *
 * No transition while a native <dialog> is open (it would be frozen into the
 * snapshot) or when a WebGL canvas is on either side (3D timeline and Explore
 * scenes), so those never stall or flash. One exception: between the 3D
 * timeline and a title page, where the selected title's poster morphs
 * (useSharedPoster) and the scene simply fades with the screen.
 *
 * Travel exception (tuvfg): `travel` and `travel-back` always run, also with a
 * canvas on the location side. The View Transition only covers the title
 * page going out (about 250 ms) or coming back (200 ms); the flight, the
 * signature, the arrival and the panel run in the live page
 * (useLocationTravel), so WebGL is never inside a snapshot for long. The
 * location screen ends the update itself once it is mounted
 * (viewTransitionControl.ready), so the departure starts at once.
 */
export default defineNuxtPlugin((nuxtApp) => {
    const router = useRouter()
    const root = document.documentElement
    const supported = typeof document.startViewTransition === 'function'
    const { slug: sharedPoster } = useSharedPoster()
    let finish: (() => void) | undefined

    function involves3d(path: string): boolean {
        if (document.querySelector('canvas')) return true
        if (path.startsWith('/explore/')) return true
        if (path === '/timeline') {
            const view3d = useView3dStore()
            view3d.ensureHydrated()
            return view3d.timelineView === '3d'
        }
        return false
    }

    if (supported) {
        router.beforeResolve(async (to, from) => {
            const kind = root.dataset.vt
            if (!kind || kind === 'none' || to.path === from.path) return
            if (document.visibilityState !== 'visible') return
            if (document.querySelector('dialog[open]')) return
            const travel = kind === 'travel' || kind === 'travel-back'
            if (!travel && involves3d(to.path) && !sharedPosterSlug(from.path, to.path)) return

            finish?.()
            // A poster morphs in this navigation: the screen behind it follows its timing (motion.css).
            if (sharedPoster.value) root.dataset.vtMorph = ''
            else delete root.dataset.vtMorph
            let changeRoute!: () => void
            const ready = new Promise<void>((resolve) => {
                changeRoute = resolve
            })
            const pageDone = new Promise<void>((resolve) => {
                const timer = setTimeout(resolve, MAX_WAIT_MS)
                finish = () => {
                    clearTimeout(timer)
                    finish = undefined
                    resolve()
                }
            })
            if (kind === 'travel-back') {
                // The title page renders live inside the new snapshot: no wait for
                // page:finish, so Back stays within its 400 ms (tuvfg).
                const stop = router.afterEach(() => {
                    stop()
                    void nextTick(() => finish?.())
                })
            }
            const transition = document.startViewTransition(() => {
                changeRoute()
                return pageDone
            })
            // A skipped or failed transition must never block the navigation.
            transition.ready.catch(() => changeRoute())
            transition.finished.finally(() => {
                finish?.()
                sharedPoster.value = null
                delete root.dataset.vtMorph
            })
            return ready
        })

        // Not on a later animation frame: rendering (and with it every
        // requestAnimationFrame callback) is paused while the update runs, so
        // waiting for one would stall the transition until MAX_WAIT_MS.
        nuxtApp.hook('page:finish', () => finish?.())
        viewTransitionControl.ready = () => finish?.()
        nuxtApp.hook('vue:error', () => finish?.())
        router.onError(() => finish?.())
    }

    router.afterEach((_to, _from, failure) => {
        if (failure) finish?.()
        const position = window.history.state?.position
        if (typeof position === 'number') viewTransitionHistory.position = position
    })
})
