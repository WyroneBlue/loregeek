<template>
    <div class="flex flex-col gap-1.5">
        <label :for="inputId" class="text-sm font-medium text-fg-2">{{ label }}</label>
        <div class="relative">
            <input
                :id="inputId"
                v-model="model"
                :type="inputType"
                :name="name"
                :placeholder="placeholder"
                :autocomplete="autocomplete"
                :inputmode="inputmode"
                :required="required"
                :maxlength="maxlength"
                :disabled="disabled"
                :aria-invalid="error ? 'true' : undefined"
                :aria-describedby="describedBy"
                :data-force="forceState"
                :class="[
                    'h-12 w-full rounded-control border bg-surface-2 ps-3.5 text-ui text-fg placeholder:text-fg-muted transition-colors duration-150',
                    'disabled:pointer-events-none disabled:opacity-40',
                    error
                        ? 'border-danger'
                        : 'border-border-strong hover:border-border-hover data-[force=hover]:border-border-hover',
                    isPassword ? 'pe-20' : 'pe-3.5',
                ]"
            >
            <button
                v-if="isPassword"
                type="button"
                class="absolute inset-y-0 end-1 my-auto inline-flex h-11 min-w-11 items-center justify-center rounded-control-inner px-2 text-sm font-semibold text-accent hover:text-accent-hover disabled:opacity-40"
                :aria-label="revealed ? $t('components.input.hidePassword') : $t('components.input.showPassword')"
                :aria-pressed="revealed"
                :aria-controls="inputId"
                :disabled="disabled"
                @click="revealed = !revealed"
            >
                {{ revealed ? $t('common.hide') : $t('common.show') }}
            </button>
        </div>
        <p v-if="error" :id="`${inputId}-error`" class="flex items-center gap-1.5 text-meta text-danger">
            <CircleAlert class="size-4 shrink-0" aria-hidden="true" />
            <span>{{ error }}</span>
        </p>
        <p v-else-if="hint" :id="`${inputId}-hint`" class="text-meta text-fg-muted">{{ hint }}</p>
    </div>
</template>

<script setup lang="ts">
import { CircleAlert } from 'lucide-vue-next'

const props = withDefaults(defineProps<{
    label: string
    type?: 'text' | 'email' | 'password' | 'search' | 'url' | 'tel'
    name?: string
    placeholder?: string
    hint?: string
    error?: string
    autocomplete?: string
    inputmode?: 'text' | 'email' | 'search' | 'url' | 'tel' | 'numeric'
    required?: boolean
    disabled?: boolean
    maxlength?: number
    id?: string
    /** Gallery only: render the hover state statically. */
    forceState?: 'hover'
}>(), {
    type: 'text',
    name: undefined,
    placeholder: undefined,
    hint: undefined,
    error: undefined,
    autocomplete: undefined,
    inputmode: undefined,
    id: undefined,
    maxlength: undefined,
    forceState: undefined,
})

const model = defineModel<string>({ default: '' })

const generatedId = useId()
const inputId = computed(() => props.id ?? `input-${generatedId}`)
const revealed = ref(false)
const isPassword = computed(() => props.type === 'password')
const inputType = computed(() => (isPassword.value && revealed.value ? 'text' : props.type))
const describedBy = computed(() => {
    if (props.error) return `${inputId.value}-error`
    if (props.hint) return `${inputId.value}-hint`
    return undefined
})
</script>
