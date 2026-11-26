<template>
    <!-- WebGL part of Werelden; only loaded through defineAsyncComponent. -->
    <TresCanvas
        :key="settings.quality"
        :clear-color="SCENE_BG"
        :antialias="preset.antialias"
        :dpr="[1, preset.maxPixelRatio]"
        power-preference="high-performance"
        class="scene-canvas"
    >
        <TresPerspectiveCamera :position="[0, 5, 30]" :fov="50" :near="0.1" :far="500" />
        <SolarSystemScene
            :worlds="worlds"
            :labels="labels"
            :unwatched="unwatched"
            :hovered-code="hoveredCode"
            :selected-code="selectedCode"
            :filter-type="filterType"
            :motion="motion"
            :preset="preset"
            :command="command"
            @hover="$emit('hover', $event)"
            @select="$emit('select', $event)"
        />
        <TheWatcher v-if="watcherPosition" :position="watcherPosition" @found="$emit('watcherFound')" />
    </TresCanvas>
</template>

<script setup lang="ts">
import SolarSystemScene from './SolarSystemScene.vue'
import TheWatcher from '../easter-eggs/TheWatcher.vue'
import type { Location, LocationType } from '#shared/schemas'
import type { CameraCommand } from '~/types/universe'
import { SCENE_BG } from '~/utils/sceneColors'

defineProps<{
    worlds: Location[]
    labels: Record<string, string>
    unwatched: string[]
    hoveredCode: string | null
    selectedCode: string | null
    filterType: LocationType | null
    command: CameraCommand | null
    watcherPosition: [number, number, number] | null
}>()

defineEmits<{
    hover: [code: string | null]
    select: [code: string | null]
    watcherFound: []
}>()

const { settings, preset, motion } = useView3d()
</script>

<style scoped>
.scene-canvas {
    cursor: grab;
    touch-action: none;
}

.scene-canvas:active {
    cursor: grabbing;
}
</style>
