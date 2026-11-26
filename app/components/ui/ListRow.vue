<template>
    <!-- Row tap opens `to`; the trailing slot (e.g. StatusCheck) is a separate
         target so interactive elements are never nested. -->
    <div class="flex items-center gap-3.5 py-2">
        <component
            :is="to ? NuxtLink : 'div'"
            :to="to"
            class="flex min-h-11 min-w-0 flex-1 items-center gap-3.5 rounded-control-inner"
        >
            <slot name="leading" />
            <div class="flex min-w-0 flex-1 flex-col gap-1">
                <span class="truncate text-base font-semibold text-fg">{{ title }}</span>
                <span v-if="meta" class="truncate text-meta text-fg-muted">{{ meta }}</span>
                <slot name="status" />
            </div>
        </component>
        <slot name="trailing" />
    </div>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import { NuxtLink } from '#components'

withDefaults(defineProps<{
    title: string
    meta?: string
    to?: RouteLocationRaw
}>(), { meta: undefined, to: undefined })
</script>
