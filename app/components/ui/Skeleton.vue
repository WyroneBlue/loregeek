<template>
    <!-- Decorative placeholder; the loading state is announced by the caller. -->
    <div v-if="variant === 'row'" class="flex items-center gap-3.5 py-2" aria-hidden="true">
        <div class="h-18 w-12 shrink-0 animate-pulse rounded-poster bg-surface-2" />
        <div class="flex min-w-0 flex-1 flex-col gap-2">
            <div class="h-3.5 w-44 max-w-full animate-pulse rounded-control-inner bg-surface-2" />
            <div class="h-3 w-30 max-w-full animate-pulse rounded-control-inner bg-surface" />
        </div>
        <div class="me-2 size-7 shrink-0 animate-pulse rounded-full bg-surface" />
    </div>
    <div
        v-else
        aria-hidden="true"
        :class="[
            'animate-pulse bg-surface-2',
            variant === 'circle' ? 'rounded-full' : variant === 'poster' ? 'aspect-[2/3] rounded-poster' : 'rounded-control-inner',
        ]"
    />
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    /** `row` mirrors a title row; others take their size from classes. */
    variant?: 'block' | 'circle' | 'poster' | 'row'
}>(), { variant: 'block' })
</script>
