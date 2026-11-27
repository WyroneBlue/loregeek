<template>
    <!-- Aarde (zsPX2 / f4RRnq): the places on Earth as pins on a globe. The
         scene fills the viewport behind the navigation; three.js loads lazily. -->
    <ThreeStage>
        <div class="fixed inset-0 z-0 bg-bg" data-testid="explore-earth" :data-stones="stonesAttr" :data-hunt="huntAttr">
            <div ref="sceneHost" class="absolute inset-0" aria-hidden="true" data-scene-layer :data-scene-insets="insetsAttr">
                <EarthCanvas
                    :places="earthPlaces"
                    :labels="sceneLabels"
                    :hovered-code="hoveredCode"
                    :selected-code="selectedCode"
                    :command="null"
                    :insets="insets"
                    :stones="sceneStones"
                    @hover="hoveredCode = $event"
                    @select="select($event)"
                    @stone-found="onStoneFound"
                    @stone-screen="onStoneScreen"
                    @stone-hover="onStoneHover"
                />
            </div>

            <!-- Hidden extra: whatever the hunt hides here today, floating around the globe; a labelled button over it while it is in view. -->
            <EasterEggsSpotButton
                v-for="stone in stoneButtons"
                :key="stone.code"
                :screen="stone.screen"
                :label="$t('extras.spotLabel')"
                :testid="`collectible-${stone.code}`"
                @found="onStoneFound(stone.code)"
                @reveal="onStonePeek(stone.code, $event)"
            />

            <!-- Mobile and tablet: header, hint and tools on the top band (3D timeline v2 treatment). -->
            <div class="pointer-events-none absolute inset-0 flex flex-col desktop:hidden">
                <TimelineUniverseBand ref="mobileBand" class="flex flex-col pb-1 tablet:pt-16">
                    <header class="pointer-events-auto flex min-h-16 flex-wrap items-center gap-x-1 gap-y-1 py-1 ps-2 pe-4 tablet:ps-6 tablet:pe-gutter-d">
                        <UiIconButton :icon="ArrowLeft" mirror to="/explore" :label="$t('explore.back')" />
                        <h1 class="type-display text-title leading-none text-fg">{{ $t('explore.earth.title') }}</h1>
                        <ExploreScopeSwitch class="ms-auto" current="earth" />
                    </header>
                    <p v-if="!selected" class="px-5 text-meta text-fg-muted tablet:px-gutter-d">{{ $t('explore.earth.hintTouch', { n: earthPlaces.length }) }}</p>
                    <div class="pointer-events-auto flex items-center justify-end gap-1 px-4 pt-2 tablet:px-gutter-d" data-testid="scene-tools">
                        <ThreePillButton :icon="SlidersHorizontal" :label="$t('three.settings.open')" icon-only :active="settingsOpen" data-testid="view3d-settings-open" @click="settingsOpen = true" />
                    </div>
                </TimelineUniverseBand>
            </div>

            <!-- Desktop: the top band under the navigation (a scrim; the free zone starts below it). -->
            <TimelineUniverseBand ref="desktopBand" class="pointer-events-none absolute inset-x-0 top-0 hidden h-44 desktop:flex" />

            <!-- Desktop. -->
            <aside ref="desktopAside" class="absolute start-10 top-25 hidden w-75 flex-col gap-5 rounded-sheet border border-border bg-bg-raised p-6 desktop:flex" data-testid="scene-side-panel" data-zoomable>
                <h1 class="type-display text-[2.75rem] leading-none text-fg">{{ $t('explore.earth.title') }}</h1>
                <ExploreScopeSwitch current="earth" block />
                <button
                    type="button"
                    class="inline-flex min-h-11 w-fit items-center gap-2 rounded-control border border-accent bg-surface px-3 text-sm font-semibold text-accent hover:bg-surface-hover"
                    data-testid="view3d-settings-open-desktop"
                    @click="settingsOpen = true"
                >
                    <SlidersHorizontal class="size-4" aria-hidden="true" />
                    {{ $t('three.settings.open') }}
                </button>
                <p class="text-meta text-fg-muted">{{ $t('explore.earth.hint', { n: earthPlaces.length }) }}</p>
            </aside>

            <!-- Keyboard and screen-reader access to every place (the canvas is pointer-only). -->
            <nav class="sr-only focus-within:not-sr-only focus-within:absolute focus-within:start-4 focus-within:top-20 focus-within:z-20 focus-within:max-h-[60dvh] focus-within:overflow-y-auto focus-within:rounded-card focus-within:bg-bg-raised focus-within:p-2 desktop:focus-within:start-90 desktop:focus-within:top-25" :aria-label="$t('explore.earth.title')">
                <ul>
                    <li v-for="place in earthPlaces" :key="place.id">
                        <button type="button" class="flex min-h-11 w-full items-center px-3 text-start text-sm text-fg hover:bg-surface" @click="select(place.id, true)">
                            {{ place.name }}
                        </button>
                    </li>
                </ul>
            </nav>

            <PlanetLocationPanel
                v-if="selected"
                ref="panel"
                :location="selected"
                variant="rows"
                class="absolute inset-x-0 bottom-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px))] tablet:bottom-0 tablet:mx-auto tablet:max-w-xl desktop:inset-x-auto desktop:end-10 desktop:top-25 desktop:bottom-auto desktop:mx-0 desktop:w-95"
                @close="selectedCode = null"
            />

            <UiResponsiveSheet :open="settingsOpen" :title="$t('three.settings.title')" data-testid="view3d-settings-sheet" @update:open="settingsOpen = $event">
                <ThreeView3dSettings scene="earth" />
            </UiResponsiveSheet>
        </div>

        <template #fallback>
            <div class="flex min-h-[calc(100dvh-8rem)] flex-col px-gutter-m tablet:px-gutter-d" data-testid="explore-earth-unavailable">
                <header class="-ms-3 flex h-16 items-center gap-1 tablet:pt-6 desktop:pt-10">
                    <UiIconButton :icon="ArrowLeft" mirror to="/explore" :label="$t('explore.back')" />
                    <h1 class="type-display text-title leading-none text-fg">{{ $t('explore.earth.title') }}</h1>
                </header>
                <ThreeUnavailable :body="$t('explore.unavailable.body')" :action-label="$t('explore.unavailable.action')" action-to="/explore" />
            </div>
        </template>
    </ThreeStage>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { ArrowLeft, SlidersHorizontal } from 'lucide-vue-next'
import ThreeLoading from '~/components/three/Loading.vue'

definePageMeta({ layoutWidth: 'full' })

const EarthCanvas = defineAsyncComponent({
    loader: () => import('~/components/planet/EarthCanvas.vue'),
    loadingComponent: ThreeLoading,
    delay: 150,
})

const { t } = useI18n()
useHead({ title: () => t('explore.earth.title') })

const catalog = useCatalogStore()
const { earthPlaces, location } = usePlanetMode()

const hoveredCode = ref<string | null>(null)
const selectedCode = ref<string | null>(null)
const panel = ref<(ComponentPublicInstance & { focusHeading: () => void }) | null>(null)
const settingsOpen = ref(false)
const selected = computed(() => location(selectedCode.value))

// The band and panels leave a free zone; the globe centre lands there (utils/sceneFraming.ts).
const { width } = useViewport()
const isDesktop = computed(() => width.value >= 1200)
const sceneHost = ref<HTMLElement | null>(null)
const mobileBand = ref<ComponentPublicInstance | null>(null)
const desktopBand = ref<ComponentPublicInstance | null>(null)
const desktopAside = ref<HTMLElement | null>(null)
const panelBottom = computed(() => (isDesktop.value ? null : panel.value))
const panelEnd = computed(() => (isDesktop.value ? panel.value : null))
const { insets, freeZoneClearance, insetsAttr } = useSceneInsets({
    container: sceneHost,
    top: [mobileBand, desktopBand],
    bottom: [panelBottom],
    left: [desktopAside],
    right: [panelEnd],
    deps: [selectedCode],
})

const sceneLabels = computed(() => Object.fromEntries(earthPlaces.value.map((place) => {
    const n = place.title_slugs.filter(slug => catalog.title(slug)).length
    return [place.id, t('location.titles', { n }, n)]
})))

function select(code: string | null, fromKeyboard = false) {
    selectedCode.value = code
    if (fromKeyboard) nextTick(() => panel.value?.focusHeading())
}

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && selectedCode.value && !settingsOpen.value) selectedCode.value = null
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

// The hunt's item of this scene floats somewhere around the globe, somewhere else every visit (utils/stoneModel.ts).
const {
    sceneStones, stoneButtons, stonesAttr, huntAttr,
    onFound: onStoneFound, onScreen: onStoneScreen, onHover: onStoneHover, onPeek: onStonePeek,
} = useSceneCollectibles('scene_earth', freeZoneClearance)
</script>
