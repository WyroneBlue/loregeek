import { createClient } from '@supabase/supabase-js'
import { serverFailure } from '../utils/errors'

export default defineEventHandler(async () => {
    const config = useRuntimeConfig()
    const db = createClient(
        config.public.supabase.url as string,
        config.public.supabase.key as string
    )

    const { data, error } = await db
        .from('app_config')
        .select('key, value')

    if (error) throw serverFailure('config', error)

    const result: Record<string, unknown> = {}
    for (const row of data || []) {
        result[row.key] = row.value
    }
    return result
})
