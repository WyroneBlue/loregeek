<template>
    <!-- Keyboard and screen-reader access to something hidden in a 3D scene
         while it is in view (a collectible of the hunt): an invisible button over its
         place (the canvas itself is aria-hidden and pointer-only). It shows a
         focus ring when tabbed to. Hover and focus are reported (`reveal`). -->
    <button
        v-if="screen"
        type="button"
        class="fixed z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent"
        :style="{ left: `${screen.x}px`, top: `${screen.y}px`, width: `${screen.size}px`, height: `${screen.size}px` }"
        :aria-label="label"
        :data-testid="testid"
        @click="$emit('found')"
        @pointerenter="$emit('reveal', true)"
        @pointerleave="$emit('reveal', false)"
        @focus="$emit('reveal', true)"
        @focusout="$emit('reveal', false)"
    />
</template>

<script setup lang="ts">
import type { WatcherScreen } from '~/types/universe'

const props = defineProps<{
    screen: WatcherScreen | null
    /** Accessible name of the button (translated by the page). */
    label: string
    testid?: string
}>()
const emit = defineEmits<{
    found: []
    /** The pointer or keyboard focus is on the button (or no longer). */
    reveal: [on: boolean]
}>()

// The button leaves without a pointerleave or focusout when the spot goes out of view.
watch(() => props.screen === null, (gone) => {
    if (gone) emit('reveal', false)
})
</script>
