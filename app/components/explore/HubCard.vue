<template>
    <!-- One entry on the Ontdek hub (m5Zfm row card / OCyUX column card).
         The whole card is the link. -->
    <NuxtLink
        :to="to"
        class="group flex items-center gap-3.5 rounded-card bg-surface py-4 ps-4 pe-3 transition-colors duration-150 hover:bg-surface-hover desktop:h-full desktop:flex-col desktop:items-start desktop:gap-2.5 desktop:p-6"
        :data-testid="testid"
    >
        <span class="flex size-11 shrink-0 items-center justify-center rounded-control bg-accent-soft">
            <component :is="icon" class="size-5.5 text-accent" aria-hidden="true" />
        </span>
        <span class="flex min-w-0 flex-1 flex-col gap-0.5 desktop:w-full desktop:gap-2.5">
            <!-- Mobile: title and body, the meta at the end before the chevron. Desktop: title and meta on one row, body below. -->
            <span class="flex items-end justify-between gap-3">
                <span class="font-poster text-2xl leading-none font-extrabold text-fg uppercase desktop:text-[1.875rem] desktop:tracking-display">{{ title }}</span>
                <span v-if="meta" class="hidden shrink-0 text-meta font-semibold whitespace-nowrap text-fg-2 desktop:inline" data-testid="hub-card-meta">{{ meta }}</span>
            </span>
            <span class="text-meta text-fg-muted desktop:text-sm">{{ body }}</span>
        </span>
        <span v-if="meta" class="shrink-0 text-meta font-semibold whitespace-nowrap text-fg-2 desktop:hidden">{{ meta }}</span>
        <ChevronRight class="size-5 shrink-0 text-fg-muted rtl:-scale-x-100 desktop:hidden" aria-hidden="true" />
    </NuxtLink>
</template>

<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import type { Component } from 'vue'

withDefaults(defineProps<{
    to: string
    icon: Component
    title: string
    body: string
    meta?: string
    testid?: string
}>(), { meta: undefined, testid: undefined })
</script>
