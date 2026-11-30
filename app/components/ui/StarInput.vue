<template>
    <!-- Star rating input: a radio group of five 44 px targets (arrow keys move
         and select, as for any radio group). `readonly` renders the stars as an
         image with a text alternative (review cards). -->
    <span
        v-if="readonly"
        role="img"
        :aria-label="$t('components.stars.value', { n: modelValue ?? 0 })"
        :class="['inline-flex items-center', GAP[size]]"
    >
        <Star
            v-for="n in 5"
            :key="n"
            :class="[ICON[size], n <= (modelValue ?? 0) ? 'fill-current text-accent' : 'text-border-strong']"
            aria-hidden="true"
        />
    </span>
    <div
        v-else
        role="radiogroup"
        :aria-label="label"
        :class="['-ms-1.5 flex items-center', disabled && 'pointer-events-none opacity-40']"
        @keydown="onKeydown"
    >
        <button
            v-for="n in 5"
            :key="n"
            ref="buttons"
            type="button"
            role="radio"
            :aria-checked="modelValue === n"
            :aria-label="$t('components.stars.option', { n }, n)"
            :data-tooltip="$t('components.stars.option', { n }, n)"
            :tabindex="n === focusIndex ? 0 : -1"
            :disabled="disabled"
            class="flex size-11 items-center justify-center rounded-control-inner"
            :data-star="n"
            @click="$emit('update:modelValue', n)"
        >
            <Star :class="[ICON[size], n <= (modelValue ?? 0) ? 'fill-current text-accent' : 'text-border-strong']" aria-hidden="true" />
        </button>
    </div>
</template>

<script setup lang="ts">
import { Star } from 'lucide-vue-next'

const props = withDefaults(defineProps<{
    modelValue: number | null
    /** Accessible name of the group, e.g. "Jouw cijfer voor Thor". */
    label?: string
    readonly?: boolean
    disabled?: boolean
    /** sm = 12 px (review cards), md = 24 px, lg = 30 px (rating card / review sheet). */
    size?: 'sm' | 'md' | 'lg'
}>(), { label: undefined, size: 'md' })

const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

const ICON = { sm: 'size-3', md: 'size-6', lg: 'size-7.5' } as const
const GAP = { sm: 'gap-0.5', md: 'gap-1', lg: 'gap-2' } as const

const buttons = ref<HTMLButtonElement[]>([])
/** Roving tab stop: the checked star, or the first one. */
const focusIndex = computed(() => props.modelValue ?? 1)

function onKeydown(event: KeyboardEvent) {
    const rtl = document.documentElement.dir === 'rtl'
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
    const back = rtl ? 'ArrowRight' : 'ArrowLeft'
    let next: number | null = null
    const current = props.modelValue ?? 0
    if (event.key === forward || event.key === 'ArrowUp') next = Math.min(5, current + 1)
    else if (event.key === back || event.key === 'ArrowDown') next = Math.max(1, current - 1)
    else if (event.key === 'Home') next = 1
    else if (event.key === 'End') next = 5
    if (next === null) return
    event.preventDefault()
    emit('update:modelValue', next)
    void nextTick(() => buttons.value[next - 1]?.focus())
}
</script>
