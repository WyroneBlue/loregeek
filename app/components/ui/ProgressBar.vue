<template>
    <div
        role="progressbar"
        :aria-valuenow="clamped"
        aria-valuemin="0"
        :aria-valuemax="max"
        :aria-valuetext="$t('components.progress.valueText', { value: clamped, max })"
        :aria-label="label"
        class="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
    >
        <div
            class="h-full rounded-full bg-accent transition-[inline-size] duration-500 ease-out"
            :style="{ inlineSize: `${percent}%` }"
        />
    </div>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
    value: number
    max?: number
    /** Accessible name, e.g. "Fase 1". */
    label?: string
}>(), { max: 100, label: undefined })

const clamped = computed(() => Math.min(props.max, Math.max(0, props.value)))
const percent = computed(() => (props.max > 0 ? (clamped.value / props.max) * 100 : 0))
</script>
