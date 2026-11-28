<template>
    <!-- WebGL part of the Earth location screen; only loaded through defineAsyncComponent.
         The graphics preset and scene theme remount the canvas. -->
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
            :controls="controls"
            :transition="transition"
            :insets="insets"
            :unlabelled-codes="unlabelledCodes"
            :entry="entry"
            :entry-flight="entryFlight"
            :auto-rotate="autoRotate"
            :recentre="recentre"
            @hover="$emit('hover', $event)"
            @select="$emit('select', $event)"
            @zoom="$emit('zoom', $event)"
        />
        <!-- Hidden collectibles (the hunt, useSceneCollectibles): floating around the globe (utils/stoneModel.ts, STONE_EARTH). -->
        <HiddenStone
            v-for="stone in stones"
            :key="stone.code"
            :code="stone.code"
            :model="stone.model"
            :colour="stone.colour"
            :seed="stone.seed"
            scene="earth"
            :layout-radius="0"
            :motion="motion"
            :revealed="stone.revealed"
            @found="$emit('stoneFound', stone.code)"
            @screen="$emit('stoneScreen', stone.code, $event)"
            @hover="$emit('stoneHover', stone.code, $event)"
        />
        <!-- "Loopt het stroef?": suggests "Licht" once when the scene stays below 30 fps (useSlowGraphicsHint). -->
        <FpsGuard v-if="fpsHintEnabled" :min-fps="fpsMinFps" @slow="onSlowFrames" />
    </TresCanvas>
</template>

<script setup lang="ts">
import EarthGlobeScene from './EarthGlobeScene.vue'
import HiddenStone from '../easter-eggs/HiddenStone.vue'
import FpsGuard from '../three/FpsGuard.vue'
import type { Location } from '#shared/schemas'
import type { CameraCommand, WatcherScreen } from '~/types/universe'
import type { SceneInsets } from '~/utils/sceneFraming'
import type { SceneStone } from '~/utils/stoneModel'

defineProps<{
    places: Location[]
    labels: Record<string, string>
    hoveredCode: string | null
    selectedCode: string | null
    command: CameraCommand | null
    insets: SceneInsets
    /** Collectibles hidden in this scene (useSceneCollectibles). */
    stones: SceneStone[]
    /** Pins drawn without a label (a locked name on the location screen). */
    unlabelledCodes?: readonly string[]
    /** Start the camera on selectedCode (the location screen opens on a pin). */
    entry?: boolean
    /** Travel to the location screen: base seconds of the approach onto the entry pin (0 = the cut). */
    entryFlight?: number
    /** Keep turning the globe (the location screen's play button). */
    autoRotate?: boolean
    /** A new timestamp turns the camera back to the selected pin (or the start view). */
    recentre?: number
}>()

defineEmits<{
    hover: [code: string | null]
    select: [code: string | null]
    stoneFound: [code: string]
    stoneScreen: [code: string, screen: WatcherScreen | null]
    stoneHover: [code: string, over: boolean]
    zoom: [distance: number]
}>()

const { preset, motion, behaviour, controls, transition, colors, canvasKey } = useView3d()
const { enabled: fpsHintEnabled, minFps: fpsMinFps, onSlow: onSlowFrames } = useSlowGraphicsHint()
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
