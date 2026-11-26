<template>
    <div class="flex items-center gap-3 rounded-card border border-border bg-surface py-1.5 ps-3.5 pe-1">
        <component :is="icon" class="size-5 shrink-0 text-fg-2" aria-hidden="true" />
        <p class="min-w-0 flex-1 py-2 text-sm text-fg">
            <slot />
        </p>
        <UiButton v-if="actionLabel" variant="ghost" size="sm" class="px-2.5 text-accent!" :to="actionTo" @click="$emit('action')">
            {{ actionLabel }}
        </UiButton>
        <UiIconButton v-if="dismissible" :label="$t('common.dismiss')" :icon="X" size="sm" @click="$emit('dismiss')" />
    </div>
</template>

<script setup lang="ts">
import { Info, X } from 'lucide-vue-next'
import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

withDefaults(defineProps<{
    icon?: Component
    actionLabel?: string
    actionTo?: RouteLocationRaw
    dismissible?: boolean
}>(), { icon: () => Info, actionLabel: undefined, actionTo: undefined })

defineEmits<{ action: [], dismiss: [] }>()
</script>
