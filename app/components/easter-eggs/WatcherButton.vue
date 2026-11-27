<template>
    <!-- Keyboard and screen-reader access to The Watcher while he is in view:
         an invisible button over his place in the scene (the canvas itself is
         aria-hidden and pointer-only). It shows a focus ring when tabbed to.
         Hover and focus are reported (`reveal`): they bring him out of the dark. -->
    <button
        v-if="screen"
        type="button"
        class="fixed z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent"
        :style="{ left: `${screen.x}px`, top: `${screen.y}px`, width: `${screen.size}px`, height: `${screen.size}px` }"
        :aria-label="$t('extras.watcher.button')"
        data-testid="watcher-button"
        @click="$emit('found')"
        @pointerenter="$emit('reveal', true)"
        @pointerleave="$emit('reveal', false)"
        @focus="$emit('reveal', true)"
        @focusout="$emit('reveal', false)"
    />
</template>

<script setup lang="ts">
import type { WatcherScreen } from '~/types/universe'

const props = defineProps<{ screen: WatcherScreen | null }>()
const emit = defineEmits<{
    found: []
    /** The pointer or keyboard focus is on the button (or no longer). */
    reveal: [on: boolean]
}>()

// The button leaves without a pointerleave or focusout when he goes out of view.
watch(() => props.screen === null, (gone) => {
    if (gone) emit('reveal', false)
})
</script>
