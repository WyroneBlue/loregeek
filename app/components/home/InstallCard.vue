<template>
    <!-- cErMu: "Zet Loregeek op je beginscherm". Floats above the bottom nav on
         mobile, sits in the page flow from tablet. Hidden when the app already
         runs standalone, was dismissed recently, or the browser cannot install. -->
    <section
        v-if="mode"
        class="fixed inset-x-3 bottom-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px)+0.75rem)] z-20 flex items-center gap-3 rounded-card border border-border bg-bg-raised py-2.5 ps-3.5 pe-1.5 tablet:static tablet:inset-auto tablet:z-auto"
        :aria-label="$t('install.title', { app: appName })"
        data-testid="install-card"
    >
        <span class="flex size-11 shrink-0 items-center justify-center rounded-control bg-bg" aria-hidden="true">
            <UiLogo decorative class="h-7 w-auto" />
        </span>
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <p class="text-ui font-semibold text-fg">{{ $t('install.title', { app: appName }) }}</p>
            <p class="text-meta text-fg-muted">{{ $t('install.body') }}</p>
        </div>
        <UiButton size="sm" data-testid="install-action" @click="onInstall">
            {{ mode === 'ios' ? $t('install.how') : $t('install.action') }}
        </UiButton>
        <UiIconButton :label="$t('common.dismiss')" :icon="X" size="md" data-testid="install-dismiss" @click="dismiss" />
    </section>

    <UiResponsiveSheet
        :open="stepsOpen"
        :title="$t('install.stepsTitle')"
        dialog-size="lg"
        data-testid="install-steps"
        @update:open="stepsOpen = $event"
    >
        <ol class="flex flex-col gap-3 text-ui text-fg-2">
            <li class="flex items-center gap-3">
                <Share class="size-5 shrink-0 text-accent" aria-hidden="true" />
                {{ $t('install.step1') }}
            </li>
            <li class="flex items-center gap-3">
                <SquarePlus class="size-5 shrink-0 text-accent" aria-hidden="true" />
                {{ $t('install.step2') }}
            </li>
            <li class="flex items-center gap-3">
                <Check class="size-5 shrink-0 text-accent" aria-hidden="true" />
                {{ $t('install.step3') }}
            </li>
        </ol>
        <template #actions="{ close }">
            <UiButton block variant="secondary" @click="close">{{ $t('common.close') }}</UiButton>
        </template>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { Check, Share, SquarePlus, X } from 'lucide-vue-next'

const appName = useRuntimeConfig().public.appName as string
const { mode, install, dismiss } = useInstallPrompt()
const stepsOpen = ref(false)

async function onInstall() {
    if (mode.value === 'ios') {
        stepsOpen.value = true
        return
    }
    await install()
}
</script>
