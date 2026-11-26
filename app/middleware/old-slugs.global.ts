import { titleRedirectPath } from '#shared/catalog'

/**
 * /title/<old slug> -> /title/<new slug> for the 18 titles the dedup renamed
 * (Fox and Sony, see shared/catalog/redirects.ts). Query and hash are kept.
 */
export default defineNuxtRouteMiddleware((to) => {
    const path = titleRedirectPath(to.path)
    if (path) return navigateTo({ path, query: to.query, hash: to.hash }, { replace: true, redirectCode: 301 })
})
