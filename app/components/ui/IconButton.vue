<template>
    <component
        :is="to ? NuxtLink : 'button'"
        :to="to"
        :type="to ? undefined : 'button'"
        :disabled="to ? undefined : disabled"
        :aria-label="label"
        :data-tooltip="label"
        :class="[
            'relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg-2 transition-colors duration-150',
            'hover:bg-surface-2/50 hover:text-fg active:bg-surface-2 disabled:pointer-events-none disabled:opacity-40',
        ]"
    >
        <component :is="icon" :class="[iconSize, mirror && 'rtl:-scale-x-100']" aria-hidden="true" />
        <span v-if="dot" class="absolute end-2.5 top-2.5 size-2.5 rounded-full border-2 border-bg-raised bg-accent" aria-hidden="true" />
    </component>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { NuxtLink } from '#components'

const props = withDefaults(defineProps<{
    /** Accessible name; required because the button has no visible text. */
    label: string
    icon: Component
    to?: RouteLocationRaw
    size?: 'sm' | 'md' | 'lg'
    disabled?: boolean
    /** Small accent dot (e.g. unread notifications). */
    dot?: boolean
    /** Flip the icon in right-to-left locales (back arrows). */
    mirror?: boolean
}>(), { to: undefined, size: 'lg' })

const iconSize = computed(() => ({ sm: 'size-4.5', md: 'size-5', lg: 'size-5.5' })[props.size])
</script>
