<template>
    <!-- One empty state everywhere (POLISH F8w5ta rule 6): icon, title, one
         sentence, optional action. `sm` for dropdowns and panels inside a page. -->
    <div :class="['flex flex-col items-center text-center', size === 'sm' ? 'gap-2 px-3 py-6' : 'gap-3 px-4 py-10']">
        <component :is="icon" :class="[size === 'sm' ? 'size-8' : 'size-10', 'text-fg-muted']" aria-hidden="true" />
        <component :is="headingTag" :class="['type-display text-fg text-balance', size === 'sm' ? 'text-xl' : 'text-2xl']">{{ title }}</component>
        <p v-if="body" :class="['max-w-sm text-fg-2', size === 'sm' ? 'text-sm' : 'text-ui']">{{ body }}</p>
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
    size?: 'md' | 'sm'
}>(), { body: undefined, icon: () => SearchX, headingTag: 'h2', size: 'md' })
</script>
