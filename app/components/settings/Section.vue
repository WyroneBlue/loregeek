<template>
    <!-- One settings group (zJDEI / FXCI5): heading, a card of rows with
         dividers, and an optional note under the card. -->
    <section class="flex flex-col gap-3" :aria-labelledby="headingId">
        <h2 :id="headingId" class="text-base font-semibold text-fg-2 desktop:type-display desktop:text-[1.75rem] desktop:leading-none desktop:text-fg">{{ title }}</h2>
        <div class="flex flex-col divide-y divide-border overflow-hidden rounded-card bg-surface">
            <slot />
        </div>
        <p v-if="$slots.note" class="text-sm text-fg-muted">
            <slot name="note" />
        </p>
    </section>
</template>

<script setup lang="ts">
defineProps<{ title: string }>()
const headingId = `settings-section-${useId()}`
</script>
