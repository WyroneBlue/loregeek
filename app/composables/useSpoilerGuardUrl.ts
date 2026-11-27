import { normalizeSpoilerGuardUrl, SPOILERGUARD_URL_KEY } from '~/utils/spoilerGuardLink'
import type { Database } from '~~/types/supabase'

interface SpoilerGuardUrlState {
    url: string | null
    status: 'idle' | 'loading' | 'ready' | 'failed'
}

/**
 * The SpoilerGuard website URL (app_config.spoilerguard_url), read once per
 * session on first use. `url` stays null while loading, when the key is
 * empty, and when the read failed (a later load() tries again).
 */
export function useSpoilerGuardUrl() {
    const state = useState<SpoilerGuardUrlState>('spoilerguard-url', () => ({ url: null, status: 'idle' }))
    const client = useSupabaseClient<Database>()

    async function load(): Promise<void> {
        if (state.value.status === 'ready' || state.value.status === 'loading') return
        state.value = { url: null, status: 'loading' }
        try {
            const { data, error } = await client.from('app_config').select('value').eq('key', SPOILERGUARD_URL_KEY).maybeSingle()
            if (error) throw error
            state.value = { url: normalizeSpoilerGuardUrl(data?.value), status: 'ready' }
        }
        catch {
            state.value = { url: null, status: 'failed' }
        }
    }

    return {
        url: computed(() => state.value.url),
        /** False until the first read has finished (successfully or not). */
        loaded: computed(() => state.value.status === 'ready' || state.value.status === 'failed'),
        load,
    }
}
