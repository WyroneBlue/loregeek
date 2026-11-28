/**
 * Pre-rebuild and retired routes that moved. /planet became Ontdek → Werelden
 * (phase 10); Werelden and Aarde were retired for the location screens
 * (/location/<id>, reached from a title page). /planet and Werelden land on
 * the Ontdek hub; an old Aarde bookmark lands on the globe it used to show
 * (/location/earth; without ?from= its Back goes to the timeline). Old deep
 * links carry queries (?watcher=, ?hunt=, ?stones=) that mean nothing there,
 * so the query and hash are dropped.
 */
export const LEGACY_ROUTES: Readonly<Record<string, string>> = {
    '/planet': '/explore',
    '/explore/worlds': '/explore',
    '/explore/earth': '/location/earth',
}

export default defineNuxtRouteMiddleware((to) => {
    const target = LEGACY_ROUTES[to.path.replace(/\/+$/, '') || '/']
    if (target) return navigateTo({ path: target }, { replace: true, redirectCode: 301 })
})
