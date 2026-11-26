<template>
    <div class="flex w-full max-w-[22.375rem] items-center gap-3 rounded-card border border-border-strong bg-bg-raised py-1.5 ps-3.5 pe-2 shadow-raised">
        <component :is="iconComponent" :class="['size-5 shrink-0', ICON_TONE[tone]]" aria-hidden="true" />
        <p class="min-w-0 flex-1 py-2 text-sm font-medium text-fg">{{ message }}</p>
        <UiButton v-if="actionLabel" variant="ghost" size="sm" class="px-2.5 text-accent!" @click="$emit('action')">
            {{ actionLabel }}
        </UiButton>
    </div>
</template>

<script setup lang="ts">
import { CircleAlert, CircleCheck, Info } from 'lucide-vue-next'
import type { Component } from 'vue'

const props = withDefaults(defineProps<{
    message: string
    tone?: ToastTone
    icon?: Component
    /** Label of the trailing action, e.g. "Undo". */
    actionLabel?: string
}>(), { tone: 'neutral', icon: undefined, actionLabel: undefined })

defineEmits<{ action: [] }>()

const ICON_TONE: Record<ToastTone, string> = {
    neutral: 'text-fg-2',
    success: 'text-watched',
    danger: 'text-danger',
}
const DEFAULT_ICON: Record<ToastTone, Component> = {
    neutral: Info,
    success: CircleCheck,
    danger: CircleAlert,
}

const iconComponent = computed(() => props.icon ?? DEFAULT_ICON[props.tone])
</script>
