<template>
    <div class="flex flex-col gap-2">
        <div class="flex items-baseline justify-between gap-3">
            <div class="flex items-baseline gap-2">
                <span class="text-sm text-fg-muted">{{ $t('common.lvl') }}</span>
                <span class="type-display text-2xl text-fg">{{ level }}</span>
                <span class="text-sm font-medium text-fg-2">{{ levelName }}</span>
            </div>
            <span class="text-sm tabular-nums text-fg-muted">{{ xp }} {{ $t('common.xp') }}</span>
        </div>
        <UiProgressBar :value="progressXP.current" :max="progressXP.needed" :label="`${$t('common.lvl')} ${level}`" />
        <div class="flex justify-between text-xs tabular-nums text-fg-muted">
            <span>{{ $t('components.progress.valueText', { value: progressXP.current, max: progressXP.needed }) }}</span>
            <span>{{ progressXP.progress }}%</span>
        </div>
    </div>
</template>

<script setup lang="ts">
const props = defineProps<{
    xp: number
    level: number
    levelName: string
}>()

const { getXPForNextLevel } = useXP()

const progressXP = computed(() => getXPForNextLevel(props.xp))
</script>
