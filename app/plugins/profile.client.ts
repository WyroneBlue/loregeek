export default defineNuxtPlugin(async () => {
    const client = useSupabaseClient()
    const user = useSupabaseUser()

    watch(user, async (newUser) => {
        if (newUser) {
            try {
                // Only the row itself: usernames must match ^[a-z0-9_]{3,20}$ and avatars are
                // TMDB poster paths, so neither can be derived from the email or OAuth profile.
                // The username is chosen later (phase 4: choose-username).
                await client.from('profiles').upsert({ id: newUser.id }, { onConflict: 'id', ignoreDuplicates: true })
            } catch {
                // Profile creation may fail with placeholder Supabase
            }
        }
    }, { immediate: true })
})

