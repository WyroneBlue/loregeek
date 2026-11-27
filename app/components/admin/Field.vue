<template>
    <!-- One labelled admin form field: input, select or textarea, with an
         inline error (hard validation), warning (editorial) or hint. -->
    <div class="flex min-w-0 flex-col gap-1.5" :data-field="name">
        <label :for="fieldId" class="text-sm font-medium text-fg-2">{{ label }}</label>
        <UiCombobox
            v-if="options"
            :id="fieldId"
            :model-value="model || null"
            :options="options"
            variant="form"
            :disabled="disabled"
            :invalid="!!error"
            :warning="!error && !!warning"
            :aria-describedby="messageId"
            :test-id="`admin-${name}`"
            @update:model-value="model = $event ?? ''"
        />
        <textarea
            v-else-if="multiline"
            :id="fieldId"
            v-model="model"
            :name="name"
            :rows="rows"
            :placeholder="placeholder"
            :disabled="disabled"
            :aria-invalid="error ? 'true' : undefined"
            :aria-describedby="messageId"
            :class="[controlClass, 'h-auto min-h-24 py-3 leading-relaxed', mono && 'font-mono text-sm']"
        />
        <input
            v-else
            :id="fieldId"
            v-model="model"
            :type="type"
            :name="name"
            :placeholder="placeholder"
            :inputmode="type === 'number' ? 'numeric' : undefined"
            :disabled="disabled"
            :aria-invalid="error ? 'true' : undefined"
            :aria-describedby="messageId"
            :class="controlClass"
        >
        <AdminFieldMessage :id="messageId" :error="error" :warning="warning" :hint="hint" />
    </div>
</template>

<script setup lang="ts">
import type { FieldMessage } from '~/utils/adminForm'

const props = withDefaults(defineProps<{
    label: string
    name: string
    type?: 'text' | 'number' | 'date' | 'url'
    options?: Array<{ value: string, label: string }>
    multiline?: boolean
    mono?: boolean
    rows?: number
    placeholder?: string
    error?: FieldMessage | null
    warning?: string | null
    hint?: string | null
    disabled?: boolean
}>(), {
    type: 'text',
    options: undefined,
    rows: 3,
    placeholder: undefined,
    error: null,
    warning: null,
    hint: null,
})

const model = defineModel<string>({ default: '' })

const uid = useId()
const fieldId = computed(() => `admin-${props.name}-${uid}`)
const messageId = computed(() => `${fieldId.value}-message`)

const controlClass = computed(() => [
    'h-12 w-full min-w-0 rounded-control border bg-surface-2 px-3.5 text-ui text-fg placeholder:text-fg-muted transition-colors duration-150',
    'disabled:pointer-events-none disabled:opacity-40',
    props.error
        ? 'border-danger'
        : props.warning
            ? 'border-accent'
            : 'border-border-strong hover:border-border-hover',
])
</script>
