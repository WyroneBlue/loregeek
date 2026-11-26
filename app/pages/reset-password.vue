<template>
    <!-- yeC6n. Opened from the recovery link; the link signs the user in on this device. -->
    <div class="flex flex-col gap-6" data-testid="reset-page">
        <AuthHeading :title="$t('auth.reset.title')" />

        <template v-if="state === 'expired'">
            <AuthAlert>{{ $t('auth.errors.linkExpired') }}</AuthAlert>
            <UiButton block to="/forgot-password">{{ $t('auth.reset.requestNew') }}</UiButton>
        </template>

        <form v-else class="flex flex-col gap-6" novalidate data-testid="reset-form" @submit.prevent="submit">
            <AuthAlert v-if="pageError">{{ pageError }}</AuthAlert>
            <UiInput
                v-model="password"
                :label="$t('auth.fields.newPassword')"
                type="password"
                name="new-password"
                autocomplete="new-password"
                :hint="$t('auth.fields.passwordHint')"
                :error="passwordError"
                :disabled="state === 'checking'"
                required
            />
            <UiButton type="submit" block :loading="loading || state === 'checking'">{{ $t('auth.reset.submit') }}</UiButton>
        </form>
    </div>
</template>

<script setup lang="ts">
import { DEFAULT_AFTER_SIGN_IN } from '~/composables/useAuth'
import { authErrorMessageKey, type AuthFailure } from '~/utils/authErrors'

definePageMeta({ layout: 'auth', authBack: false })

const PASSWORD_MIN = 8

const { t } = useI18n()
const toast = useToast()
const { currentUser, updatePassword } = useAuth()

useHead({ title: () => t('auth.reset.pageTitle') })

const state = ref<'checking' | 'ready' | 'expired'>('checking')
const password = ref('')
const loading = ref(false)
const tooShort = ref(false)
const failure = ref<AuthFailure | null>(null)

const passwordError = computed(() => {
    if (tooShort.value) return t('auth.validation.passwordShort')
    return failure.value?.field === 'password' ? t(authErrorMessageKey(failure.value)) : undefined
})
const pageError = computed(() => (failure.value && failure.value.field !== 'password' ? t(authErrorMessageKey(failure.value)) : null))

onMounted(async () => {
    const params = new URLSearchParams(window.location.search + window.location.hash.replace(/^#/, '&'))
    if (params.get('error') || params.get('error_code')) {
        state.value = 'expired'
        return
    }
    // The PKCE code in the link is exchanged by the Supabase client on load.
    state.value = (await currentUser()) ? 'ready' : 'expired'
})

async function submit() {
    failure.value = null
    tooShort.value = password.value.length < PASSWORD_MIN
    if (tooShort.value) return
    loading.value = true
    const result = await updatePassword(password.value)
    loading.value = false
    if (result) {
        if (result.key === 'linkExpired') state.value = 'expired'
        else failure.value = result
        return
    }
    toast.show({ message: t('auth.reset.saved') })
    await navigateTo(DEFAULT_AFTER_SIGN_IN, { replace: true })
}
</script>
