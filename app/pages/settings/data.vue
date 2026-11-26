<template>
    <!-- q0Da1 "Je gegevens": what the export contains and one primary action. -->
    <div class="mx-auto flex w-full max-w-[30rem] flex-col gap-6 pt-4 pb-10 desktop:pt-16" data-testid="data-page">
        <header class="flex items-center gap-2">
            <UiIconButton class="-ms-3" to="/settings" :label="$t('settings.back')" :icon="ArrowLeft" mirror />
            <h1 class="type-display text-title leading-none text-fg">{{ $t('account.data.title') }}</h1>
        </header>

        <div class="flex flex-col gap-5 desktop:rounded-sheet desktop:border desktop:border-border desktop:bg-bg-raised desktop:p-7">
            <p class="text-base text-fg-2">{{ $t('account.data.intro') }}</p>
            <ul class="flex flex-col gap-3 ps-1">
                <li v-for="key in ITEMS" :key="key" class="flex items-start gap-3 text-base text-fg">
                    <span class="mt-2.5 size-1.5 shrink-0 rounded-full bg-fg-2" aria-hidden="true" />
                    <span>{{ $t(`account.data.${key}`) }}</span>
                </li>
            </ul>
            <UiButton block :loading="downloading" data-testid="data-download" @click="download">{{ $t('account.data.download') }}</UiButton>
            <p v-if="failed" class="text-sm text-danger" role="alert" data-testid="data-error">{{ $t('account.data.failed') }}</p>
            <p class="text-sm text-fg-muted">{{ $t('account.data.note') }}</p>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import { exportFileName, type AccountExport } from '#shared/account'

definePageMeta({ middleware: 'auth' })

const ITEMS = ['itemAccount', 'itemProgress', 'itemActivity', 'itemFriends'] as const

const { t } = useI18n()
const { api } = useApi()
const toast = useToast()

useHead({ title: () => t('account.data.pageTitle') })

const downloading = ref(false)
const failed = ref(false)

async function download() {
    failed.value = false
    downloading.value = true
    try {
        const payload = await api<AccountExport>('/api/account/export', { auth: 'required' })
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = exportFileName(payload.exportedAt ?? new Date().toISOString())
        document.body.append(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        toast.show({ message: t('account.data.done'), tone: 'success' })
    }
    catch {
        failed.value = true
    }
    finally {
        downloading.value = false
    }
}
</script>
