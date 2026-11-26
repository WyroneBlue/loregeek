/**
 * Admin client helpers. Access is decided by the server (GET /api/admin/me,
 * profiles.is_admin via the service role); the client never reads is_admin
 * itself. Every admin call sends the bearer token (auth: 'required').
 */
import type { AdminOverview } from '#shared/schemas'
import type { ApiOptions } from './useApi'

export interface AdminAccess {
    userId: string | null
    granted: boolean
}

export function useAdmin() {
    const { api } = useApi()
    const access = useState<AdminAccess>('admin-access', () => ({ userId: null, granted: false }))
    const overview = useState<AdminOverview | null>('admin-overview', () => null)

    function request<T>(path: string, options: Omit<ApiOptions, 'auth'> = {}): Promise<T> {
        return api<T>(path, { ...options, auth: 'required' })
    }

    /** Server-side admin check, cached per user for the session. */
    async function checkAccess(userId: string): Promise<boolean> {
        if (access.value.userId === userId) return access.value.granted
        let granted = false
        try {
            await request<{ isAdmin: true }>('/api/admin/me')
            granted = true
        }
        catch {
            granted = false
        }
        access.value = { userId, granted }
        return granted
    }

    /** Counts for the sidebar and the overview page; refresh after writes that change them. */
    async function loadOverview(): Promise<AdminOverview | null> {
        try {
            overview.value = await request<AdminOverview>('/api/admin/overview')
        }
        catch {
            // Keep the last known counts; the overview page shows its own error state.
        }
        return overview.value
    }

    const granted = computed(() => access.value.granted)

    return { request, checkAccess, granted, overview, loadOverview }
}
