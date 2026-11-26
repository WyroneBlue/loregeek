<template>
    <div class="flex flex-col gap-2">
        <h1 class="type-display text-title leading-none text-fg desktop:text-[2.375rem]" data-testid="auth-title">{{ title }}</h1>
        <p v-if="body" class="text-ui text-fg-2">{{ body }}</p>
    </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ title: string, body?: string }>(), { body: undefined })
</script>
