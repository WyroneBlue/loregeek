<template>
    <!-- Radio group laid out as a grid of labelled tiles (3D layouts, scene
         themes). Roving tabindex and arrow keys like UiSegmentedControl. -->
    <div
        ref="groupEl"
        role="radiogroup"
        :aria-label="label"
        :class="['grid gap-1.5', columns === 2 ? 'grid-cols-2' : 'grid-cols-3']"
        @keydown="onKeydown"
    >
        <button
            v-for="opt in options"
            :key="opt.value"
            type="button"
            role="radio"
            :aria-checked="modelValue === opt.value"
            :tabindex="opt.value === focusValue ? 0 : -1"
            :data-value="opt.value"
            :class="[
                'flex min-h-16 flex-col items-center justify-center gap-1 rounded-control-inner border px-1.5 py-2 text-meta font-semibold transition-colors duration-150',
                modelValue === opt.value
                    ? 'border-accent bg-surface text-fg'
                    : 'border-border bg-surface-2 text-fg-muted hover:text-fg-2',
            ]"
            @click="select(opt.value)"
        >
            <slot name="visual" :option="opt" :selected="modelValue === opt.value" />
            <span class="text-center leading-tight">{{ opt.label }}</span>
        </button>
    </div>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
    modelValue: string
    options: { value: string, label: string }[]
    /** Accessible name of the group. */
    label?: string
    columns?: 2 | 3
}>(), { label: undefined, columns: 3 })

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const groupEl = ref<HTMLElement | null>(null)

const focusValue = computed(() =>
    props.options.some(o => o.value === props.modelValue) ? props.modelValue : props.options[0]?.value,
)

function select(value: string) {
    if (value !== props.modelValue) emit('update:modelValue', value)
}

function onKeydown(event: KeyboardEvent) {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const count = props.options.length
    if (!count) return
    const current = Math.max(0, props.options.findIndex(o => o.value === focusValue.value))
    const rtl = getComputedStyle(groupEl.value ?? document.documentElement).direction === 'rtl'
    const forward = event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')
    let next = current
    if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = count - 1
    else next = forward ? (current + 1) % count : (current - 1 + count) % count
    const option = props.options[next]
    if (!option) return
    select(option.value)
    nextTick(() => {
        groupEl.value?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
    })
}
</script>
