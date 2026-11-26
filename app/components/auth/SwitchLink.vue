<template>
    <!-- "Nog geen account? Maak er een" / "Al een account? Inloggen". -->
    <p class="flex flex-wrap items-center gap-1 text-sm text-fg-2">
        <span>{{ text }}</span>
        <NuxtLink :to="to" class="inline-flex min-h-11 items-center rounded-control-inner px-1 font-semibold text-accent hover:text-accent-hover">{{ action }}</NuxtLink>
    </p>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

defineProps<{ text: string, action: string, to: RouteLocationRaw }>()
</script>
