<template>
    <figure :class="['flex flex-col items-center gap-2 text-center', size === 'lg' ? 'w-full' : 'w-24']">
        <span
            :class="[
                'flex items-center justify-center rounded-full border',
                size === 'lg' ? 'size-30 border-2' : 'size-18',
                earned ? 'border-accent bg-accent-soft' : 'border-dashed border-border-strong bg-surface',
                pop && 'animate-badge-pop',
            ]"
        >
            <span
                :class="[
                    'flex items-center justify-center rounded-full border',
                    size === 'lg' ? 'size-23' : 'size-14',
                    earned ? 'border-accent-ring-soft' : 'border-transparent',
                ]"
            >
                <component :is="icon" :class="[size === 'lg' ? 'size-10' : 'size-6.5', earned ? 'text-accent' : 'text-fg-muted']" aria-hidden="true" />
            </span>
        </span>
        <figcaption v-if="size === 'md'" class="flex w-full flex-col gap-0.5">
            <span :class="['font-poster text-base font-extrabold uppercase leading-tight break-normal hyphens-auto', earned ? 'text-fg' : 'text-fg-muted']">{{ name }}</span>
            <span v-if="sub" class="text-xs text-balance text-fg-muted">{{ sub }}</span>
            <span class="sr-only">{{ earned ? $t('components.badge.earned') : $t('components.badge.locked') }}</span>
        </figcaption>
        <figcaption v-else class="sr-only">{{ name }}</figcaption>
    </figure>
</template>

<script setup lang="ts">
import { Clapperboard } from 'lucide-vue-next'
import type { Component } from 'vue'

withDefaults(defineProps<{
    name: string
    /** Earned date or progress ("24 nov", "3 van 6"). */
    sub?: string
    earned?: boolean
    icon?: Component
    /** md = grid tile with caption; lg = the medal of the badge sheet / celebration (caption rendered by the parent). */
    size?: 'md' | 'lg'
    /** Pop-in animation (BadgeEarned); reduced motion shortens it. */
    pop?: boolean
}>(), { sub: undefined, icon: () => Clapperboard, size: 'md' })
</script>
