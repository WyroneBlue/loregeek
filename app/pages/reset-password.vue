<template>
    <!--
        yeC6n. Opened from the recovery link; the link signs the user in on this
        device. The form only shows after a PASSWORD_RECOVERY event on this page
        load; otherwise an explanation with a link to request a new e-mail.
    -->
    <div class="flex flex-col gap-6" data-testid="reset-page">
        <AuthHeading :title="$t('auth.reset.title')" />

        <template v-if="state === 'expired'">
            <AuthAlert>{{ $t('auth.errors.linkExpired') }}</AuthAlert>
            <UiButton block to="/forgot-password">{{ $t('auth.reset.requestNew') }}</UiButton>
        </template>

        <template v-else-if="state === 'no-link'">
            <p class="text-ui text-fg-2" data-testid="reset-no-link">{{ $t('auth.reset.noLink') }}</p>
            <UiButton block to="/forgot-password">{{ $t('auth.reset.requestNew') }}</UiButton>
        </template>

        <div v-else-if="state === 'checking'" class="flex flex-col gap-6" role="status" data-testid="reset-checking">
            <span class="sr-only">{{ $t('common.loading') }}</span>
            <UiSkeleton class="h-12 w-full" />
            <UiSkeleton class="h-12 w-full" />
        </div>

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
                required
            />
            <UiButton type="submit" block :loading="loading">{{ $t('auth.reset.submit') }}</UiButton>
        </form>
    </div>
</template>

<script setup lang="ts">
import { DEFAULT_AFTER_SIGN_IN } from '~/composables/useAuth'
import { authErrorMessageKey, type AuthFailure } from '~/utils/authErrors'
import { PASSWORD_RECOVERY_STATE_KEY, resetPageState, type ResetPageState } from '~/utils/passwordRecovery'

definePageMeta({ layout: 'auth', authBack: false })

const PASSWORD_MIN = 8

const { t } = useI18n()
const toast = useToast()
const { currentUser, updatePassword } = useAuth()

useHead({ title: () => t('auth.reset.pageTitle') })

const state = ref<ResetPageState>('checking')
/** Set by plugins/password-recovery.client.ts when Supabase reports PASSWORD_RECOVERY. */
const recovery = useState<boolean>(PASSWORD_RECOVERY_STATE_KEY, () => false)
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
    const urlError = Boolean(params.get('error') || params.get('error_code'))
    // The code in the link is exchanged by the Supabase client on load; currentUser() waits for that,
    // and the PASSWORD_RECOVERY event follows in the next task.
    const signedIn = urlError ? false : Boolean(await currentUser())
    if (!urlError) await new Promise(resolve => setTimeout(resolve, 0))
    state.value = resetPageState({ urlError, recovery: recovery.value, signedIn })
})

// A late PASSWORD_RECOVERY event (slow link exchange) still opens the form.
watch(recovery, async (seen) => {
    if (seen && state.value === 'no-link' && await currentUser()) state.value = 'ready'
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
    recovery.value = false
    toast.show({ message: t('auth.reset.saved') })
    await navigateTo(DEFAULT_AFTER_SIGN_IN, { replace: true })
}
</script>
