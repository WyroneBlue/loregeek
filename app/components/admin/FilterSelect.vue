<template>
    <!-- Filter pill (xliJX): a native select styled as a chip; the visible
         value is the current choice, the label is for assistive tech. -->
    <label class="relative inline-flex">
        <span class="sr-only">{{ label }}</span>
        <select
            v-model="model"
            :class="[
                'h-11 appearance-none rounded-full border ps-4 pe-9 text-sm font-medium transition-colors duration-150',
                model ? 'border-accent bg-accent-soft text-accent' : 'border-border bg-surface-2 text-fg hover:bg-surface-hover',
            ]"
        >
            <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
        <ChevronDown class="pointer-events-none absolute inset-y-0 end-3 my-auto size-4 text-fg-2" aria-hidden="true" />
    </label>
</template>

<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'

defineProps<{
    label: string
    options: Array<{ value: string, label: string }>
}>()

const model = defineModel<string>({ default: '' })
</script>
