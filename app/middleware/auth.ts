/**
 * Protected routes: definePageMeta({ middleware: 'auth' }). A guest goes to
 * /login and comes back here afterwards (?redirect=).
 */
export default defineNuxtRouteMiddleware(async (to) => {
    if (import.meta.server) return
    const user = await useAuth().currentUser()
    if (!user) return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
})
