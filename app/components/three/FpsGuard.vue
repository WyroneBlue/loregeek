<script setup lang="ts">
/**
 * Renderless frame-rate watch inside a TresCanvas (3D settings v3): feeds
 * every frame delta to utils/fpsMonitor.ts and emits `slow` once when the
 * scene stays below `minFps` for a whole window. Frames while the tab is
 * hidden restart the window instead of counting.
 */
import { useLoop } from '@tresjs/core'
import { createFpsMonitor } from '~/utils/fpsMonitor'

const props = defineProps<{
    /** Frames per second below which a window counts as slow. */
    minFps: number
}>()

const emit = defineEmits<{ slow: [] }>()

const monitor = createFpsMonitor({ minFps: props.minFps })
let reported = false
const { onBeforeRender } = useLoop()

onBeforeRender(({ delta }) => {
    if (reported) return
    if (document.hidden) {
        monitor.resetWindow()
        return
    }
    if (monitor.sample(delta)) {
        reported = true
        emit('slow')
    }
})
</script>

<template>
    <!-- Nothing to draw: this component only measures. -->
    <TresGroup />
</template>
