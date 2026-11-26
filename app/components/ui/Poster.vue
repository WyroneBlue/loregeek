<template>
    <div :class="['relative aspect-[2/3] shrink-0 overflow-hidden rounded-poster bg-surface-2', SIZE[size]]">
        <img
            v-if="src && !failed"
            :src="src"
            :alt="alt"
            class="size-full object-cover"
            :loading="eager ? 'eager' : 'lazy'"
            decoding="async"
            @error="failed = true"
        >
        <div v-else class="flex size-full items-center justify-center text-fg-muted">
            <Film class="size-1/3 max-h-8 max-w-8" aria-hidden="true" />
            <span v-if="alt" class="sr-only">{{ alt }}</span>
        </div>
        <slot />
    </div>
</template>

<script setup lang="ts">
import { Film } from 'lucide-vue-next'

withDefaults(defineProps<{
    src: string | null | undefined
    /** Empty string when the poster sits next to its visible title (decorative). */
    alt: string
    /** row = 48x72 (title rows); fill = width from the parent. */
    size?: 'row' | 'sm' | 'md' | 'lg' | 'fill'
    eager?: boolean
}>(), { size: 'md' })

const SIZE = {
    row: 'w-12',
    sm: 'w-20',
    md: 'w-32',
    lg: 'w-48',
    fill: 'w-full',
} as const

const failed = ref(false)
</script>
