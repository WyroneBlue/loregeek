<template>
    <!-- WebGL part of the location screen; only loaded through
         defineAsyncComponent. The graphics preset and scene theme remount
         the canvas. -->
    <TresCanvas
        :key="canvasKey"
        :clear-color="colors.background"
        :antialias="preset.antialias"
        :dpr="[1, preset.maxPixelRatio]"
        power-preference="high-performance"
        class="scene-canvas"
    >
        <TresPerspectiveCamera :position="[0, 0, 8]" :fov="45" :near="0.1" :far="400" />
        <LocationWorldScene
            :location="mist ? null : location"
            :mist="mist"
            :motion="motion"
            :preset="preset"
            :colors="colors"
            :insets="insets"
            :command="command"
            :recentre="recentre"
            :auto-rotate="autoRotate"
            @state="$emit('state', $event)"
            @zoom="$emit('zoom', $event)"
        />
        <!-- Hidden collectibles (the hunt, useSceneCollectibles): peeking out from behind the world's rim (utils/stoneModel.ts, STONE_LOCATION). -->
        <HiddenStone
            v-for="stone in stones ?? []"
            :key="stone.code"
            :code="stone.code"
            :model="stone.model"
            :colour="stone.colour"
            :seed="stone.seed"
            scene="location"
            :motion="motion"
            :revealed="stone.revealed"
            @found="$emit('stoneFound', stone.code)"
            @screen="$emit('stoneScreen', stone.code, $event)"
            @hover="$emit('stoneHover', stone.code, $event)"
        />
    </TresCanvas>
</template>

<script setup lang="ts">
import LocationWorldScene from './LocationWorldScene.vue'
import HiddenStone from '../easter-eggs/HiddenStone.vue'
import type { Location } from '#shared/schemas'
import type { CameraCommand, WatcherScreen } from '~/types/universe'
import type { SceneInsets } from '~/utils/sceneFraming'
import type { SceneStone } from '~/utils/stoneModel'

defineProps<{
    /** The world to draw (ignored in mist mode, so a locked place never reaches the scene). */
    location: Pick<Location, 'id' | 'type' | 'color'> | null
    /** The neutral mist sphere of a place whose name is locked. */
    mist: boolean
    insets: SceneInsets
    /** The camera rail: zoom in, zoom out, reset. */
    command?: CameraCommand | null
    /** A new timestamp turns the world back to the front. */
    recentre?: number
    /** Keep turning the world (play). */
    autoRotate?: boolean
    /** Collectibles hidden in this scene (useSceneCollectibles). */
    stones?: SceneStone[]
}>()

defineEmits<{
    state: [state: { world: 'mist' | 'world' | 'none' }]
    zoom: [factor: number]
    stoneFound: [code: string]
    stoneScreen: [code: string, screen: WatcherScreen | null]
    stoneHover: [code: string, over: boolean]
}>()

const { preset, motion, colors, canvasKey } = useView3d()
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
