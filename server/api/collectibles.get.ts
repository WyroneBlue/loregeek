/**
 * Public: the enabled collectibles of the current franchise, in the contract
 * shape (shared/schemas/collectible.ts). Read with the anon key, so RLS
 * ("collectibles read enabled") applies as well. No place hints beyond what
 * the client needs to hide the items: the placement is part of the contract.
 */
import { createClient } from '@supabase/supabase-js'
import { collectiblesSchema, type Collectible } from '../../shared/schemas/collectible'
import { COLLECTIBLE_COLUMNS, collectibleFromRow, type CollectibleRow } from '../utils/collectibles'
import { serverFailure } from '../utils/errors'

// The app serves one franchise today; there is no per-request franchise yet.
const FRANCHISE = 'mcu'

export default defineEventHandler(async (): Promise<Collectible[]> => {
    const config = useRuntimeConfig()
    const db = createClient(
        config.public.supabase.url as string,
        config.public.supabase.key as string
    )

    const { data, error } = await db
        .from('collectibles')
        .select(`${COLLECTIBLE_COLUMNS}, franchises!inner(code)`)
        .eq('franchises.code', FRANCHISE)
        .eq('enabled', true)
        .order('sort_order', { ascending: true })
        .order('code', { ascending: true })

    if (error) throw serverFailure('collectibles', error)

    const parsed = collectiblesSchema.safeParse(
        ((data ?? []) as unknown as CollectibleRow[]).map(row => collectibleFromRow(row, FRANCHISE)),
    )
    if (!parsed.success) throw serverFailure('collectibles', parsed.error)
    return parsed.data
})
