<template>
    <!-- "Hier ben je" card (w6jgO, UrceJ, sezDc): the next title to watch. -->
    <div class="rounded-card border border-accent bg-surface py-3 ps-3 pe-1 desktop:ps-4 desktop:pe-2" data-testid="here-marker">
        <p class="flex items-center gap-1.5 text-meta font-semibold text-accent">
            <Play class="hidden size-3.5 desktop:block" aria-hidden="true" />
            <span>{{ label }}</span>
        </p>
        <slot />
    </div>
</template>

<script setup lang="ts">
import { Play } from 'lucide-vue-next'

defineProps<{
    label: string
}>()
</script>
