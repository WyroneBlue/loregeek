<template>
    <!-- WebGL part of Aarde; only loaded through defineAsyncComponent. -->
    <TresCanvas
        :key="settings.quality"
        :clear-color="SCENE_BG"
        :antialias="preset.antialias"
        :dpr="[1, preset.maxPixelRatio]"
        power-preference="high-performance"
        class="scene-canvas"
    >
        <TresPerspectiveCamera :position="[0, 5, 14]" :fov="50" :near="0.1" :far="500" />
        <EarthGlobeScene
            :places="places"
            :labels="labels"
            :hovered-code="hoveredCode"
            :selected-code="selectedCode"
            :motion="motion"
            :preset="preset"
            :command="command"
            @hover="$emit('hover', $event)"
            @select="$emit('select', $event)"
        />
    </TresCanvas>
</template>

<script setup lang="ts">
import EarthGlobeScene from './EarthGlobeScene.vue'
import type { Location } from '#shared/schemas'
import type { CameraCommand } from '~/types/universe'
import { SCENE_BG } from '~/utils/sceneColors'

defineProps<{
    places: Location[]
    labels: Record<string, string>
    hoveredCode: string | null
    selectedCode: string | null
    command: CameraCommand | null
}>()

defineEmits<{
    hover: [code: string | null]
    select: [code: string | null]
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
