/**
 * A signed-in user without a username is sent to /choose-username (V2ANM)
 * before using the app. Auth and onboarding routes stay reachable. When the
 * profile cannot be read (offline, no backend) navigation is not blocked.
 */
const EXEMPT = ['/login', '/signup', '/forgot-password', '/check-email', '/reset-password', '/choose-username', '/confirm', '/onboarding', '/terms', '/privacy']

function isUsernameExempt(path: string): boolean {
    return EXEMPT.some(prefix => path === prefix || path.startsWith(`${prefix}/`))
}

export default defineNuxtRouteMiddleware(async (to) => {
    if (import.meta.server || isUsernameExempt(to.path)) return
    const user = await useAuth().currentUser()
    if (!user) return
    const profile = useProfileStore()
    await profile.whenSettled()
    if (profile.needsUsername) return navigateTo({ path: '/choose-username', query: { redirect: to.fullPath } })
})
