import { PASSWORD_RECOVERY_STATE_KEY } from '~/utils/passwordRecovery'

/**
 * Records the PASSWORD_RECOVERY auth event. Supabase emits it right after it
 * read the recovery link, which can be before the reset page mounts, so the
 * listener is registered here, at startup, and the page reads the flag.
 */
export default defineNuxtPlugin(() => {
    const recovery = useState<boolean>(PASSWORD_RECOVERY_STATE_KEY, () => false)
    const client = useSupabaseClient()
    client.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') recovery.value = true
    })
})
