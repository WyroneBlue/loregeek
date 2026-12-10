<template>
    <!-- 16:9 YouTube frame shared by the trailer viewer and the key-moment clips.
         Until `playing` the backdrop and a play button show and nothing loads
         from YouTube; then the youtube-nocookie iframe mounts (and unmounts again
         when `playing` turns off or the component goes away). -->
    <div class="relative aspect-video w-full overflow-hidden rounded-card bg-bg">
        <img v-if="poster" :src="poster" alt="" class="absolute inset-0 size-full object-cover" decoding="async" @error="hideBrokenImage">
        <iframe
            v-if="playing"
            :key="`${videoKey}:${start ?? 0}`"
            :src="youtubeEmbedUrl(videoKey, { start, end })"
            :title="frameTitle"
            class="absolute inset-0 size-full border-0"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerpolicy="strict-origin-when-cross-origin"
            allowfullscreen
            data-testid="video-iframe"
        />
        <button
            v-else
            type="button"
            class="absolute inset-0 m-auto inline-flex size-16 items-center justify-center rounded-full bg-scrim-strong text-fg transition-colors duration-150 hover:bg-bg desktop:size-22"
            :aria-label="playLabel"
            :data-tooltip="playLabel"
            :data-testid="playTestId"
            @click="emit('update:playing', true)"
        >
            <Play class="size-7 desktop:size-9.5" aria-hidden="true" />
        </button>
    </div>
</template>

<script setup lang="ts">
import { Play } from 'lucide-vue-next'
import { youtubeEmbedUrl } from '#shared/catalog'

defineProps<{
    videoKey: string
    playing: boolean
    frameTitle: string
    playLabel: string
    poster?: string | null
    start?: number
    end?: number
    playTestId?: string
}>()

const emit = defineEmits<{
    'update:playing': [value: boolean]
}>()
</script>
