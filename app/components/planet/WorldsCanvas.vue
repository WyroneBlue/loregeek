<template>
    <!-- WebGL part of Werelden; only loaded through defineAsyncComponent.
         The graphics preset and scene theme remount the canvas. -->
    <TresCanvas
        :key="canvasKey"
        :clear-color="colors.background"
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
            :layout="settings.worldsLayout"
            :colors="colors"
            :behaviour="behaviour"
            :insets="insets"
            @hover="$emit('hover', $event)"
            @select="$emit('select', $event)"
            @state="$emit('state', $event)"
        />
        <TheWatcher
            v-if="watcherPosition"
            :position="watcherPosition"
            :watcher-style="profile.watcherStyle"
            :motion="motion"
            :revealed="watcherRevealed"
            :colors="colors"
            :layout-radius="layoutRadius"
            @found="$emit('watcherFound')"
            @screen="$emit('watcherScreen', $event)"
            @variant="$emit('watcherVariant', $event)"
            @hover="$emit('watcherHover', $event)"
        />
        <!-- Hidden collectibles (the hunt, useSceneCollectibles): outside every world, however wide the layout is. -->
        <HiddenStone
            v-for="stone in stones"
            :key="stone.code"
            :code="stone.code"
            :model="stone.model"
            :colour="stone.colour"
            :seed="stone.seed"
            scene="planet"
            :layout-radius="layoutRadius"
            :motion="motion"
            :revealed="stone.revealed"
            @found="$emit('stoneFound', stone.code)"
            @screen="$emit('stoneScreen', stone.code, $event)"
            @hover="$emit('stoneHover', stone.code, $event)"
        />
    </TresCanvas>
</template>

<script setup lang="ts">
import SolarSystemScene from './SolarSystemScene.vue'
import TheWatcher from '../easter-eggs/TheWatcher.vue'
import HiddenStone from '../easter-eggs/HiddenStone.vue'
import type { SceneStone } from '~/utils/stoneModel'
import type { Location, LocationType } from '#shared/schemas'
import type { CameraCommand, UniverseSceneState, WatcherScreen, WatcherVariant } from '~/types/universe'
import type { SceneInsets } from '~/utils/sceneFraming'
import type { WatcherPlace } from '~/utils/watcherSpawn'
import { layoutReach } from '~/utils/timelineLayout'
import { worldsLayoutPositions } from '~/composables/usePlanetLayout'

const props = defineProps<{
    worlds: Location[]
    labels: Record<string, string>
    unwatched: string[]
    hoveredCode: string | null
    selectedCode: string | null
    filterType: LocationType | null
    command: CameraCommand | null
    watcherPosition: WatcherPlace | null
    /** Pointer or keyboard focus is on The Watcher (canvas or his button). */
    watcherRevealed: boolean
    insets: SceneInsets
    /** Collectibles hidden in this scene (useSceneCollectibles). */
    stones: SceneStone[]
}>()

defineEmits<{
    hover: [code: string | null]
    select: [code: string | null]
    state: [state: UniverseSceneState]
    watcherFound: []
    watcherScreen: [screen: WatcherScreen | null]
    watcherVariant: [variant: WatcherVariant]
    watcherHover: [over: boolean]
    stoneFound: [code: string]
    stoneScreen: [code: string, screen: WatcherScreen | null]
    stoneHover: [code: string, over: boolean]
}>()

const { settings, profile, preset, motion, behaviour, colors, canvasKey } = useView3d()

// The Watcher's bust and the stones stand behind every world, however wide the layout is.
const layoutRadius = computed(() => layoutReach(worldsLayoutPositions(settings.value.worldsLayout, props.worlds)))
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
