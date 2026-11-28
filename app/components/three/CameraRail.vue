<template>
    <!-- Desktop camera rail of a 3D screen (variant A, n6XCJ3): a vertical
         toolbar at the bottom end, like a map. Recentre, zoom in and out,
         reset and play. Shared by the 3D timeline (Hier ben je, auto-tour)
         and the location screens (the pin or world, auto-rotate); the host
         places it and gives the labels. -->
    <div :class="[SCENE_TOOLBAR, 'flex-col']" role="group" :aria-label="$t('three.camera.label')" data-zoomable>
        <button
            type="button"
            :class="SCENE_RAIL_BUTTON"
            :disabled="recentreDisabled"
            :aria-label="recentreLabel"
            :title="recentreLabel"
            data-testid="camera-recentre"
            @click="$emit('recentre')"
        >
            <LocateFixed class="size-5 text-accent" aria-hidden="true" />
        </button>
        <span class="h-px w-6 bg-border" aria-hidden="true" />
        <button type="button" :class="SCENE_RAIL_BUTTON" :aria-label="$t('three.camera.zoomIn')" :title="$t('three.camera.zoomIn')" data-testid="camera-zoom-in" @click="$emit('zoomIn')">
            <Plus class="size-5" aria-hidden="true" />
        </button>
        <button type="button" :class="SCENE_RAIL_BUTTON" :aria-label="$t('three.camera.zoomOut')" :title="$t('three.camera.zoomOut')" data-testid="camera-zoom-out" @click="$emit('zoomOut')">
            <Minus class="size-5" aria-hidden="true" />
        </button>
        <span class="h-px w-6 bg-border" aria-hidden="true" />
        <button type="button" :class="SCENE_RAIL_BUTTON" :aria-label="resetLabel" :title="resetLabel" :data-testid="resetTestid" @click="$emit('reset')">
            <component :is="resetIcon ?? RotateCcw" class="size-5 rtl:-scale-x-100" aria-hidden="true" />
        </button>
        <button
            type="button"
            :class="[SCENE_RAIL_BUTTON, playing && 'bg-surface text-accent']"
            :disabled="!playing && playDisabled"
            :aria-label="playLabel"
            :aria-pressed="playing"
            :title="playLabel"
            data-tour-toggle
            :data-testid="playTestid"
            @click="$emit('togglePlay')"
        >
            <component :is="playing ? Square : Play" class="size-5 rtl:-scale-x-100" aria-hidden="true" />
        </button>
    </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { LocateFixed, Minus, Play, Plus, RotateCcw, Square } from 'lucide-vue-next'
import { SCENE_RAIL_BUTTON, SCENE_TOOLBAR } from '~/utils/sceneChrome'

withDefaults(defineProps<{
    /** "Naar Hier ben je" on the timeline, "Centreren" on a location. */
    recentreLabel: string
    recentreDisabled?: boolean
    /** "Camera resetten", or "Hele aarde" on a pin. */
    resetLabel: string
    /** Another icon for reset (the globe for "Hele aarde"). */
    resetIcon?: Component
    resetTestid?: string
    /** The auto-tour or auto-rotate runs. */
    playing: boolean
    /** Play cannot start (the stop stays available while it runs). */
    playDisabled?: boolean
    playLabel: string
    playTestid?: string
}>(), { recentreDisabled: false, resetIcon: undefined, resetTestid: 'camera-reset', playDisabled: false, playTestid: undefined })

defineEmits<{ recentre: [], zoomIn: [], zoomOut: [], reset: [], togglePlay: [] }>()
</script>
