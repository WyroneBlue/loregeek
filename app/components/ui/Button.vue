<template>
    <component
        :is="to ? NuxtLink : 'button'"
        :to="to"
        :type="to ? undefined : type"
        :disabled="to ? undefined : isDisabled"
        :aria-disabled="to && isDisabled ? 'true' : undefined"
        :aria-busy="loading ? 'true' : undefined"
        :data-variant="variant"
        :data-force="forceState"
        :class="[
            'relative inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-control px-5 text-ui font-semibold whitespace-nowrap',
            'transition-colors duration-150 disabled:pointer-events-none aria-disabled:pointer-events-none',
            disabled && 'opacity-40',
            size === 'md' ? 'h-12' : 'h-11 text-sm',
            block && 'w-full',
            variantClass,
        ]"
    >
        <span :class="['inline-flex items-center gap-2', loading && 'invisible']">
            <component :is="icon" v-if="icon" class="size-4.5 shrink-0" aria-hidden="true" />
            <slot />
        </span>
        <span v-if="loading" class="absolute inset-0 inline-flex items-center justify-center">
            <LoaderCircle class="size-5 animate-spin" aria-hidden="true" />
            <span class="sr-only">{{ $t('components.button.loading') }}</span>
        </span>
    </component>
</template>

<script setup lang="ts">
import { LoaderCircle } from 'lucide-vue-next'
import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { NuxtLink } from '#components'

const props = withDefaults(defineProps<{
    /** danger = the one confirming button of a destructive flow (delete account). */
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
    size?: 'md' | 'sm'
    type?: 'button' | 'submit' | 'reset'
    to?: RouteLocationRaw
    icon?: Component
    loading?: boolean
    disabled?: boolean
    block?: boolean
    /** Gallery only: render a hover/pressed state statically. */
    forceState?: 'hover' | 'pressed'
}>(), {
    variant: 'primary',
    size: 'md',
    type: 'button',
    to: undefined,
    icon: undefined,
    forceState: undefined,
})

const isDisabled = computed(() => props.disabled || props.loading)

// "Uit" (disabled) = 40% opacity and no pointer events, so no hover.
const VARIANT_CLASSES = {
    primary: 'bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-pressed data-[force=hover]:bg-accent-hover data-[force=pressed]:bg-accent-pressed',
    secondary: 'border border-border bg-surface-2 text-fg hover:bg-surface-hover active:bg-surface data-[force=hover]:bg-surface-hover data-[force=pressed]:bg-surface',
    danger: 'bg-danger text-bg hover:bg-danger/90 active:bg-danger/80 data-[force=hover]:bg-danger/90 data-[force=pressed]:bg-danger/80',
    ghost: 'bg-transparent text-fg-2 hover:bg-surface-2/50 active:bg-surface-2 data-[force=hover]:bg-surface-2/50 data-[force=pressed]:bg-surface-2',
} as const

const variantClass = computed(() => VARIANT_CLASSES[props.variant])
</script>
