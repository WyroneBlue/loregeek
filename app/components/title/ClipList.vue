<template>
    <!-- Key-moment clips (design: RECAP · CLIPS). One row per clip; a tap swaps
         the row for an inline 16:9 player that starts at once (the iframe only
         loads then). One player at a time: the parent owns `activeKey`. Offline
         the rows are disabled with one muted line (in the recap sheet once, in its
         note). Desktop: two columns. -->
    <div v-if="items.length > 0" class="flex flex-col gap-1" data-testid="clip-list">
        <ul class="flex flex-col desktop:grid desktop:grid-cols-2 desktop:gap-x-4" :aria-label="label">
            <li
                v-for="item in items"
                :key="momentKey(item.slug, item.moment)"
                :class="isActive(item) ? 'desktop:col-span-2' : ''"
                :data-clip="item.moment.id"
            >
                <div v-if="isActive(item)" class="flex flex-col gap-2 pt-1 pb-2" data-testid="clip-player">
                    <UiVideoFrame
                        playing
                        :video-key="item.moment.youtube_key"
                        :start="item.moment.start"
                        :end="item.moment.end"
                        :frame-title="$t('recap.clips.frameTitle', { label: item.moment.label })"
                        :play-label="$t('recap.clips.play', { label: item.moment.label })"
                        :poster="catalog.title(item.slug)?.backdrop_url"
                    />
                    <div class="flex items-center gap-2">
                        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                            <p class="text-sm font-semibold text-fg">{{ item.moment.label }}</p>
                            <p class="text-meta text-fg-muted">{{ $t('recap.clips.source', { channel: clipChannelName(item.moment.channel) }) }}</p>
                        </div>
                        <a
                            :href="youtubeWatchUrl(item.moment)"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-flex min-h-11 shrink-0 items-center gap-1 px-1 text-meta font-semibold text-fg-2 hover:text-fg"
                            :aria-label="$t('recap.clips.watchOnYoutubeLabel', { label: item.moment.label })"
                            data-testid="clip-youtube-link"
                        >
                            {{ $t('recap.clips.watchOnYoutube') }}
                            <ArrowUpRight class="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
                        </a>
                    </div>
                </div>
                <button
                    v-else
                    type="button"
                    class="group flex min-h-11 w-full items-center gap-2.5 py-1 text-start disabled:cursor-not-allowed"
                    :disabled="!online"
                    :aria-label="$t('recap.clips.play', { label: item.moment.label })"
                    data-testid="clip-row"
                    @click="emit('update:activeKey', momentKey(item.slug, item.moment))"
                >
                    <span
                        :class="[
                            'inline-flex size-7 shrink-0 items-center justify-center rounded-full transition-colors duration-150',
                            !online || muted ? 'bg-surface-2 text-fg-muted' : 'bg-accent-soft text-accent group-hover:bg-accent group-hover:text-on-accent',
                        ]"
                    >
                        <Play class="size-3.5" aria-hidden="true" />
                    </span>
                    <span :class="['min-w-0 flex-1 text-sm font-medium', !online ? 'text-fg-muted' : muted ? 'text-fg-2' : 'text-fg']">{{ item.moment.label }}</span>
                </button>
            </li>
        </ul>
        <p v-if="!online && offlineNote" class="flex items-center gap-1.5 text-meta text-fg-muted" data-testid="clip-offline">
            <WifiOff class="size-3.5 shrink-0" aria-hidden="true" />
            {{ $t('recap.clips.offline') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { ArrowUpRight, Play, WifiOff } from 'lucide-vue-next'
import { clipChannelName, momentKey, youtubeWatchUrl, type TitleMoment } from '#shared/catalog'

const props = withDefaults(defineProps<{
    items: readonly TitleMoment[]
    activeKey: string | null
    /** Accessible name of the list. */
    label: string
    /** Seen story segments: rows in the quieter style. */
    muted?: boolean
    /** Own offline line under the list; the recap sheet shows one line in its note instead. */
    offlineNote?: boolean
}>(), { muted: false, offlineNote: true })

const emit = defineEmits<{
    'update:activeKey': [value: string | null]
}>()

const catalog = useCatalogStore()
const { online } = useOnlineStatus()

function isActive(item: TitleMoment): boolean {
    return props.activeKey === momentKey(item.slug, item.moment)
}
</script>
