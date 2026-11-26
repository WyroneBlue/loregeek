import type { Database } from '~~/types/supabase'

/**
 * The signed-in user's own star rating (ratings rows are own-only under RLS).
 * The first rating's 25 XP comes from the trg_ratings_xp trigger; the
 * community average comes from title_rating_stats through GET /api/reviews.
 */
export function useRatings() {
    const client = useSupabaseClient<Database>()
    const user = useSupabaseUser()

    async function getMyRating(titleId: number): Promise<number | null> {
        if (!user.value) return null
        const { data, error } = await client
            .from('ratings')
            .select('rating')
            .eq('user_id', user.value.id)
            .eq('title_id', titleId)
            .maybeSingle()
        if (error) throw error
        return data?.rating ?? null
    }

    async function setRating(titleId: number, rating: number): Promise<void> {
        if (!user.value) return
        const { error } = await client
            .from('ratings')
            .upsert({ user_id: user.value.id, title_id: titleId, rating }, { onConflict: 'user_id,title_id' })
        if (error) throw error
    }

    async function clearRating(titleId: number): Promise<void> {
        if (!user.value) return
        const { error } = await client
            .from('ratings')
            .delete()
            .eq('user_id', user.value.id)
            .eq('title_id', titleId)
        if (error) throw error
    }

    return { getMyRating, setRating, clearRating }
}
