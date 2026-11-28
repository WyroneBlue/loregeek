<template>
    <!-- Desktop top-end toolbar of a 3D screen (variant A, zUSUN): Weergave
         (the settings popover) and Focusmodus (F). Shared by the 3D timeline
         and the location screens; the host places it. -->
    <div :class="SCENE_TOOLBAR" data-zoomable>
        <button
            ref="settingsButton"
            type="button"
            :class="[SCENE_TOOLBAR_BUTTON, settingsOpen && 'bg-surface']"
            :aria-expanded="settingsOpen"
            :aria-controls="popoverId"
            data-testid="view3d-settings-open-desktop"
            @click="$emit('settings')"
        >
            <SlidersHorizontal class="size-4.5 shrink-0" aria-hidden="true" />
            {{ $t('three.settings.open') }}
        </button>
        <span class="h-6 w-px bg-border" aria-hidden="true" />
        <button
            ref="focusButton"
            type="button"
            :class="SCENE_TOOLBAR_BUTTON"
            aria-keyshortcuts="F"
            data-testid="focus-mode-desktop"
            @click="$emit('focus')"
        >
            <Maximize2 class="size-4.5 shrink-0" aria-hidden="true" />
            {{ $t('three.camera.focus') }}
            <kbd class="rounded-sm border border-border-strong px-1 font-body text-[0.6875rem] leading-4 text-fg-muted" aria-hidden="true">{{ FOCUS_KEY }}</kbd>
        </button>
    </div>
</template>

<script setup lang="ts">
import { Maximize2, SlidersHorizontal } from 'lucide-vue-next'
import { SCENE_TOOLBAR, SCENE_TOOLBAR_BUTTON } from '~/utils/sceneChrome'

defineProps<{
    settingsOpen: boolean
    /** Id of the settings popover (aria-controls). */
    popoverId: string
}>()

defineEmits<{ settings: [], focus: [] }>()

/** Key cap next to Focus (a key name, not translated). */
const FOCUS_KEY = 'F'

const settingsButton = ref<HTMLButtonElement | null>(null)
const focusButton = ref<HTMLButtonElement | null>(null)

defineExpose({ settingsButton, focusButton })
</script>
