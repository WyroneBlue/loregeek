<template>
    <!-- TmIH0 (mobile) / o8ReYi (desktop). -->
    <div class="flex flex-col gap-6" data-testid="forgot-page">
        <NuxtLink
            to="/login"
            class="hidden min-h-11 w-fit items-center gap-1.5 rounded-control-inner text-sm text-fg-2 hover:text-fg desktop:inline-flex"
        >
            <ArrowLeft class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
            {{ $t('auth.backToLogin') }}
        </NuxtLink>

        <AuthHeading :title="$t('auth.forgot.title')" :body="$t('auth.forgot.body')" />

        <AuthAlert v-if="pageError">{{ pageError }}</AuthAlert>

        <form class="flex flex-col gap-6" novalidate data-testid="forgot-form" @submit.prevent="submit">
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
            <UiButton type="submit" block :loading="loading" data-testid="forgot-submit">{{ $t('auth.forgot.submit') }}</UiButton>
        </form>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import { authErrorMessageKey, type AuthFailure } from '~/utils/authErrors'

definePageMeta({ layout: 'auth', authBack: '/login' })

const { t } = useI18n()
const { sendPasswordReset } = useAuth()

useHead({ title: () => t('auth.forgot.pageTitle') })

const email = ref('')
const loading = ref(false)
const failure = ref<AuthFailure | null>(null)
const invalidEmail = ref(false)

const emailError = computed(() => {
    if (invalidEmail.value) return t('auth.validation.email')
    return failure.value?.field === 'email' ? t(authErrorMessageKey(failure.value)) : undefined
})
const pageError = computed(() => (failure.value && failure.value.field !== 'email' ? t(authErrorMessageKey(failure.value)) : null))

async function submit() {
    failure.value = null
    invalidEmail.value = !/^\S+@\S+\.\S+$/.test(email.value.trim())
    if (invalidEmail.value) return
    loading.value = true
    const result = await sendPasswordReset(email.value)
    loading.value = false
    if (result) {
        failure.value = result
        return
    }
    await navigateTo({ path: '/check-email', query: { type: 'reset' } })
}
</script>
