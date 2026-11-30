<template>
    <!-- DXUky: celebration for a newly awarded badge (one at a time, queued
         in the badges store). The medal pops in once; with reduced motion it
         simply appears. One primary action; "Deel dit" (ghost) opens the share card.
         After two dismissals "Alles overslaan" closes the rest of the queue at once.
         `shown` keeps the last badge mounted while the exit animation runs. -->
    <UiDialog
        v-if="isDesktop && shown"
        :open="!!code"
        :title="name(shown)"
        data-testid="badge-earned"
        @update:open="onOpen"
        @closed="onClosed"
    >
        <div class="flex flex-col items-center gap-3 text-center">
            <UiBadgeMedal :name="name(shown)" earned :icon="medalIcon" size="lg" pop />
            <p class="text-base text-fg-muted">{{ $t('badges.celebrate.meta', { xp: XP_VALUES.badge }) }}</p>
            <p class="text-ui text-fg-2">{{ earnedLine(shown) }}</p>
        </div>
        <template #actions="{ close }">
            <ShareButton variant="ghost" :milestone="{ kind: 'badge', code: shown }" data-testid="badge-share">{{ $t('badges.celebrate.share') }}</ShareButton>
            <UiButton @click="close">{{ $t('badges.celebrate.continue') }}</UiButton>
            <UiButton v-if="skipCount" variant="secondary" block data-testid="badge-skip-all" @click="store.skipCelebrations()">{{ $t('badges.celebrate.skipAll', { n: skipCount }) }}</UiButton>
        </template>
    </UiDialog>
    <UiSheet
        v-else-if="shown"
        :open="!!code"
        data-testid="badge-earned"
        @update:open="onOpen"
        @closed="onClosed"
    >
        <template #header="{ titleId }">
            <div class="flex flex-col items-center gap-4 pt-4 text-center">
                <UiBadgeMedal :name="name(shown)" earned :icon="medalIcon" size="lg" pop />
                <h2 :id="titleId" class="type-display text-[1.625rem] leading-tight text-fg text-balance">{{ name(shown) }}</h2>
            </div>
        </template>
        <div class="flex flex-col items-center gap-3 text-center">
            <p class="text-base text-fg-muted">{{ $t('badges.celebrate.meta', { xp: XP_VALUES.badge }) }}</p>
            <p class="text-ui text-fg-2">{{ earnedLine(shown) }}</p>
        </div>
        <template #footer="{ close }">
            <!-- Skip goes on top: the sheet is anchored at the bottom, so the
                 other buttons stay under the thumb when it appears. -->
            <div class="flex flex-col gap-2">
                <UiButton v-if="skipCount" variant="secondary" block data-testid="badge-skip-all" @click="store.skipCelebrations()">{{ $t('badges.celebrate.skipAll', { n: skipCount }) }}</UiButton>
                <UiButton block @click="close">{{ $t('badges.celebrate.continue') }}</UiButton>
                <ShareButton variant="ghost" block :milestone="{ kind: 'badge', code: shown }" data-testid="badge-share">{{ $t('badges.celebrate.share') }}</ShareButton>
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
/** The badge on screen; stays set until the exit animation has finished. */
const shown = ref<string | null>(code.value)
watch(code, (value) => {
    if (value) shown.value = value
})
/** Badges the skip button closes (0 = no button); kept during the exit animation, like `shown`. */
const skipCount = ref(0)
watch(() => store.celebrate.length, (length) => {
    if (length > 0) skipCount.value = store.canSkipAll ? length : 0
}, { immediate: true })
const medalIcon = computed(() => badgeIcon(badges.find(badge => badge.code === shown.value)?.icon ?? ''))

function onClosed() {
    if (code.value) return
    shown.value = null
    skipCount.value = 0
}

function onOpen(open: boolean) {
    if (!open) store.dismissCelebration()
}
</script>
