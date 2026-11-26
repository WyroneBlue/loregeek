<template>
    <!-- ukFQC (mobile) / peA6a (desktop). The destructive button stays
         disabled until the user types their username (or e-mail), so the
         request cannot fire by accident. -->
    <div class="mx-auto flex w-full max-w-[30rem] flex-col gap-6 pt-4 pb-10 desktop:pt-16" data-testid="delete-account-page">
        <UiIconButton class="-ms-3" to="/settings" :label="$t('settings.back')" :icon="ArrowLeft" mirror />

        <form
            class="flex flex-col gap-5 desktop:rounded-sheet desktop:border desktop:border-border desktop:bg-bg-raised desktop:p-7"
            novalidate
            data-testid="delete-account-form"
            @submit.prevent="submit"
        >
            <TriangleAlert class="size-9 text-danger desktop:size-8" aria-hidden="true" />
            <h1 class="type-display text-title leading-none text-fg">{{ $t('account.delete.title') }}</h1>
            <p class="text-base text-fg-2">{{ $t('account.delete.intro') }}</p>
            <ul class="flex flex-col gap-2.5 ps-1">
                <li class="flex items-start gap-3 text-base text-fg">
                    <span class="mt-2.5 size-1.5 shrink-0 rounded-full bg-fg-2" aria-hidden="true" />
                    <span>{{ email ? $t('account.delete.itemAccount', { email }) : $t('account.delete.itemAccountNoEmail') }}</span>
                </li>
                <li class="flex items-start gap-3 text-base text-fg">
                    <span class="mt-2.5 size-1.5 shrink-0 rounded-full bg-fg-2" aria-hidden="true" />
                    <span>{{ $t('account.delete.itemProgress') }}</span>
                </li>
                <li class="flex items-start gap-3 text-base text-fg">
                    <span class="mt-2.5 size-1.5 shrink-0 rounded-full bg-fg-2" aria-hidden="true" />
                    <span>{{ $t('account.delete.itemSocial') }}</span>
                </li>
                <li class="flex items-start gap-3 text-base text-fg">
                    <span class="mt-2.5 size-1.5 shrink-0 rounded-full bg-fg-2" aria-hidden="true" />
                    <span>{{ $t('account.delete.itemSettings') }}</span>
                </li>
            </ul>
            <p class="text-base font-semibold text-danger">{{ $t('account.delete.irreversible') }}</p>

            <UiInput
                v-model="confirmation"
                :label="confirmLabel"
                name="confirmation"
                autocomplete="off"
                :error="showMismatch ? $t('account.delete.mismatch') : undefined"
                data-testid="delete-confirmation"
            />

            <p v-if="failed" class="text-sm text-danger" role="alert" data-testid="delete-error">{{ $t('account.delete.failed') }}</p>

            <div class="flex flex-col gap-3 desktop:flex-row-reverse desktop:justify-start">
                <UiButton type="submit" variant="danger" block class="desktop:w-auto" :disabled="!valid" :loading="deleting" data-testid="delete-confirm">
                    {{ $t('account.delete.confirm') }}
                </UiButton>
                <UiButton variant="secondary" block class="desktop:w-auto" to="/settings">{{ $t('account.delete.cancel') }}</UiButton>
            </div>
        </form>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, TriangleAlert } from 'lucide-vue-next'
import { deleteConfirmationTarget, isDeleteConfirmationValid } from '#shared/account'
import { clearAppStorage, getStorage, type ListableStorage } from '~/utils/storage'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const { api } = useApi()
const client = useSupabaseClient()
const { user } = useAuth()
const profile = useProfileStore()
const progress = useProgressStore()
const toast = useToast()

useHead({ title: () => t('account.delete.pageTitle') })

const confirmation = ref('')
const touched = ref(false)
const deleting = ref(false)
const failed = ref(false)

const email = computed(() => user.value?.email ?? '')
const username = computed(() => profile.profile?.username ?? null)
const account = computed(() => ({ username: username.value, email: email.value }))
const confirmLabel = computed(() => (username.value
    ? t('account.delete.confirmUsername', { name: `@${username.value}` })
    : t('account.delete.confirmEmail')))

const valid = computed(() => !!deleteConfirmationTarget(account.value) && isDeleteConfirmationValid(confirmation.value, account.value))
/** Shown after a submit attempt, or once the typed text is as long as the target and still differs. */
const showMismatch = computed(() => {
    if (valid.value) return false
    const typed = confirmation.value.trim().replace(/^@+/, '')
    if (!typed) return false
    const target = deleteConfirmationTarget(account.value) ?? ''
    return touched.value || typed.length >= target.length
})

function clearLocalData() {
    clearAppStorage(getStorage() as ListableStorage | null)
    try {
        clearAppStorage(globalThis.sessionStorage as ListableStorage)
    }
    catch {
        // sessionStorage unavailable
    }
}

async function submit() {
    touched.value = true
    failed.value = false
    if (!valid.value || deleting.value) return
    deleting.value = true
    try {
        await api('/api/account', { method: 'DELETE', auth: 'required', body: { confirmation: confirmation.value } })
    }
    catch {
        failed.value = true
        deleting.value = false
        return
    }
    // The auth user is gone server-side: end the session on this device only
    // and remove everything Loregeek stored locally (loregeek:* keys).
    clearLocalData()
    await client.auth.signOut({ scope: 'local' }).catch(() => {})
    clearLocalData()
    progress.hydrate()
    deleting.value = false
    toast.show({ message: t('account.delete.deleted') })
    await navigateTo('/', { replace: true })
}
</script>
