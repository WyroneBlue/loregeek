<template>
    <!-- The button is the 44px touch target; the visible pill is 36px. -->
    <button
        type="button"
        :aria-pressed="selected"
        :disabled="disabled"
        class="group inline-flex min-h-11 min-w-11 items-center justify-center disabled:pointer-events-none disabled:opacity-40"
        @click="$emit('update:selected', !selected)"
    >
        <span
            :class="[
                'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-meta font-medium transition-colors duration-150',
                selected
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-transparent bg-surface-2 text-fg-2 group-hover:bg-surface-hover',
            ]"
        >
            <Check v-if="selected" class="size-3.5" aria-hidden="true" />
            <slot />
        </span>
    </button>
</template>

<script setup lang="ts">
import { Check } from 'lucide-vue-next'

defineProps<{
    selected?: boolean
    disabled?: boolean
}>()

defineEmits<{
    'update:selected': [value: boolean]
}>()
</script>
