<template>
    <!-- LocationChip (kVwru): place, "+N meer" or a locked place (Gn1gI, lock
         icon + "Verborgen plek"). The link or button is the 44 px target; the
         visible pill is 36 px. -->
    <component
        :is="to ? NuxtLink : 'button'"
        :to="to"
        :replace="to ? replace : undefined"
        :type="to ? undefined : 'button'"
        :aria-current="current ? 'page' : undefined"
        :aria-expanded="kind === 'more' && !to ? expanded : undefined"
        class="group inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full"
        data-testid="location-chip"
        :data-kind="kind"
        :data-current="current ? 'true' : undefined"
    >
        <span
            :class="[
                'inline-flex h-9 items-center rounded-full border text-meta font-medium whitespace-nowrap transition-colors duration-150',
                kind === 'more' ? 'gap-1 ps-3.5 pe-2.5' : kind === 'locked' ? 'gap-1.5 ps-3 pe-3.5' : 'gap-1.5 px-3.5',
                current
                    ? 'border-accent bg-accent-soft text-accent'
                    : kind === 'more'
                        ? 'border-border-strong bg-transparent text-fg-2 group-hover:bg-surface-hover'
                        : ['border-transparent bg-surface-2 group-hover:bg-surface-hover', kind === 'locked' ? 'text-fg-2' : 'text-fg'],
            ]"
        >
            <Lock v-if="kind === 'locked'" class="size-3.5 shrink-0" aria-hidden="true" />
            <span>{{ label }}</span>
            <span v-if="parent && kind === 'place'" :class="['text-xs font-normal', current ? 'text-accent' : 'text-fg-muted']">{{ parent }}</span>
            <ChevronDown v-if="kind === 'more'" :class="['size-4 shrink-0 transition-transform duration-150', expanded && 'rotate-180']" aria-hidden="true" />
        </span>
    </component>
</template>

<script setup lang="ts">
import { ChevronDown, Lock } from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'
import { NuxtLink } from '#components'

withDefaults(defineProps<{
    kind?: 'place' | 'more' | 'locked'
    label: string
    /** Muted second word after a place ("Aarde" for a pin on Earth). */
    parent?: string | null
    /** Link target; without it the chip is a button (the "+N meer" toggle). */
    to?: RouteLocationRaw
    /** Replace the history entry (switching between places of one title). */
    replace?: boolean
    /** The place on screen right now. */
    current?: boolean
    /** "+N meer" is expanded. */
    expanded?: boolean
}>(), { kind: 'place', parent: null, to: undefined, replace: false, current: false, expanded: false })
</script>
