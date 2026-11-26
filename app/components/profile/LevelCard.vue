<template>
    <!-- Level card (sYP7n / t7WkIb): level name, level number, XP and what the next level takes. -->
    <section class="flex flex-col gap-3 rounded-card bg-surface p-6" data-testid="level-card" :aria-label="$t('profile.levelProgress', { level })">
        <div class="flex items-baseline gap-3">
            <p class="type-display text-[2.5rem] leading-none text-accent">{{ $t(`profile.levelNames.${name}`) }}</p>
            <p class="text-base font-medium text-fg-2">{{ $t('profile.level', { level }) }}</p>
            <p class="ms-auto text-base font-medium tabular-nums text-fg-2">{{ $t('profile.xp', { xp }) }}</p>
        </div>
        <UiProgressBar :value="current" :max="needed" :label="$t('profile.levelProgress', { level })" />
        <p class="text-ui text-fg-muted desktop:text-sm">
            {{ $t('profile.xpToNext', { xp: needed - current, level: level + 1, movie: XP_VALUES.movie, series: XP_VALUES.series }) }}
        </p>
    </section>
</template>

<script setup lang="ts">
import { XP_VALUES } from '#shared/xp'

defineProps<{
    name: string
    level: number
    xp: number
    current: number
    needed: number
}>()
</script>
