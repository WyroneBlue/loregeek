<template>
    <div class="flex flex-col gap-2">
        <!-- Focus moves here on every step change (screen readers hear the new step). -->
        <h1 ref="heading" tabindex="-1" class="type-display text-title leading-none text-fg focus:outline-none desktop:text-[2.6875rem]" data-testid="onboarding-title">{{ title }}</h1>
        <p v-if="body || $slots.body" class="text-ui text-fg-2 desktop:text-base"><slot name="body">{{ body }}</slot></p>
    </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ title: string, body?: string }>(), { body: undefined })

const heading = ref<HTMLElement | null>(null)

onMounted(() => {
    // Skip on the very first render (page load); focus only after navigation between steps.
    if (document.activeElement && document.activeElement !== document.body) heading.value?.focus({ preventScroll: true })
})
</script>
