<template>
    <div
        ref="groupEl"
        role="radiogroup"
        :aria-label="label"
        :aria-disabled="disabled || undefined"
        :class="['flex w-full gap-0.5 rounded-control bg-surface-2 p-0.75', disabled && 'opacity-40']"
        @keydown="onKeydown"
    >
        <!-- Equal widths while the labels fit (flex-1); a longer label, such as
             Alleen gemist · 0 at 390, keeps its own width (min-w-fit) instead of
             overflowing its segment. -->
        <button
            v-for="opt in options"
            :key="opt.value"
            type="button"
            role="radio"
            :aria-checked="modelValue === opt.value"
            :tabindex="opt.value === focusValue ? 0 : -1"
            :disabled="disabled"
            :class="[
                'h-11 min-w-fit flex-1 rounded-control-inner border px-2 text-sm font-semibold whitespace-nowrap transition-colors duration-150',
                modelValue === opt.value
                    ? 'border-border bg-surface text-fg'
                    : 'border-transparent text-fg-muted hover:text-fg-2',
            ]"
            @click="select(opt.value)"
        >
            <!-- min-w-7 + px-2 keeps every segment at least 44px wide. -->
            <span class="inline-block min-w-7">{{ opt.label }}</span>
        </button>
    </div>
</template>

<script setup lang="ts">
const props = defineProps<{
    modelValue: string
    options: { value: string, label: string }[]
    /** Accessible name of the group. */
    label?: string
    /** Shown but not changeable (e.g. overridden by "Minder beweging"); say why next to it. */
    disabled?: boolean
}>()

const emit = defineEmits<{
    'update:modelValue': [value: string]
}>()

const groupEl = ref<HTMLElement | null>(null)

// Roving tabindex: the checked option (or the first) is the Tab stop.
const focusValue = computed(() =>
    props.options.some(o => o.value === props.modelValue) ? props.modelValue : props.options[0]?.value,
)

function select(value: string) {
    if (value !== props.modelValue) emit('update:modelValue', value)
}

function onKeydown(event: KeyboardEvent) {
    if (props.disabled) return
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const count = props.options.length
    if (!count) return
    const current = Math.max(0, props.options.findIndex(o => o.value === focusValue.value))
    const rtl = getComputedStyle(groupEl.value ?? document.documentElement).direction === 'rtl'
    const forward = event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')
    const backward = event.key === 'ArrowUp' || event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')
    let next = current
    if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = count - 1
    else if (forward) next = (current + 1) % count
    else if (backward) next = (current - 1 + count) % count
    const option = props.options[next]
    if (!option) return
    select(option.value)
    nextTick(() => {
        groupEl.value?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
    })
}
</script>
