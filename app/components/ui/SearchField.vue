<template>
    <form role="search" class="relative" @submit.prevent="$emit('submit', model)">
        <label :for="inputId" class="sr-only">{{ label ?? $t('components.search.label') }}</label>
        <Search class="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-fg-2" aria-hidden="true" />
        <input
            :id="inputId"
            v-model="model"
            type="search"
            enterkeyhint="search"
            autocomplete="off"
            :placeholder="placeholder ?? $t('components.search.placeholder')"
            :class="[
                'h-11 w-full rounded-control border ps-9 pe-3 text-sm text-fg placeholder:text-fg-2 transition-colors duration-150',
                tone === 'overlay' ? 'border-border bg-overlay' : 'border-transparent bg-surface-2',
                'hover:border-border-strong',
            ]"
        >
    </form>
</template>

<script setup lang="ts">
import { Search } from 'lucide-vue-next'

withDefaults(defineProps<{
    label?: string
    placeholder?: string
    /** `overlay` sits on top of imagery (desktop hero nav). */
    tone?: 'surface' | 'overlay'
}>(), { label: undefined, placeholder: undefined, tone: 'surface' })

defineEmits<{ submit: [query: string] }>()

const model = defineModel<string>({ default: '' })
const inputId = `search-${useId()}`
</script>
