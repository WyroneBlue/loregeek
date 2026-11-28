<template>
    <!-- Location screen (B2Kjx / rr8w5 / T8jWMT, name lock k49s3l / RTLCm,
         rules uTVdg): one world in the free zone, Back to the origin title,
         the other places of that title and the LocationPanel. The key in the
         URL is the neutral alias while the name is locked for this viewer. -->
    <div
        data-testid="location-page"
        :data-location-key="canonicalKey ?? undefined"
        :data-name-locked="location && locked ? 'true' : undefined"
    >
        <!-- Unknown key: the empty state with one way out. -->
        <div v-if="!location" class="mx-auto flex min-h-[70dvh] max-w-content flex-col px-gutter-m tablet:px-gutter-d">
            <div class="flex flex-1 items-center justify-center">
                <UiEmptyState
                    :icon="MapPinOff"
                    :title="$t('location.notFoundTitle')"
                    :body="$t('location.notFoundBody')"
                    heading-tag="h1"
                    data-testid="location-not-found"
                >
                    <template #action>
                        <UiButton variant="secondary" :to="backPath" data-testid="location-not-found-back">{{ backLabel }}</UiButton>
                    </template>
                </UiEmptyState>
            </div>
        </div>

        <ThreeStage v-else>
            <div class="fixed inset-0 z-0 bg-bg" data-testid="location-screen" :data-scene-world="sceneWorld ?? undefined">
                <!-- The scene starts below the top navigation (tablet and up). -->
                <div ref="sceneHost" class="absolute inset-0 tablet:top-(--lg-nav-height)" aria-hidden="true" data-scene-layer :data-scene-insets="insetsAttr">
                    <LocationWorldCanvas
                        :location="showMist ? null : sceneWorldData"
                        :mist="showMist"
                        :insets="insets"
                        @state="sceneWorld = $event.world"
                    />
                </div>

                <!-- Mobile and tablet: Back and the switcher chips on the top band. -->
                <div class="pointer-events-none absolute inset-0 flex flex-col desktop:hidden">
                    <TimelineUniverseBand ref="mobileBand" class="pb-1 tablet:pt-16">
                        <header class="pointer-events-auto flex flex-wrap items-center gap-y-1 py-1.5 ps-2 pe-4 tablet:flex-nowrap tablet:gap-x-4 tablet:py-4 tablet:ps-6 tablet:pe-8">
                            <button
                                type="button"
                                class="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-bg-raised/70 ps-3 pe-4 text-ui font-semibold text-fg transition-colors duration-150 hover:bg-bg-raised"
                                :aria-label="backLabel"
                                data-testid="location-back"
                                @click="goBack"
                            >
                                <ArrowLeft class="size-5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                                <span class="tablet:hidden">{{ backShortLabel }}</span>
                                <span class="hidden tablet:inline">{{ backLabel }}</span>
                            </button>
                            <LocationSwitcher
                                :items="switcherItems"
                                :heading="switcherHeading"
                                variant="chips"
                                class="-ms-2 w-[calc(100%+1.5rem)] ps-4 tablet:ms-auto tablet:w-auto tablet:min-w-0 tablet:ps-0"
                            />
                        </header>
                    </TimelineUniverseBand>
                </div>

                <!-- Desktop: the top band under the navigation (a scrim; the free zone starts below it). -->
                <TimelineUniverseBand ref="desktopBand" class="pointer-events-none absolute inset-x-0 top-0 hidden h-44 desktop:flex" />

                <!-- Desktop: Back and the places of the origin title. -->
                <aside ref="desktopAside" class="absolute start-10 top-25 hidden w-75 flex-col gap-5 rounded-sheet border border-border bg-bg-raised p-6 desktop:flex" data-zoomable data-testid="location-aside">
                    <button
                        type="button"
                        class="-ms-1 inline-flex min-h-11 w-fit items-center gap-1.5 rounded-control-inner px-1 text-sm font-medium text-fg-2 transition-colors duration-150 hover:text-fg"
                        data-testid="location-back-desktop"
                        @click="goBack"
                    >
                        <ArrowLeft class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                        {{ backLabel }}
                    </button>
                    <LocationSwitcher :items="switcherItems" :heading="switcherHeading" variant="list" />
                </aside>

                <PlanetLocationPanel
                    ref="panel"
                    v-model:revealed="revealed"
                    :location="location"
                    variant="posters"
                    :from-slug="originSlug"
                    :name-locked="locked"
                    :hidden-label="hiddenLabel"
                    :closable="false"
                    heading-tag="h1"
                    class="absolute inset-x-0 bottom-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px))] tablet:bottom-0 tablet:mx-auto tablet:max-w-xl desktop:inset-x-auto desktop:end-10 desktop:top-25 desktop:bottom-auto desktop:mx-0 desktop:w-95"
                />
            </div>

            <!-- No WebGL (uTVdg callout 8): the panel becomes the page, with a still look of the world. -->
            <template #fallback>
                <div class="mx-auto flex w-full max-w-xl flex-col gap-4 px-gutter-m pt-4 pb-8 tablet:px-gutter-d tablet:pt-8 desktop:pt-10" data-testid="location-fallback">
                    <button
                        type="button"
                        class="-ms-1 inline-flex min-h-11 w-fit items-center gap-2 rounded-control-inner px-1 text-ui font-semibold text-fg"
                        data-testid="location-back"
                        @click="goBack"
                    >
                        <ArrowLeft class="size-5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                        {{ backLabel }}
                    </button>
                    <LocationSwitcher :items="switcherItems" :heading="switcherHeading" variant="chips" class="-mx-1" />
                    <div class="flex justify-center py-4" aria-hidden="true" data-testid="location-still" :data-still="showMist ? 'mist' : 'world'">
                        <div
                            v-if="showMist"
                            class="size-36 rounded-full border border-border-strong bg-surface-2 desktop:size-44"
                        />
                        <div
                            v-else
                            class="size-36 rounded-full border border-border-strong desktop:size-44"
                            :style="{ backgroundColor: sceneLocation?.color }"
                        />
                    </div>
                    <PlanetLocationPanel
                        v-model:revealed="revealed"
                        :location="location"
                        variant="posters"
                        :from-slug="originSlug"
                        :name-locked="locked"
                        :hidden-label="hiddenLabel"
                        :closable="false"
                        heading-tag="h1"
                        as-page
                    />
                </div>
            </template>
        </ThreeStage>
    </div>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { ArrowLeft, MapPinOff } from 'lucide-vue-next'
import ThreeLoading from '~/components/three/Loading.vue'

definePageMeta({ layoutWidth: 'full' })

const LocationWorldCanvas = defineAsyncComponent({
    loader: () => import('~/components/planet/LocationWorldCanvas.vue'),
    loadingComponent: ThreeLoading,
    delay: 150,
})

const router = useRouter()
const {
    location, sceneLocation, locked, hiddenLabel, originSlug, canonicalKey,
    backPath, backLabel, backShortLabel, switcherHeading, switcherItems, documentTitle,
} = useLocationScreen()

// Never the name while the lock holds, also after "Toch tonen" (the reveal is for this panel only).
useHead({ title: () => documentTitle.value })

/** "Toch tonen" in the panel: the name, the text and the world, for this place only. */
const revealed = ref(false)
watch(() => location.value?.id, () => {
    revealed.value = false
})
const showMist = computed(() => locked.value && !revealed.value)
/** Only what the scene draws with; the name never reaches the canvas. */
const sceneWorldData = computed(() => {
    const place = sceneLocation.value
    return place ? { id: place.id, type: place.type, color: place.color } : null
})
const sceneWorld = ref<'mist' | 'world' | 'none' | null>(null)

// The band and panels leave a free zone; the world sits in its centre (utils/sceneFraming.ts).
const { width } = useViewport()
const isDesktop = computed(() => width.value >= 1200)
const sceneHost = ref<HTMLElement | null>(null)
const mobileBand = ref<ComponentPublicInstance | null>(null)
const desktopBand = ref<ComponentPublicInstance | null>(null)
const desktopAside = ref<HTMLElement | null>(null)
const panel = ref<ComponentPublicInstance | null>(null)
const panelBottom = computed(() => (isDesktop.value ? null : panel.value))
const panelEnd = computed(() => (isDesktop.value ? panel.value : null))
const { insets, insetsAttr } = useSceneInsets({
    container: sceneHost,
    top: [mobileBand, desktopBand],
    bottom: [panelBottom],
    left: [desktopAside],
    right: [panelEnd],
    deps: [() => location.value?.id, revealed],
})

/**
 * Back (uTVdg callout 1): the origin title, else the timeline. When that is
 * the previous history entry, go back in history, so system Back and this
 * button do the same thing.
 */
function goBack() {
    const previous = window.history.state?.back
    if (typeof previous === 'string' && previous.split(/[?#]/)[0] === backPath.value) router.back()
    else void router.push(backPath.value)
}

function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    // An open dialog or sheet closes first; a field (the search box) keeps its own Esc.
    if (document.querySelector('dialog[open], [role="dialog"]')) return
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
    goBack()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>
