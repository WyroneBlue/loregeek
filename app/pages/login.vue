<template>
    <!-- Av0In (mobile) / YYJP7 (desktop); error state gOWWu. -->
    <div class="flex flex-col gap-6" data-testid="login-page">
        <AuthHeading :title="$t('auth.login.title')" :body="$t('auth.login.body')" />

        <AuthAlert v-if="pageError">{{ pageError }}</AuthAlert>

        <AuthProviderButtons :redirect="redirect" @start="clearErrors" @error="onFailure" />

        <AuthDivider />

        <form class="flex flex-col gap-6" novalidate data-testid="login-form" @submit.prevent="submit">
            <div class="flex flex-col gap-4">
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
                <div class="flex flex-col gap-1">
                    <UiInput
                        v-model="password"
                        :label="$t('auth.fields.password')"
                        type="password"
                        name="password"
                        autocomplete="current-password"
                        :error="passwordError"
                        required
                    />
                    <NuxtLink
                        :to="{ path: '/forgot-password', query: redirectQuery }"
                        class="inline-flex min-h-11 w-fit items-center rounded-control-inner px-1 text-sm font-semibold text-accent hover:text-accent-hover"
                    >{{ $t('auth.login.forgot') }}</NuxtLink>
                </div>
            </div>
            <UiButton type="submit" block :loading="loading" data-testid="login-submit">{{ $t('auth.login.submit') }}</UiButton>
        </form>

        <AuthSwitchLink :text="$t('auth.login.noAccount')" :action="$t('auth.login.create')" :to="{ path: '/signup', query: redirectQuery }" />
    </div>
</template>

<script setup lang="ts">
import { DEFAULT_AFTER_SIGN_IN } from '~/composables/useAuth'
import { authErrorMessageKey, safeRedirect, type AuthFailure } from '~/utils/authErrors'

definePageMeta({ layout: 'auth', authBack: '/' })

const { t } = useI18n()
const route = useRoute()
const { signInWithPassword, currentUser } = useAuth()

useHead({ title: () => t('auth.login.pageTitle') })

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

// Already signed in (e.g. back button after login): continue.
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
    if (!password.value) next.password = t('auth.validation.passwordRequired')
    if (next.email || next.password) {
        invalid.value = next
        return
    }
    loading.value = true
    const result = await signInWithPassword(email.value, password.value)
    loading.value = false
    if (result) {
        failure.value = result
        return
    }
    await navigateTo(redirect.value ?? DEFAULT_AFTER_SIGN_IN, { replace: true })
}
</script>
