<template>
    <!--
        OAuth and e-mail confirmation callback (supabase.redirectOptions.callback).
        The Supabase client exchanges the code in the URL on load; this page
        waits for the session and continues, or explains what went wrong.
    -->
    <div class="flex flex-col gap-6" data-testid="confirm-page">
        <template v-if="failed">
            <AuthHeading :title="$t('auth.confirm.failedTitle')" />
            <AuthAlert>{{ $t(failureKey) }}</AuthAlert>
            <UiButton block to="/login">{{ $t('auth.confirm.toLogin') }}</UiButton>
        </template>
        <div v-else class="flex items-center gap-3 text-fg-2" role="status">
            <LoaderCircle class="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <span>{{ $t('auth.confirm.busy') }}</span>
        </div>
    </div>
</template>

<script setup lang="ts">
import { LoaderCircle } from 'lucide-vue-next'
import { DEFAULT_AFTER_SIGN_IN } from '~/composables/useAuth'
import { authErrorMessageKey, mapAuthError } from '~/utils/authErrors'

definePageMeta({ layout: 'auth', authBack: false })

/** How long to wait for the code exchange before giving up. */
const SESSION_WAIT_MS = 8000

const { t } = useI18n()
const user = useSupabaseUser()
const { currentUser, takeRedirect } = useAuth()

useHead({ title: () => t('auth.confirm.pageTitle') })

const failed = ref(false)
const failureKey = ref(authErrorMessageKey({ key: 'linkExpired' }))

function fail(error: unknown) {
    const mapped = mapAuthError(error)
    failureKey.value = authErrorMessageKey(mapped.key === 'unknown' ? { key: 'linkExpired' } : mapped)
    failed.value = true
}

async function waitForUser(): Promise<boolean> {
    if (await currentUser()) return true
    return new Promise((resolve) => {
        const timer = setTimeout(() => {
            stop()
            resolve(false)
        }, SESSION_WAIT_MS)
        const stop = watch(user, (value) => {
            if (!value) return
            clearTimeout(timer)
            stop()
            resolve(true)
        })
    })
}

onMounted(async () => {
    const params = new URLSearchParams(window.location.search + window.location.hash.replace(/^#/, '&'))
    const errorCode = params.get('error_code') ?? params.get('error')
    if (errorCode) {
        fail({ code: errorCode, message: params.get('error_description') ?? '' })
        return
    }
    if (!(await waitForUser())) {
        fail(null)
        return
    }
    // username.global.ts sends a user without a username to /choose-username first.
    await navigateTo(takeRedirect() ?? DEFAULT_AFTER_SIGN_IN, { replace: true })
})
</script>
