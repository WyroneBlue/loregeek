/**
 * Whether this visitor may force a hidden extra into view with the URL hooks
 * (rule in utils/extrasForcing.ts): an admin account, or an automated test
 * build. The admin check is the server's (GET /api/admin/me through
 * useAdmin, cached per user), and only runs when a page actually asks to
 * force something. Always false on the server. Call it in setup.
 */
import { mayForceExtras } from '~/utils/extrasForcing'

export function useForcedExtras() {
    const config = useRuntimeConfig()
    const auth = useAuth()
    const admin = useAdmin()

    function allowed(): Promise<boolean> {
        if (import.meta.server) return Promise.resolve(false)
        return mayForceExtras({
            testBuild: config.public.nativeStub === true,
            isAdmin: async () => {
                const user = await auth.currentUser()
                return user ? admin.checkAccess(user.id) : false
            },
        })
    }

    return { allowed }
}
