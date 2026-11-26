<template>
    <figure class="flex w-24 flex-col items-center gap-2 text-center">
        <span
            :class="[
                'flex size-18 items-center justify-center rounded-full border',
                earned ? 'border-accent bg-accent-soft' : 'border-border-strong bg-surface',
            ]"
        >
            <span
                :class="[
                    'flex size-14 items-center justify-center rounded-full border',
                    earned ? 'border-accent-ring-soft' : 'border-transparent',
                ]"
            >
                <component :is="icon" :class="['size-6.5', earned ? 'text-accent' : 'text-fg-muted']" aria-hidden="true" />
            </span>
        </span>
        <figcaption class="flex w-full flex-col gap-0.5">
            <span :class="['font-poster text-base font-extrabold uppercase leading-tight break-words', earned ? 'text-fg' : 'text-fg-muted']">{{ name }}</span>
            <span v-if="sub" class="text-xs text-fg-muted">{{ sub }}</span>
            <span class="sr-only">{{ earned ? $t('components.badge.earned') : $t('components.badge.locked') }}</span>
        </figcaption>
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
}>(), { sub: undefined, icon: () => Clapperboard })
</script>
