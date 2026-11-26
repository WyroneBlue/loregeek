/**
 * Calls the Loregeek server API. The base URL comes from
 * runtimeConfig.public.apiBase (NUXT_PUBLIC_API_BASE), which the static
 * Capacitor build needs; it defaults to the same origin. The Supabase access
 * token is sent as a bearer header when there is a session.
 */
export type ApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface ApiOptions {
    method?: ApiMethod
    body?: Record<string, unknown> | unknown[]
    query?: Record<string, string | number | boolean | null | undefined>
    headers?: Record<string, string>
    /** 'required' throws without a session; 'optional' sends the token when present. */
    auth?: 'required' | 'optional' | 'none'
}

export class ApiAuthError extends Error {
    constructor() {
        super('Not authenticated')
        this.name = 'ApiAuthError'
    }
}

/**
 * Only same-API paths ("/api/..."), never absolute or protocol-relative URLs,
 * so the bearer token cannot be sent to another origin.
 */
export function isApiPath(path: string): boolean {
    return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\')
}

export function useApi() {
    const config = useRuntimeConfig()
    const client = useSupabaseClient()
    const baseURL = (config.public.apiBase as string | undefined) || undefined

    async function authHeader(mode: ApiOptions['auth']): Promise<Record<string, string>> {
        if (mode === 'none') return {}
        const { data: { session } } = await client.auth.getSession()
        if (!session) {
            if (mode === 'required') throw new ApiAuthError()
            return {}
        }
        return { Authorization: `Bearer ${session.access_token}` }
    }

    async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
        if (!isApiPath(path)) throw new Error(`useApi only calls API paths starting with "/" (got "${path}")`)
        const { auth = 'optional', headers, ...rest } = options
        return $fetch<T>(path, {
            ...rest,
            baseURL,
            headers: { ...headers, ...(await authHeader(auth)) },
        })
    }

    return { api, baseURL }
}
