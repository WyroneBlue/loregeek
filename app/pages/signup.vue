<template>
    <!-- I8XVpr (mobile) / lronJ (desktop). -->
    <div class="flex flex-col gap-6" data-testid="signup-page">
        <AuthHeading :title="$t('auth.signup.title')" :body="$t('auth.signup.body')" />

        <AuthAlert v-if="pageError">{{ pageError }}</AuthAlert>

        <AuthProviderButtons :redirect="redirect" @start="clearErrors" @error="onFailure" />

        <AuthDivider />

        <form class="flex flex-col gap-6" novalidate data-testid="signup-form" @submit.prevent="submit">
            <UiInput
                v-model="email"
                :label="$t('auth.fields.email')"
                type="email"
                name="email"
                autocomplete="email"
                inputmode="email"
                :placeholder="$t('auth.fields.emailPlaceholder')"
                :error="emailError"
                required
            />
            <UiInput
                v-model="password"
                :label="$t('auth.fields.password')"
                type="password"
                name="new-password"
                autocomplete="new-password"
                :hint="$t('auth.fields.passwordHint')"
                :error="passwordError"
                required
            />
            <UiButton type="submit" block :loading="loading" data-testid="signup-submit">{{ $t('auth.signup.submit') }}</UiButton>
        </form>

        <AuthTerms />

        <AuthSwitchLink :text="$t('auth.signup.hasAccount')" :action="$t('auth.signup.login')" :to="{ path: '/login', query: redirectQuery }" />
    </div>
</template>

<script setup lang="ts">
import { DEFAULT_AFTER_SIGN_IN } from '~/composables/useAuth'
import { authErrorMessageKey, safeRedirect, type AuthFailure } from '~/utils/authErrors'

definePageMeta({ layout: 'auth', authBack: '/' })

const PASSWORD_MIN = 8

const { t } = useI18n()
const route = useRoute()
const { signUp, currentUser, rememberRedirect } = useAuth()

useHead({ title: () => t('auth.signup.pageTitle') })

const redirect = computed(() => safeRedirect(route.query.redirect))
const redirectQuery = computed(() => (redirect.value ? { redirect: redirect.value } : {}))

const email = ref('')
const password = ref('')
const loading = ref(false)
const failure = ref<AuthFailure | null>(null)
const invalid = ref<{ email?: string, password?: string }>({})

const emailError = computed(() => invalid.value.email ?? (failure.value?.field === 'email' ? t(authErrorMessageKey(failure.value)) : undefined))
const passwordError = computed(() => invalid.value.password ?? (failure.value?.field === 'password' ? t(authErrorMessageKey(failure.value)) : undefined))
const pageError = computed(() => (failure.value && failure.value.field === null ? t(authErrorMessageKey(failure.value)) : null))

onMounted(async () => {
    if (await currentUser()) await navigateTo(redirect.value ?? DEFAULT_AFTER_SIGN_IN, { replace: true })
})

function clearErrors() {
    failure.value = null
    invalid.value = {}
}

function onFailure(next: AuthFailure) {
    failure.value = next
}

async function submit() {
    clearErrors()
    const next: { email?: string, password?: string } = {}
    if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) next.email = t('auth.validation.email')
    if (password.value.length < PASSWORD_MIN) next.password = t('auth.validation.passwordShort')
    if (next.email || next.password) {
        invalid.value = next
        return
    }
    loading.value = true
    const result = await signUp(email.value, password.value)
    loading.value = false
    if (result.failure) {
        failure.value = result.failure
        return
    }
    if (result.needsConfirmation) {
        // The confirmation link comes back through /confirm.
        rememberRedirect(redirect.value)
        await navigateTo({ path: '/check-email', query: { type: 'signup' } })
        return
    }
    await navigateTo({ path: '/choose-username', query: redirectQuery.value }, { replace: true })
}
</script>
