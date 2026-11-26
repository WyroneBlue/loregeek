import type { TicketProvider } from '#shared/schemas'
import type { Database } from '~~/types/supabase'
import { ticketProviders as bundledProviders } from '~/data/catalog'

export interface TicketProviderView {
    code: string
    name: string
    url: string
    /** Bare host for display ("pathe.nl"). */
    host: string
    countries: string[]
}

function hostOf(url: string): string {
    try {
        return new URL(url).hostname.replace(/^www\./, '')
    }
    catch {
        return url
    }
}

function toView(provider: Pick<TicketProvider, 'code' | 'name' | 'base_url' | 'country_codes'>): TicketProviderView | null {
    if (!/^https:\/\//.test(provider.base_url)) return null
    return { code: provider.code, name: provider.name, url: provider.base_url, host: hostOf(provider.base_url), countries: [...provider.country_codes] }
}

/** Countries that have at least one provider, sorted by code. */
export function providerCountries(providers: readonly TicketProviderView[]): string[] {
    return [...new Set(providers.flatMap(provider => provider.countries))].sort()
}

/**
 * Cinema chains for the tickets sheet: active rows from `ticket_providers`
 * (public read), falling back to the bundled seed when offline or empty.
 */
export function useTicketProviders() {
    const client = useSupabaseClient<Database>()
    const providers = useState<TicketProviderView[]>('ticket-providers', () =>
        bundledProviders.map(toView).filter((entry): entry is TicketProviderView => entry !== null),
    )
    const loaded = useState('ticket-providers-loaded', () => false)

    async function load(): Promise<void> {
        if (loaded.value) return
        loaded.value = true
        try {
            const { data, error } = await client
                .from('ticket_providers')
                .select('code, name, base_url, country_codes')
                .eq('is_active', true)
            if (error || !Array.isArray(data) || data.length === 0) return
            const rows = data
                .filter(row => typeof row.base_url === 'string' && Array.isArray(row.country_codes))
                .map(row => toView({ code: row.code, name: row.name, base_url: row.base_url as string, country_codes: row.country_codes }))
                .filter((entry): entry is TicketProviderView => entry !== null)
            if (rows.length > 0) providers.value = rows
        }
        catch {
            // Keep the bundled seed.
        }
    }

    return { providers, load }
}
