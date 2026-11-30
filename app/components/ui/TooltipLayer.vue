<template>
    <!-- The one tooltip of the app (mounted in app.vue), for every element with
         `data-tooltip`: icon buttons have no visible text. It opens on hover
         (mouse or pen) and on keyboard focus; touch has no hover. As a popover
         it lies in the top layer, so it also shows over dialogs and sheets.
         Hidden from assistive tech: the button's aria-label says the same. -->
    <div
        v-if="text"
        ref="tip"
        popover="manual"
        aria-hidden="true"
        class="pointer-events-none fixed inset-auto z-50 m-0 w-max max-w-64 rounded-control-inner border border-border-strong bg-bg-raised px-2.5 py-1.5 text-xs font-semibold text-fg shadow-raised"
        :style="{ left: `${position.x}px`, top: `${position.y}px` }"
        data-testid="tooltip"
    >{{ text }}</div>
</template>

<script setup lang="ts">
import { tooltipPosition } from '~/utils/tooltip'

/** Hovering past a button shows nothing; resting on it does. */
const HOVER_DELAY_MS = 300

const tip = ref<HTMLElement | null>(null)
const text = ref('')
const position = ref({ x: 0, y: 0 })
let anchor: HTMLElement | null = null
let timer: ReturnType<typeof setTimeout> | null = null

function hide() {
    if (timer) clearTimeout(timer)
    timer = null
    anchor = null
    text.value = ''
}

async function show(target: HTMLElement) {
    const label = target.dataset.tooltip
    if (!label || !target.isConnected) return hide()
    text.value = label
    await nextTick()
    const el = tip.value
    if (!el || anchor !== target) return
    if (typeof el.showPopover === 'function' && !el.matches(':popover-open')) el.showPopover()
    position.value = tooltipPosition(
        target.getBoundingClientRect(),
        { width: el.offsetWidth, height: el.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
        target.dataset.tooltipSide === 'start' ? 'start' : 'top',
        document.documentElement.dir === 'rtl',
    )
}

function tooltipTarget(event: Event): HTMLElement | null {
    return event.target instanceof Element ? event.target.closest<HTMLElement>('[data-tooltip]') : null
}

function onPointerOver(event: PointerEvent) {
    if (event.pointerType === 'touch') return
    const target = tooltipTarget(event)
    if (target === anchor) return
    hide()
    if (!target) return
    anchor = target
    timer = setTimeout(() => void show(target), HOVER_DELAY_MS)
}

function onFocusIn(event: FocusEvent) {
    const target = tooltipTarget(event)
    if (!target?.matches(':focus-visible')) return
    hide()
    anchor = target
    void show(target)
}

const HIDE_EVENTS = ['pointerdown', 'keydown', 'focusout', 'scroll', 'wheel'] as const

onMounted(() => {
    document.addEventListener('pointerover', onPointerOver)
    document.addEventListener('focusin', onFocusIn)
    document.documentElement.addEventListener('pointerleave', hide)
    for (const name of HIDE_EVENTS) document.addEventListener(name, hide, { capture: true, passive: true })
    window.addEventListener('resize', hide)
})

onBeforeUnmount(() => {
    hide()
    document.removeEventListener('pointerover', onPointerOver)
    document.removeEventListener('focusin', onFocusIn)
    document.documentElement.removeEventListener('pointerleave', hide)
    for (const name of HIDE_EVENTS) document.removeEventListener(name, hide, { capture: true })
    window.removeEventListener('resize', hide)
})

const route = useRoute()
watch(() => route.fullPath, hide)
</script>
