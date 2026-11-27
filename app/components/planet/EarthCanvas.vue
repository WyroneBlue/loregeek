<template>
    <!-- WebGL part of Aarde; only loaded through defineAsyncComponent.
         Quality, particle density and scene theme remount the canvas. -->
    <TresCanvas
        :key="canvasKey"
        :clear-color="colors.background"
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
            :colors="colors"
            :behaviour="behaviour"
            :insets="insets"
            @hover="$emit('hover', $event)"
            @select="$emit('select', $event)"
        />
    </TresCanvas>
</template>

<script setup lang="ts">
import EarthGlobeScene from './EarthGlobeScene.vue'
import type { Location } from '#shared/schemas'
import type { CameraCommand } from '~/types/universe'
import type { SceneInsets } from '~/utils/sceneFraming'

defineProps<{
    places: Location[]
    labels: Record<string, string>
    hoveredCode: string | null
    selectedCode: string | null
    command: CameraCommand | null
    insets: SceneInsets
}>()

defineEmits<{
    hover: [code: string | null]
    select: [code: string | null]
}>()

const { preset, motion, behaviour, colors, canvasKey } = useView3d()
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
