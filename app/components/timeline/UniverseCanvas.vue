<template>
    <!-- The WebGL part of the 3D timeline. Only ever loaded through
         defineAsyncComponent (Universe.vue), so three.js stays out of the
         entry chunk. Quality, particle density and scene theme remount the
         canvas (antialias, particle counts and colours are fixed at creation). -->
    <TresCanvas
        :key="canvasKey"
        :clear-color="colors.background"
        :antialias="preset.antialias"
        :dpr="[1, preset.maxPixelRatio]"
        power-preference="high-performance"
        class="universe-canvas"
    >
        <!-- far 700: zoomed out at one end of a wide zigzag (68 titles) with the Watcher bust at the other end is about 460 units; leave margin. -->
        <TresPerspectiveCamera :position="[0, 5, 18]" :fov="55" :near="0.1" :far="700" />
        <UniverseScene
            :items="items"
            :focused-index="focusedIndex"
            :hovered-slug="hoveredSlug"
            :shape="settings.shape"
            :movement="settings.movement"
            :poster-titles="settings.posterTitles"
            :motion="motion"
            :preset="preset"
            :command="command"
            :colors="colors"
            :behaviour="behaviour"
            :card-scale="CARD_SCALES[settings.cardSize]"
            :phase-markers="phaseMarkers"
            :insets="insets"
            @hover="$emit('hover', $event)"
            @select="$emit('select', $event)"
            @update:focused-index="$emit('update:focusedIndex', $event)"
            @state="$emit('state', $event)"
            @focus-y="$emit('focusY', $event)"
        />
        <TheWatcher
            v-if="watcherPosition"
            :position="watcherPosition"
            :watcher-style="settings.watcherStyle"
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
    </TresCanvas>
</template>

<script setup lang="ts">
import UniverseScene from './UniverseScene.vue'
import TheWatcher from '../easter-eggs/TheWatcher.vue'
import HiddenStone from '../easter-eggs/HiddenStone.vue'
import type { SceneStone } from '~/utils/stoneModel'
import type { CameraCommand, PhaseMarker, UniverseItem, UniverseSceneState, WatcherScreen, WatcherVariant } from '~/types/universe'
import { CARD_SCALES } from '~/utils/view3d'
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
    watcherFound: []
    watcherScreen: [screen: WatcherScreen | null]
    watcherVariant: [variant: WatcherVariant]
    watcherHover: [over: boolean]
    stoneFound: [code: string]
    stoneScreen: [code: string, screen: WatcherScreen | null]
    stoneHover: [code: string, over: boolean]
}>()

const { settings, preset, motion, behaviour, colors, canvasKey } = useView3d()

// The bust and the stones stand behind the whole layout, however wide the shape is.
const layoutRadius = computed(() => layoutReach(
    timelinePositions(settings.value.shape, props.items.length, props.items.map(item => item.phase)),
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
