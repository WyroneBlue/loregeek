<template>
    <div class="flex flex-col items-center gap-3 px-4 py-10 text-center">
        <component :is="icon" class="size-10 text-fg-muted" aria-hidden="true" />
        <component :is="headingTag" class="type-display text-2xl text-fg text-balance">{{ title }}</component>
        <p v-if="body" class="max-w-sm text-ui text-fg-2">{{ body }}</p>
        <div v-if="$slots.action" class="mt-1">
            <slot name="action" />
        </div>
    </div>
</template>

<script setup lang="ts">
import { SearchX } from 'lucide-vue-next'
import type { Component } from 'vue'

withDefaults(defineProps<{
    title: string
    body?: string
    icon?: Component
    headingTag?: 'h1' | 'h2' | 'h3' | 'p'
}>(), { body: undefined, icon: () => SearchX, headingTag: 'h2' })
</script>
