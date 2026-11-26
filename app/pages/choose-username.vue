<template>
    <!-- V2ANM "Bijna klaar": right after the account exists (fn_username_available is signed-in only). -->
    <div class="flex flex-col gap-6" data-testid="choose-username-page">
        <AuthHeading :title="$t('auth.username.title')" :body="$t('auth.username.body')" />

        <AuthAlert v-if="pageError">{{ pageError }}</AuthAlert>

        <form class="flex flex-col gap-6" novalidate data-testid="username-form" @submit.prevent="submit">
            <AuthUsernameField :check="check" />

            <div class="flex flex-col gap-1.5">
                <label for="display-name" class="text-sm font-medium text-fg-2">{{ $t('auth.username.displayName') }}</label>
                <input
                    id="display-name"
                    v-model="displayName"
                    type="text"
                    name="nickname"
                    autocomplete="nickname"
                    :maxlength="DISPLAY_NAME_MAX"
                    class="h-12 w-full rounded-control border border-border-strong bg-surface-2 px-3.5 text-ui text-fg transition-colors duration-150 hover:border-border-hover"
                    data-testid="display-name-input"
                >
            </div>

            <div class="flex flex-col gap-3">
                <UiButton type="submit" block :loading="saving" data-testid="username-submit">{{ $t('auth.username.submit') }}</UiButton>
                <p class="text-meta text-fg-muted">{{ $t('auth.username.later') }}</p>
            </div>
        </form>
    </div>
</template>

<script setup lang="ts">
import { DEFAULT_AFTER_SIGN_IN } from '~/composables/useAuth'
import { authErrorMessageKey, mapAuthError, safeRedirect, type AuthFailure } from '~/utils/authErrors'
import { DISPLAY_NAME_MAX, normalizeDisplayName } from '~/utils/username'

definePageMeta({ layout: 'auth', authBack: '/', middleware: 'auth' })

const { t } = useI18n()
const route = useRoute()
const profile = useProfileStore()
const { user } = useAuth()

useHead({ title: () => t('auth.username.pageTitle') })

const check = useUsernameCheck()
const displayName = ref('')
const saving = ref(false)
const failure = ref<AuthFailure | null>(null)

watch(check.username, () => {
    failure.value = null
})

onMounted(async () => {
    await profile.whenSettled()
    if (profile.profile?.username && !check.raw.value) check.raw.value = profile.profile.username
    if (!displayName.value) {
        const meta = (user.value?.user_metadata ?? {}) as Record<string, unknown>
        const fromProvider = [profile.profile?.displayName, meta.full_name, meta.name].find(value => typeof value === 'string' && value.trim())
        if (typeof fromProvider === 'string') displayName.value = fromProvider.slice(0, DISPLAY_NAME_MAX)
    }
})

const pageError = computed(() => (failure.value && failure.value.key !== 'usernameTaken' ? t(authErrorMessageKey(failure.value)) : null))

async function submit() {
    check.touched.value = true
    failure.value = null
    if (check.blocked.value) return
    saving.value = true
    try {
        await profile.saveIdentity({ username: check.username.value, displayName: normalizeDisplayName(displayName.value) })
    }
    catch (error) {
        failure.value = mapAuthError(error)
        if (failure.value.key === 'usernameTaken') check.takenOnSave.value = true
        saving.value = false
        return
    }
    saving.value = false
    await navigateTo(safeRedirect(route.query.redirect) ?? DEFAULT_AFTER_SIGN_IN, { replace: true })
}
</script>
