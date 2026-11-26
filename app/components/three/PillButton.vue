<template>
    <!-- Floating control over a 3D scene (camera buttons, prev/next).
         44px high; with `iconOnly` the label becomes the accessible name. -->
    <component
        :is="to ? NuxtLink : 'button'"
        :to="to"
        :type="to ? undefined : 'button'"
        :aria-label="iconOnly ? label : undefined"
        :disabled="to ? undefined : disabled"
        :class="[
            'inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full border bg-bg-raised/85 text-meta font-semibold transition-colors duration-150 hover:bg-surface disabled:pointer-events-none disabled:opacity-40',
            iconOnly ? 'px-0' : 'px-3',
            active ? 'border-accent text-accent' : 'border-border text-fg',
        ]"
    >
        <component :is="icon" v-if="icon && !trailingIcon" :class="['size-4 shrink-0', mirror && 'rtl:-scale-x-100']" aria-hidden="true" />
        <span v-if="!iconOnly" class="truncate">{{ label }}</span>
        <component :is="icon" v-if="icon && trailingIcon" :class="['size-4 shrink-0', mirror && 'rtl:-scale-x-100']" aria-hidden="true" />
    </component>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { NuxtLink } from '#components'

withDefaults(defineProps<{
    label: string
    icon?: Component
    iconOnly?: boolean
    trailingIcon?: boolean
    /** Flip the icon in right-to-left locales (chevrons). */
    mirror?: boolean
    active?: boolean
    disabled?: boolean
    to?: RouteLocationRaw
}>(), { icon: undefined, to: undefined })
</script>
