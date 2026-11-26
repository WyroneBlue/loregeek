<template>
    <!-- V2ANM "Bijna klaar": right after the account exists (fn_username_available is signed-in only). -->
    <div class="flex flex-col gap-6" data-testid="choose-username-page">
        <AuthHeading :title="$t('auth.username.title')" :body="$t('auth.username.body')" />

        <AuthAlert v-if="pageError">{{ pageError }}</AuthAlert>

        <form class="flex flex-col gap-6" novalidate data-testid="username-form" @submit.prevent="submit">
            <div class="flex flex-col gap-1.5">
                <label for="username" class="text-sm font-medium text-fg-2">{{ $t('auth.username.label') }}</label>
                <div
                    :class="[
                        'flex h-12 items-center rounded-control border bg-surface-2 transition-colors duration-150 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent',
                        borderClass,
                    ]"
                >
                    <span class="ps-3.5 text-ui text-fg-muted" aria-hidden="true">{{ $t('auth.username.prefix') }}</span>
                    <input
                        id="username"
                        v-model="raw"
                        type="text"
                        name="username"
                        autocomplete="username"
                        autocapitalize="none"
                        autocorrect="off"
                        spellcheck="false"
                        maxlength="24"
                        dir="ltr"
                        :aria-invalid="problemKey ? 'true' : undefined"
                        aria-describedby="username-help"
                        class="h-full min-w-0 flex-1 bg-transparent ps-1.5 pe-3.5 text-ui text-fg focus:outline-none"
                        data-testid="username-input"
                        @blur="touched = true"
                    >
                    <CircleCheck v-if="availability === 'available'" class="me-3.5 size-4.5 shrink-0 text-watched" aria-hidden="true" />
                    <CircleAlert v-else-if="problemKey" class="me-3.5 size-4.5 shrink-0 text-danger" aria-hidden="true" />
                </div>
                <p id="username-help" class="flex flex-wrap gap-x-1.5 text-meta" aria-live="polite" data-testid="username-help">
                    <span v-if="statusText" :class="statusClass" data-testid="username-status">{{ statusText }}</span>
                    <span class="text-fg-muted"><span v-if="statusText" aria-hidden="true">· </span>{{ $t('auth.username.rule') }}</span>
                </p>
            </div>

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
import { CircleAlert, CircleCheck } from 'lucide-vue-next'
import { DEFAULT_AFTER_SIGN_IN } from '~/composables/useAuth'
import { authErrorMessageKey, mapAuthError, safeRedirect, type AuthFailure } from '~/utils/authErrors'
import { DISPLAY_NAME_MAX, normalizeDisplayName, normalizeUsername, validateUsername, type UsernameProblem } from '~/utils/username'

definePageMeta({ layout: 'auth', authBack: '/', middleware: 'auth' })

const CHECK_DELAY_MS = 350

const { t } = useI18n()
const route = useRoute()
const profile = useProfileStore()
const { user } = useAuth()

useHead({ title: () => t('auth.username.pageTitle') })

const raw = ref('')
const displayName = ref('')
const touched = ref(false)
const saving = ref(false)
const failure = ref<AuthFailure | null>(null)
/** idle = not checked yet (invalid or empty); error = the check itself failed. */
const availability = ref<'idle' | 'checking' | 'available' | 'taken' | 'error'>('idle')

const username = computed(() => normalizeUsername(raw.value))
const problem = computed<UsernameProblem | null>(() => validateUsername(username.value))

// Lowercase as you type (the field shows its own "@").
watch(raw, (value) => {
    const normalized = normalizeUsername(value)
    if (normalized !== value) raw.value = normalized
})

onMounted(async () => {
    await profile.whenSettled()
    if (profile.profile?.username && !raw.value) raw.value = profile.profile.username
    if (!displayName.value) {
        const meta = (user.value?.user_metadata ?? {}) as Record<string, unknown>
        const fromProvider = [profile.profile?.displayName, meta.full_name, meta.name].find(value => typeof value === 'string' && value.trim())
        if (typeof fromProvider === 'string') displayName.value = fromProvider.slice(0, DISPLAY_NAME_MAX)
    }
})

let timer: ReturnType<typeof setTimeout> | undefined
let checkToken = 0

watch(username, (value) => {
    failure.value = null
    if (timer) clearTimeout(timer)
    const token = ++checkToken
    if (validateUsername(value)) {
        availability.value = 'idle'
        return
    }
    touched.value = true
    availability.value = 'checking'
    timer = setTimeout(async () => {
        try {
            const free = await profile.isUsernameAvailable(value)
            if (token === checkToken) availability.value = free ? 'available' : 'taken'
        }
        catch {
            if (token === checkToken) availability.value = 'error'
        }
    }, CHECK_DELAY_MS)
})

onBeforeUnmount(() => {
    if (timer) clearTimeout(timer)
})

/** Format problems show once the field loses focus or on submit; "taken" shows right away. */
const problemKey = computed(() => {
    if (problem.value && touched.value) return problem.value
    if (availability.value === 'taken' || failure.value?.key === 'usernameTaken') return 'taken'
    return null
})

const statusText = computed(() => {
    if (problemKey.value) return t(`auth.username.${problemKey.value}`)
    if (availability.value === 'checking') return t('auth.username.checking')
    if (availability.value === 'available') return t('auth.username.available')
    if (availability.value === 'error') return t('auth.username.unavailable')
    return ''
})

const statusClass = computed(() => {
    if (problemKey.value) return 'text-danger'
    if (availability.value === 'available') return 'text-watched'
    return 'text-fg-muted'
})

const borderClass = computed(() => {
    if (problemKey.value) return 'border-danger'
    if (availability.value === 'available') return 'border-watched'
    return 'border-border-strong'
})

const pageError = computed(() => (failure.value && failure.value.key !== 'usernameTaken' ? t(authErrorMessageKey(failure.value)) : null))

async function submit() {
    touched.value = true
    failure.value = null
    if (problem.value || availability.value === 'taken') return
    saving.value = true
    try {
        await profile.saveIdentity({ username: username.value, displayName: normalizeDisplayName(displayName.value) })
    }
    catch (error) {
        failure.value = mapAuthError(error)
        saving.value = false
        return
    }
    saving.value = false
    await navigateTo(safeRedirect(route.query.redirect) ?? DEFAULT_AFTER_SIGN_IN, { replace: true })
}
</script>
