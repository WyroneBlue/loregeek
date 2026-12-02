<template>
    <!-- Google; Apple (also in the design) is hidden until it is set up. A provider that is not configured in Supabase shows a friendly error. -->
    <div class="flex flex-col gap-2.5" data-testid="provider-buttons">
        <AuthSocialButton
            v-for="provider in PROVIDERS"
            :key="provider"
            :provider="provider"
            :label="$t(`auth.continueWith.${provider}`)"
            :loading="busy === provider"
            :data-testid="`provider-${provider}`"
            @click="start(provider)"
        />
        <slot />
    </div>
</template>

<script setup lang="ts">
import type { OAuthProvider } from '~/composables/useAuth'
import type { AuthFailure } from '~/utils/authErrors'

const props = withDefaults(defineProps<{ redirect?: string | null }>(), { redirect: null })
const emit = defineEmits<{ error: [failure: AuthFailure], start: [] }>()

/** Add 'apple' once Sign in with Apple is configured in Supabase. */
const PROVIDERS: readonly OAuthProvider[] = ['google']

const { signInWithProvider } = useAuth()
const busy = ref<OAuthProvider | null>(null)

async function start(provider: OAuthProvider) {
    if (busy.value) return
    emit('start')
    busy.value = provider
    const failure = await signInWithProvider(provider, props.redirect)
    // On success the browser leaves the page; keep the spinner until then.
    if (failure) {
        busy.value = null
        emit('error', failure)
    }
}
</script>
