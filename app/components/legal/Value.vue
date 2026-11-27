<template>
    <!-- A value inside the legal texts. While it is still an unfilled "[...]"
         placeholder (contact e-mail, controller name) it renders as a
         highlighted mark, so it cannot be missed before release. -->
    <mark
        v-if="isPlaceholder"
        class="rounded-control-inner border border-accent bg-accent-soft px-1 font-semibold text-accent"
        data-testid="legal-placeholder"
    >{{ value }}</mark>
    <template v-else>{{ value }}</template>
</template>

<script setup lang="ts">
const props = defineProps<{ value: string }>()

const isPlaceholder = computed(() => /^\[.+\]$/.test(props.value))
</script>
