import type { ApiOptions } from './useApi'

export function useAdmin() {
    const client = useSupabaseClient()
    const user = useSupabaseUser()
    const isAdmin = useState<boolean | null>('is-admin', () => null)

    const isAuthenticated = computed(() => !!user.value && isAdmin.value === true)
    const isLoading = computed(() => !!user.value && isAdmin.value === null)

    async function checkAdmin() {
        if (!user.value) {
            isAdmin.value = false
            return
        }
        const { data } = await client
            .from('profiles')
            .select('is_admin')
            .eq('id', user.value.id)
            .single()
        isAdmin.value = data?.is_admin ?? false
    }

    const { api } = useApi()

    /** Legacy wrapper; new code calls useApi().api directly. */
    async function adminFetch<T>(path: string, options: Omit<ApiOptions, 'auth'> = {}): Promise<T> {
        return api<T>(path, { ...options, auth: 'required' })
    }

    return { isAuthenticated, isLoading, isAdmin, checkAdmin, adminFetch }
}
