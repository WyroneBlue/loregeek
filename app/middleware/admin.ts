/**
 * Admin pages: definePageMeta({ layout: 'admin', middleware: 'admin' }).
 * A guest goes to /login (and comes back); a signed-in non-admin gets a 404,
 * so the admin area does not reveal itself. The server decides (GET
 * /api/admin/me); every admin API route checks again on its own.
 */
export default defineNuxtRouteMiddleware(async (to) => {
    if (import.meta.server) return
    const user = await useAuth().currentUser()
    if (!user) return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
    const granted = await useAdmin().checkAccess(user.id)
    if (!granted) return abortNavigation(createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true }))
})
