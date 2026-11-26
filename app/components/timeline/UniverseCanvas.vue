<template>
    <!-- The WebGL part of the 3D timeline. Only ever loaded through
         defineAsyncComponent (Universe.vue), so three.js stays out of the
         entry chunk. Quality changes remount the canvas (antialias and the
         particle counts are fixed at creation). -->
    <TresCanvas
        :key="settings.quality"
        :clear-color="SCENE_BG"
        :antialias="preset.antialias"
        :dpr="[1, preset.maxPixelRatio]"
        power-preference="high-performance"
        class="universe-canvas"
    >
        <TresPerspectiveCamera :position="[0, 5, 18]" :fov="55" :near="0.1" :far="500" />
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
            :bg-color="SCENE_BG"
            @hover="$emit('hover', $event)"
            @select="$emit('select', $event)"
            @update:focused-index="$emit('update:focusedIndex', $event)"
        />
        <TheWatcher v-if="watcherPosition" :position="watcherPosition" @found="$emit('watcherFound')" />
    </TresCanvas>
</template>

<script setup lang="ts">
import UniverseScene from './UniverseScene.vue'
import TheWatcher from '../easter-eggs/TheWatcher.vue'
import type { CameraCommand, UniverseItem } from '~/types/universe'
import { SCENE_BG } from '~/utils/sceneColors'

defineProps<{
    items: UniverseItem[]
    focusedIndex: number
    hoveredSlug: string | null
    command: CameraCommand | null
    watcherPosition: [number, number, number] | null
}>()

defineEmits<{
    hover: [slug: string | null]
    select: [index: number]
    'update:focusedIndex': [index: number]
    watcherFound: []
}>()

const { settings, preset, motion } = useView3d()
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
