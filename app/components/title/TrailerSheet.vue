<template>
    <!-- Trailer viewer: full screen on mobile (bafer), centred on a dark scrim
         on desktop (t4gfam). Only TMDB trailers and teasers; the YouTube
         embed (youtube-nocookie) loads only after the viewer presses play. -->
    <Teleport to="body">
        <dialog
            ref="dialogEl"
            :aria-label="$t('trailer.label', { title })"
            class="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-fg backdrop:bg-scrim-strong"
            data-testid="trailer-sheet"
            @close="handleClose"
            @cancel="handleCancel"
            @click="handleBackdropClick"
        >
            <div v-if="open" class="flex min-h-full flex-col bg-bg desktop:items-center desktop:justify-center desktop:bg-transparent desktop:px-8 desktop:py-16" @click.self="close">
                <div class="flex h-11 items-center px-2 pt-10 desktop:fixed desktop:end-6 desktop:top-6 desktop:p-0">
                    <UiIconButton :label="$t('common.close')" :icon="X" class="text-fg" @click="close" />
                </div>

                <div class="flex flex-1 flex-col justify-center gap-4 pb-10 desktop:w-full desktop:max-w-[64rem] desktop:flex-none desktop:pb-0">
                    <div v-if="loading" class="aspect-video w-full animate-pulse bg-surface desktop:rounded-card" role="status" :aria-label="$t('trailer.loading')" />

                    <UiEmptyState
                        v-else-if="!current"
                        :icon="VideoOff"
                        :title="$t('trailer.emptyTitle')"
                        :body="$t('trailer.emptyBody')"
                        data-testid="trailer-empty"
                    />

                    <template v-else>
                        <div class="relative aspect-video w-full overflow-hidden bg-bg-raised desktop:rounded-card">
                            <iframe
                                v-if="playing"
                                :key="current.key"
                                :src="youtubeEmbedUrl(current.key)"
                                :title="$t('trailer.frameTitle', { name: current.name })"
                                class="absolute inset-0 size-full border-0"
                                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                                referrerpolicy="strict-origin-when-cross-origin"
                                allowfullscreen
                            />
                            <template v-else>
                                <img v-if="backdrop" :src="backdrop" alt="" class="absolute inset-0 size-full object-cover" decoding="async" @error="hideBrokenImage">
                                <button
                                    type="button"
                                    class="absolute inset-0 m-auto inline-flex size-16 items-center justify-center rounded-full bg-scrim-strong text-fg transition-colors duration-150 hover:bg-bg desktop:size-22"
                                    :aria-label="$t('trailer.play', { name: current.name })"
                                    data-testid="trailer-play"
                                    @click="playing = true"
                                >
                                    <Play class="size-7 desktop:size-9.5" aria-hidden="true" />
                                </button>
                            </template>
                        </div>

                        <div class="flex flex-col gap-4 px-5 desktop:flex-row desktop:items-start desktop:justify-between desktop:px-0">
                            <div class="flex flex-col gap-1.5">
                                <h2 class="type-display text-[1.75rem] leading-none text-fg desktop:text-[2rem]">
                                    {{ $t('trailer.heading', { title, type: $t(`trailer.type.${current.type}`) }) }}
                                </h2>
                                <p class="text-meta text-fg-muted desktop:text-sm">{{ kindLabel(current) }} · {{ $t('trailer.via') }}</p>
                            </div>

                            <div v-if="others.length > 0" class="flex flex-col gap-2 desktop:flex-row desktop:items-center desktop:gap-2.5">
                                <h3 class="pt-2 text-sm font-semibold text-fg-2 desktop:pt-0">{{ $t('trailer.more') }}</h3>
                                <ul class="flex flex-col gap-2 desktop:flex-row desktop:gap-2.5" data-testid="trailer-list">
                                    <li v-for="video in others" :key="video.key">
                                        <button
                                            type="button"
                                            class="flex min-h-11 w-full items-center gap-2.5 rounded-control bg-surface px-3 text-start text-sm font-medium text-fg transition-colors duration-150 hover:bg-surface-hover desktop:border desktop:border-border desktop:bg-surface-2 desktop:px-5 desktop:font-semibold"
                                            :data-type="video.type"
                                            @click="select(video)"
                                        >
                                            <Play class="size-4 shrink-0 text-accent" aria-hidden="true" />
                                            <span class="min-w-0 flex-1 truncate">{{ video.name }}</span>
                                        </button>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </template>
                </div>
            </div>
        </dialog>
    </Teleport>
</template>

<script setup lang="ts">
import { Play, VideoOff, X } from 'lucide-vue-next'
import { youtubeEmbedUrl, type TrailerVideo } from '#shared/catalog'
import type { TitleType } from '#shared/schemas'

const props = defineProps<{
    open: boolean
    title: string
    tmdbId: number
    type: TitleType
    backdrop?: string | null
    /** Bundled trailer URL, used when TMDB returns nothing. */
    fallbackUrl?: string | null
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
}>()

const { t } = useI18n()
const { fetchTrailers } = useTMDB()

const dialogEl = ref<HTMLDialogElement | null>(null)
const videos = ref<TrailerVideo[]>([])
const current = ref<TrailerVideo | null>(null)
const loading = ref(false)
const playing = ref(false)
let loadedFor: number | null = null

const others = computed(() => videos.value.filter(video => video.key !== current.value?.key))

function close() {
    emit('update:open', false)
}

const { handleClose, handleCancel, handleBackdropClick } = useNativeDialog(dialogEl, () => props.open, close)

function kindLabel(video: TrailerVideo): string {
    if (video.type === 'Teaser') return t('trailer.type.Teaser')
    return video.official ? t('trailer.official') : t('trailer.type.Trailer')
}

function select(video: TrailerVideo) {
    current.value = video
    playing.value = true
}

async function load() {
    if (loadedFor === props.tmdbId) return
    loadedFor = props.tmdbId
    loading.value = true
    let list: TrailerVideo[] = []
    try {
        list = await fetchTrailers({ tmdb_id: props.tmdbId, type: props.type })
    }
    catch {
        list = []
    }
    if (list.length === 0) {
        const fallback = trailerFromUrl(props.fallbackUrl)
        if (fallback) list = [fallback]
    }
    videos.value = list
    current.value = list[0] ?? null
    loading.value = false
}

watch(() => props.open, (isOpen) => {
    playing.value = false
    if (isOpen) void load()
}, { immediate: true })

watch(() => props.tmdbId, () => {
    loadedFor = null
    videos.value = []
    current.value = null
})
</script>
