<template>
    <!-- UvNUt. After "Stuur de link" (reset) or a sign-up that needs confirmation. -->
    <div class="flex flex-col gap-5" data-testid="check-email-page">
        <span class="inline-flex size-13 items-center justify-center rounded-card bg-accent-soft" aria-hidden="true">
            <Mail class="size-6.5 text-accent" />
        </span>

        <AuthHeading :title="$t('auth.checkEmail.title')" :body="body" />

        <AuthAlert v-if="pageError">{{ pageError }}</AuthAlert>
        <AuthAlert v-else-if="resent" tone="info">{{ $t('auth.checkEmail.resent') }}</AuthAlert>

        <div class="flex flex-col gap-1">
            <UiButton v-if="email" variant="secondary" block :loading="loading" data-testid="resend" @click="resend">{{ $t('auth.checkEmail.resend') }}</UiButton>
            <UiButton variant="ghost" block to="/login">{{ $t('auth.backToLogin') }}</UiButton>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Mail } from 'lucide-vue-next'
import { authErrorMessageKey, type AuthFailure } from '~/utils/authErrors'

definePageMeta({ layout: 'auth', authBack: '/login' })

const { t } = useI18n()
const route = useRoute()
const { pendingEmail, sendPasswordReset, resendSignup } = useAuth()

useHead({ title: () => t('auth.checkEmail.pageTitle') })

const email = ref<string | null>(null)
const loading = ref(false)
const resent = ref(false)
const failure = ref<AuthFailure | null>(null)

onMounted(() => {
    email.value = pendingEmail()
})

const body = computed(() => (email.value ? t('auth.checkEmail.body', { email: email.value }) : t('auth.checkEmail.bodyNoEmail')))
const pageError = computed(() => (failure.value ? t(authErrorMessageKey(failure.value)) : null))

async function resend() {
    if (!email.value) return
    failure.value = null
    resent.value = false
    loading.value = true
    const result = route.query.type === 'signup' ? await resendSignup(email.value) : await sendPasswordReset(email.value)
    loading.value = false
    if (result) failure.value = result
    else resent.value = true
}
</script>
