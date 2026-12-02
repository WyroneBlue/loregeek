<template>
    <!-- The WebGL part of the 3D timeline. Only ever loaded through
         defineAsyncComponent (Universe.vue), so three.js stays out of the
         entry chunk. The graphics preset and scene theme remount the canvas
         (antialias, particle counts and colours are fixed at creation). -->
    <TresCanvas
        :key="canvasKey"
        :clear-color="colors.background"
        :antialias="preset.antialias"
        :dpr="[1, preset.maxPixelRatio]"
        power-preference="high-performance"
        class="universe-canvas"
    >
        <!-- far 700: the widest layout is the zigzag, 4.5 units longer per title. Zoomed out at one end with the Watcher bust beyond the other end must stay inside it; with the current catalogue that is under 600 units. Re-check (zigzag reach + bust distance + 60 zoom-out) when the catalogue grows a lot. -->
        <TresPerspectiveCamera :position="[0, 5, 18]" :fov="55" :near="0.1" :far="700" />
        <UniverseScene
            :items="items"
            :focused-index="focusedIndex"
            :hovered-slug="hoveredSlug"
            :shape="settings.shape"
            :movement="settings.movement"
            :motion="motion"
            :preset="preset"
            :command="command"
            :colors="colors"
            :behaviour="behaviour"
            :controls="controls"
            :transition="transition"
            :card-scale="1"
            :phase-markers="phaseMarkers"
            :insets="insets"
            :mirrored="settings.mirrorLayout"
            @hover="$emit('hover', $event)"
            @select="$emit('select', $event)"
            @update:focused-index="$emit('update:focusedIndex', $event)"
            @state="$emit('state', $event)"
            @focus-y="$emit('focusY', $event)"
            @focus-rect="$emit('focusRect', $event)"
            @rotating="$emit('rotating', $event)"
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
        <!-- Hidden collectibles (the hunt, useSceneCollectibles): outside the layout, however wide the shape is. -->
        <HiddenStone
            v-for="stone in stones"
            :key="stone.code"
            :code="stone.code"
            :model="stone.model"
            :colour="stone.colour"
            :seed="stone.seed"
            scene="universe"
            :layout-radius="layoutRadius"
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
import UniverseScene from './UniverseScene.vue'
import TheWatcher from '../easter-eggs/TheWatcher.vue'
import HiddenStone from '../easter-eggs/HiddenStone.vue'
import FpsGuard from '../three/FpsGuard.vue'
import type { SceneStone } from '~/utils/stoneModel'
import type { CameraCommand, PhaseMarker, ScreenRect, UniverseItem, UniverseSceneState, WatcherScreen, WatcherVariant } from '~/types/universe'
import type { WatcherPlace } from '~/utils/watcherSpawn'
import { layoutReach, timelinePositions } from '~/utils/timelineLayout'
import type { SceneInsets } from '~/utils/sceneFraming'

const props = defineProps<{
    items: UniverseItem[]
    focusedIndex: number
    hoveredSlug: string | null
    command: CameraCommand | null
    watcherPosition: WatcherPlace | null
    /** Pointer or keyboard focus is on The Watcher (canvas or his button). */
    watcherRevealed: boolean
    phaseMarkers: PhaseMarker[]
    insets: SceneInsets
    /** Collectibles hidden in this scene (useSceneCollectibles). */
    stones: SceneStone[]
}>()

defineEmits<{
    hover: [slug: string | null]
    select: [index: number]
    'update:focusedIndex': [index: number]
    state: [state: UniverseSceneState]
    focusY: [ratio: number]
    focusRect: [rect: ScreenRect]
    rotating: [active: boolean]
    watcherFound: []
    watcherScreen: [screen: WatcherScreen | null]
    watcherVariant: [variant: WatcherVariant]
    watcherHover: [over: boolean]
    stoneFound: [code: string]
    stoneScreen: [code: string, screen: WatcherScreen | null]
    stoneHover: [code: string, over: boolean]
}>()

const { settings, profile, preset, motion, behaviour, controls, transition, colors, canvasKey } = useView3d()
const { enabled: fpsHintEnabled, minFps: fpsMinFps, onSlow: onSlowFrames } = useSlowGraphicsHint()

// The bust and the stones stand behind the whole layout, however wide the shape is.
const layoutRadius = computed(() => layoutReach(
    timelinePositions(settings.value.shape, props.items.length, props.items.map(item => item.phase), settings.value.mirrorLayout),
))
</script>

<style scoped>
.universe-canvas {
    cursor: grab;
    touch-action: none;
}

.universe-canvas:active {
    cursor: grabbing;
}
</style>
