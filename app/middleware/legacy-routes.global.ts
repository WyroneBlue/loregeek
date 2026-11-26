/** Pre-rebuild routes that moved. /planet became Ontdek → Werelden (phase 10). */
export const LEGACY_ROUTES: Readonly<Record<string, string>> = {
    '/planet': '/explore/worlds',
}

export default defineNuxtRouteMiddleware((to) => {
    const target = LEGACY_ROUTES[to.path.replace(/\/+$/, '') || '/']
    if (target) return navigateTo({ path: target, query: to.query, hash: to.hash }, { replace: true, redirectCode: 301 })
})
