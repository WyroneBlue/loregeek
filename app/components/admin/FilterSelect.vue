<template>
    <!-- Filter pill (xliJX): a combobox styled as a chip; the visible value is
         the current choice, the label is for assistive tech. -->
    <UiCombobox
        :model-value="model || null"
        :options="options"
        :aria-label="label"
        variant="pill"
        @update:model-value="model = $event ?? ''"
    />
</template>

<script setup lang="ts">
defineProps<{
    label: string
    options: Array<{ value: string, label: string }>
}>()

const model = defineModel<string>({ default: '' })
</script>
