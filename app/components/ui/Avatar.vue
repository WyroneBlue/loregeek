<template>
    <span
        :class="[
            'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-strong bg-surface-2 text-fg-muted',
            SIZE[size],
        ]"
    >
        <img
            v-if="src && !failed"
            :src="src"
            :alt="alt"
            class="size-full object-cover"
            loading="lazy"
            decoding="async"
            @error="failed = true"
        >
        <template v-else>
            <CircleUserRound class="size-3/5" aria-hidden="true" />
            <span v-if="alt" class="sr-only">{{ alt }}</span>
        </template>
    </span>
</template>

<script setup lang="ts">
import { CircleUserRound } from 'lucide-vue-next'

withDefaults(defineProps<{
    /** Poster image (the user's chosen favourite poster). */
    src?: string | null
    alt: string
    size?: 'sm' | 'md' | 'lg' | 'xl'
}>(), { src: null, size: 'md' })

const SIZE = { sm: 'size-8', md: 'size-11', lg: 'size-20', xl: 'size-24' } as const
const failed = ref(false)
</script>
