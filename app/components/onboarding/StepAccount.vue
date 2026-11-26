<template>
    <!-- Step 5: y5xLN / IkhjM. The account comes last; "Later" keeps everything on this device. -->
    <div class="flex flex-col gap-6" data-testid="onboarding-step-5">
        <OnboardingStepHeading
            :title="$t('onboarding.account.title')"
            :body="picks > 0 ? $t('onboarding.account.bodyPicks', { n: picks }, picks) : $t('onboarding.account.body')"
        />

        <AuthAlert v-if="error">{{ error }}</AuthAlert>

        <AuthProviderButtons redirect="/timeline" @start="onStart" @error="onError">
            <AuthSocialButton :label="$t('auth.continueWith.email')" :icon="Mail" to="/signup" data-testid="continue-email" @click="$emit('leave')" />
        </AuthProviderButtons>

        <AuthTerms />

        <div class="flex flex-col items-start gap-0.5">
            <UiButton variant="ghost" class="-ms-5" data-testid="onboarding-later" @click="$emit('later')">{{ $t('onboarding.account.later') }}</UiButton>
            <p class="text-meta text-fg-muted">{{ $t('onboarding.account.laterNote') }}</p>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Mail } from 'lucide-vue-next'
import { authErrorMessageKey, type AuthFailure } from '~/utils/authErrors'

defineProps<{ picks: number }>()
const emit = defineEmits<{ later: [], leave: [] }>()

const { t } = useI18n()
const error = ref<string | null>(null)

function onStart() {
    error.value = null
    emit('leave')
}

function onError(failure: AuthFailure) {
    error.value = t(authErrorMessageKey(failure))
}
</script>
