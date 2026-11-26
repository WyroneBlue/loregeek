<template>
    <!-- 48x28 track inside a 48x44 touch target. Name it with `label`, a
         wrapping <label>, or aria-labelledby. -->
    <button
        type="button"
        role="switch"
        :aria-checked="modelValue"
        :aria-label="label"
        :disabled="disabled"
        class="group inline-flex h-11 w-12 shrink-0 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-40"
        @click="$emit('update:modelValue', !modelValue)"
    >
        <span
            :class="[
                'flex h-7 w-12 items-center rounded-full border p-0.5 transition-colors duration-200',
                modelValue ? 'justify-end border-accent bg-accent' : 'justify-start border-border-strong bg-surface-2',
            ]"
        >
            <span
                :class="[
                    'size-5.5 rounded-full transition-colors duration-200',
                    modelValue ? 'bg-on-accent' : 'bg-fg-muted group-hover:bg-fg-2',
                ]"
            />
        </span>
    </button>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    modelValue: boolean
    label?: string
    disabled?: boolean
    /** Kept for legacy callers; both sizes render the design's 48x28 switch. */
    size?: 'sm' | 'md'
}>(), { label: undefined, size: 'md' })

defineEmits<{
    'update:modelValue': [value: boolean]
}>()
</script>
