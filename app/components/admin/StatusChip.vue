<template>
    <span :class="['inline-flex min-h-6 items-center whitespace-nowrap rounded-control-inner px-2 text-meta font-semibold', TONE[tone]]">
        <slot />
    </span>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    tone?: 'success' | 'danger' | 'info' | 'warning' | 'neutral'
}>(), { tone: 'neutral' })

const TONE = {
    success: 'bg-watched/15 text-watched',
    danger: 'bg-danger/15 text-danger',
    info: 'bg-queued/15 text-queued',
    warning: 'bg-accent-soft text-accent',
    neutral: 'bg-surface-2 text-fg-2',
} as const
</script>
