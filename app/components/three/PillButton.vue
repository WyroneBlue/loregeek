<template>
    <!-- Control over or around a 3D scene (camera buttons, prev/next).
         44px high; with `iconOnly` the label becomes the accessible name.
         `surface`: on a solid panel or dock (3D timeline v2) instead of
         floating over the scene. -->
    <component
        :is="to ? NuxtLink : 'button'"
        :to="to"
        :type="to ? undefined : 'button'"
        :aria-label="iconOnly ? label : undefined"
        :data-tooltip="iconOnly ? label : undefined"
        :disabled="to ? undefined : disabled"
        :class="[
            'inline-flex h-11 min-w-11 shrink-0 items-center gap-1.5 rounded-full border text-meta font-semibold transition-colors duration-150 disabled:pointer-events-none disabled:opacity-40',
            surface ? 'bg-surface hover:bg-surface-hover' : 'bg-bg-raised/85 hover:bg-surface',
            iconOnly ? 'px-0' : 'px-3',
            { start: 'justify-start', center: 'justify-center', end: 'justify-end' }[align],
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
    surface?: boolean
    to?: RouteLocationRaw
    /** Content alignment when the button is wider than its content (previous: start, next: end). */
    align?: 'start' | 'center' | 'end'
}>(), { icon: undefined, to: undefined, align: 'center' })
</script>
