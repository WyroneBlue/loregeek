<template>
    <!-- A collectible hidden on an ordinary page: a real button (48px) with
         the item's own 3D model in it, faint (35% opacity, dim light) until
         the pointer or keyboard focus is on it; then full and a little larger
         (no scale under reduced motion). The label never says what it is. Without WebGL, or
         when the model cannot load (offline), a small mark in the item's
         colour stands in, so it can still be found. -->
    <button
        ref="button"
        type="button"
        class="flex size-12 shrink-0 items-center justify-center rounded-full"
        :style="{ '--item': item.colour }"
        :aria-label="$t('extras.spotLabel')"
        :data-testid="`collectible-${item.code}`"
        :data-model="canvas ? modelState : 'none'"
        @click="find"
        @pointerenter="hovered = true"
        @pointerleave="hovered = false"
        @focus="focused = true"
        @blur="focused = false"
    >
        <span
            v-if="canvas"
            :class="[
                'pointer-events-none block size-full transition-[opacity,scale] duration-200 motion-reduce:transition-none',
                revealed ? 'scale-110 opacity-100 motion-reduce:scale-100' : 'opacity-35',
            ]"
            aria-hidden="true"
        >
            <CollectibleSpotCanvas
                :code="item.code"
                :model="item.model"
                :colour="item.colour"
                :revealed="revealed"
                :animate="!reduced"
                :active="inView"
                @ready="modelState = 'ready'"
                @failed="modelState = 'failed'"
            />
        </span>
        <Sparkle
            v-else
            :class="['size-5 text-(--item) transition-opacity duration-150', revealed ? 'opacity-100' : 'opacity-40']"
            aria-hidden="true"
        />
    </button>
</template>

<script setup lang="ts">
import { Sparkle } from 'lucide-vue-next'
import type { Collectible } from '#shared/schemas/collectible'

// three.js stays out of the entry bundle: the canvas only loads when an item shows.
const CollectibleSpotCanvas = defineAsyncComponent(() => import('./CollectibleSpotCanvas.vue'))

const props = defineProps<{ item: Collectible }>()

const { discover } = useEasterEggs()
const { supported } = useWebglSupport()
const { reduced } = useReducedMotion()

const button = ref<HTMLElement | null>(null)
const hovered = ref(false)
const focused = ref(false)
const revealed = computed(() => hovered.value || focused.value)

/** `loading` until the model is in the scene; `failed` swaps the canvas for the mark. */
const modelState = ref<'loading' | 'ready' | 'failed'>('loading')
const canvas = computed(() => supported.value === true && modelState.value !== 'failed')

// The model only draws while the button is on screen.
const inView = ref(true)
let observer: IntersectionObserver | null = null
onMounted(() => {
    if (!button.value || typeof IntersectionObserver === 'undefined') return
    observer = new IntersectionObserver((entries) => {
        inView.value = entries.some(entry => entry.isIntersecting)
    })
    observer.observe(button.value)
})
onUnmounted(() => observer?.disconnect())

function find() {
    void discover(props.item.code)
}
</script>
