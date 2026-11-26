<template>
    <!-- LYouF: "Je bent gezien". A sheet with the eye, one line, the badge reward
         (accounts only; guests are told how to get it) and one primary action. -->
    <UiSheet :open="moment === 'the_watcher'" data-testid="watcher-moment" @update:open="onOpen">
        <template #header="{ titleId }">
            <div class="flex flex-col items-center gap-4 pt-4 text-center">
                <span class="flex size-30 items-center justify-center rounded-full border-2 border-accent bg-accent-soft">
                    <Eye class="size-14 text-accent" aria-hidden="true" />
                </span>
                <h2 :id="titleId" class="type-display text-[2.75rem] leading-[0.95] text-fg text-balance">{{ $t('extras.watcher.title') }}</h2>
            </div>
        </template>
        <div class="flex flex-col items-center gap-4 text-center">
            <p class="text-base text-fg-2">{{ $t('extras.watcher.body') }}</p>
            <UiBadgeMedal v-if="signedIn" :name="badgeName('watcher_found')" :sub="$t('extras.watcher.xp', { xp: XP_VALUES.badge })" earned :icon="Eye" data-testid="watcher-reward" />
            <p v-else class="text-meta text-fg-muted" data-testid="watcher-guest-note">{{ $t('extras.watcher.guest', { xp: XP_VALUES.badge }) }}</p>
        </div>
        <template #footer="{ close }">
            <UiButton block @click="close">{{ $t('extras.watcher.continue') }}</UiButton>
        </template>
    </UiSheet>
</template>

<script setup lang="ts">
import { Eye } from 'lucide-vue-next'
import { XP_VALUES } from '#shared/xp'

const moment = useExtraMoment()
const badges = useBadgesStore()
const { name: badgeName } = useBadges()
const signedIn = computed(() => !badges.isGuest)

function onOpen(open: boolean) {
    if (!open && moment.value === 'the_watcher') moment.value = null
}
</script>
