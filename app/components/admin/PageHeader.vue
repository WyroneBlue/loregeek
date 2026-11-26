<template>
    <header class="flex flex-col gap-4 tablet:flex-row tablet:items-end tablet:justify-between">
        <div class="flex min-w-0 flex-col gap-1">
            <NuxtLink
                v-if="backTo"
                :to="backTo"
                class="-ms-1 mb-3 inline-flex min-h-11 w-fit items-center gap-2 rounded-control-inner px-1 text-ui text-fg-2 hover:text-fg"
                data-testid="admin-back"
            >
                <ArrowLeft class="size-4.5 rtl:-scale-x-100" aria-hidden="true" />
                {{ backLabel }}
            </NuxtLink>
            <h1 class="type-display text-[2.5rem] leading-none text-fg desktop:text-[3rem]">{{ title }}</h1>
            <p v-if="subtitle" class="text-ui text-fg-2">{{ subtitle }}</p>
        </div>
        <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-3">
            <slot name="actions" />
        </div>
    </header>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'

defineProps<{
    title: string
    subtitle?: string
    backTo?: RouteLocationRaw
    backLabel?: string
}>()
</script>
