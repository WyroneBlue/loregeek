<template>
    <!-- DXUky: celebration for a newly awarded badge (one at a time, queued
         in the badges store). The medal pops in once; with reduced motion it
         simply appears. One primary action; "Deel dit" (ghost) opens the share card. -->
    <UiDialog
        v-if="isDesktop && code"
        :open="!!code"
        :title="name(code)"
        data-testid="badge-earned"
        @update:open="onOpen"
    >
        <div class="flex flex-col items-center gap-3 text-center">
            <UiBadgeMedal :name="name(code)" earned :icon="medalIcon" size="lg" pop />
            <p class="text-base text-fg-muted">{{ $t('badges.celebrate.meta', { xp: XP_VALUES.badge }) }}</p>
            <p class="text-ui text-fg-2">{{ earnedLine(code) }}</p>
        </div>
        <template #actions="{ close }">
            <ShareButton variant="ghost" :milestone="{ kind: 'badge', code }" data-testid="badge-share">{{ $t('badges.celebrate.share') }}</ShareButton>
            <UiButton @click="close">{{ $t('badges.celebrate.continue') }}</UiButton>
        </template>
    </UiDialog>
    <UiSheet
        v-else-if="code"
        :open="!!code"
        data-testid="badge-earned"
        @update:open="onOpen"
    >
        <template #header="{ titleId }">
            <div class="flex flex-col items-center gap-4 pt-4 text-center">
                <UiBadgeMedal :name="name(code)" earned :icon="medalIcon" size="lg" pop />
                <h2 :id="titleId" class="type-display text-[2rem] leading-none text-fg text-balance">{{ name(code) }}</h2>
            </div>
        </template>
        <div class="flex flex-col items-center gap-3 text-center">
            <p class="text-base text-fg-muted">{{ $t('badges.celebrate.meta', { xp: XP_VALUES.badge }) }}</p>
            <p class="text-ui text-fg-2">{{ earnedLine(code) }}</p>
        </div>
        <template #footer="{ close }">
            <div class="flex flex-col gap-2">
                <UiButton block @click="close">{{ $t('badges.celebrate.continue') }}</UiButton>
                <ShareButton variant="ghost" block :milestone="{ kind: 'badge', code }" data-testid="badge-share">{{ $t('badges.celebrate.share') }}</ShareButton>
            </div>
        </template>
    </UiSheet>
</template>

<script setup lang="ts">
import { XP_VALUES } from '#shared/xp'
import { badges } from '~/data/catalog'
import { badgeIcon } from '~/utils/badgeIcons'

const store = useBadgesStore()
const { name, earnedLine } = useBadges()
const { width } = useViewport()
const isDesktop = computed(() => width.value >= 1200)

const code = computed(() => store.celebrate[0] ?? null)
const medalIcon = computed(() => badgeIcon(badges.find(badge => badge.code === code.value)?.icon ?? ''))

function onOpen(open: boolean) {
    if (!open) store.dismissCelebration()
}
</script>
