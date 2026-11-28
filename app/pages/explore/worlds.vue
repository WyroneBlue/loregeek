<template>
    <!-- Werelden (o782P / gdXg9): the worlds in space. The scene fills the
         viewport behind the navigation; three.js loads lazily. -->
    <ThreeStage>
        <div
            class="fixed inset-0 z-0 bg-bg"
            data-testid="explore-worlds"
            :data-scene-layout="sceneState?.layout"
            :data-scene-bg="sceneState?.background"
            :data-watcher="watcherVisible ? GRAPHICS_PROFILES[view3d.settings.graphics].watcherStyle : undefined"
            :data-watcher-variant="watcherVisible ? watcherVariant ?? undefined : undefined"
            :data-watcher-revealed="watcherVisible && watcherRevealed ? 'true' : undefined"
            :data-stones="stonesAttr"
            :data-hunt="huntAttr"
        >
            <!-- The scene starts below the top navigation (tablet and up), so no label sits under it. -->
            <div ref="sceneHost" class="absolute inset-0 tablet:top-(--lg-nav-height)" aria-hidden="true" data-scene-layer :data-scene-insets="insetsAttr">
                <WorldsCanvas
                    :worlds="worlds"
                    :labels="sceneLabels"
                    :unwatched="unwatched"
                    :hovered-code="hoveredCode"
                    :selected-code="selectedCode"
                    :filter-type="filterType"
                    :command="null"
                    :watcher-position="watcherVisible ? watcherPosition : null"
                    :watcher-revealed="watcherRevealed"
                    :insets="insets"
                    :stones="sceneStones"
                    @hover="hoveredCode = $event"
                    @select="select($event)"
                    @state="sceneState = $event"
                    @watcher-found="onWatcherFound"
                    @watcher-screen="watcherScreen = $event"
                    @watcher-variant="watcherVariant = $event"
                    @watcher-hover="watcherHover = $event"
                    @stone-found="onStoneFound"
                    @stone-screen="onStoneScreen"
                    @stone-hover="onStoneHover"
                />
            </div>

            <!-- The Watcher, when he is in view: a labelled button over him. -->
            <EasterEggsWatcherButton :screen="watcherVisible ? watcherInZone : null" @found="onWatcherFound" @reveal="watcherPeek = $event" />
            <!-- Hidden extra: whatever the hunt hides in this scene today; a labelled button over it while it is in view. -->
            <EasterEggsSpotButton
                v-for="stone in stoneButtons"
                :key="stone.code"
                :screen="stone.screen"
                :label="$t('extras.spotLabel')"
                :testid="`collectible-${stone.code}`"
                @found="onStoneFound(stone.code)"
                @reveal="onStonePeek(stone.code, $event)"
            />

            <!-- Mobile and tablet: header, type chips and tools on the top band (3D timeline v2 treatment). -->
            <div class="pointer-events-none absolute inset-0 flex flex-col desktop:hidden">
                <TimelineUniverseBand ref="mobileBand" class="flex flex-col pb-1 tablet:pt-16">
                    <header class="pointer-events-auto flex min-h-16 flex-wrap items-center gap-x-1 gap-y-1 py-1 ps-2 pe-4 tablet:ps-6 tablet:pe-gutter-d">
                        <UiIconButton :icon="ArrowLeft" mirror to="/explore" :label="$t('explore.back')" />
                        <h1 class="type-display text-title leading-none text-fg">{{ $t('explore.worlds.title') }}</h1>
                        <ExploreScopeSwitch class="ms-auto" current="space" />
                    </header>
                    <ul class="pointer-events-auto flex gap-2 overflow-x-auto ps-4 pe-4 tablet:px-gutter-d" :aria-label="$t('explore.types.label')">
                        <li v-for="option in typeOptions" :key="option.value ?? 'all'" class="shrink-0">
                            <UiChip :selected="filterType === option.value" @update:selected="setFilter(option.value)">
                                {{ option.chip }}
                            </UiChip>
                        </li>
                    </ul>
                    <div class="pointer-events-auto flex items-center justify-end gap-1 px-4 pt-2 tablet:px-gutter-d" data-testid="scene-tools">
                        <ThreePillButton :icon="SlidersHorizontal" :label="$t('three.settings.open')" icon-only :active="settingsOpen" data-testid="view3d-settings-open" @click="settingsOpen = true" />
                    </div>
                </TimelineUniverseBand>
            </div>

            <!-- Desktop: the top band under the navigation (a scrim; the free zone starts below it). -->
            <TimelineUniverseBand ref="desktopBand" class="pointer-events-none absolute inset-x-0 top-0 hidden h-44 desktop:flex" />

            <!-- Desktop. -->
            <aside ref="desktopAside" class="absolute start-10 top-25 hidden w-75 flex-col gap-5 rounded-sheet border border-border bg-bg-raised p-6 desktop:flex" data-testid="scene-side-panel" data-zoomable>
                <h1 class="type-display text-[2.75rem] leading-none text-fg">{{ $t('explore.worlds.title') }}</h1>
                <ExploreScopeSwitch current="space" block />
                <button
                    type="button"
                    class="inline-flex min-h-11 w-fit items-center gap-2 rounded-control border border-accent bg-surface px-3 text-sm font-semibold text-accent hover:bg-surface-hover"
                    data-testid="view3d-settings-open-desktop"
                    @click="settingsOpen = true"
                >
                    <SlidersHorizontal class="size-4" aria-hidden="true" />
                    {{ $t('three.settings.open') }}
                </button>
                <div class="flex flex-col gap-1" role="group" :aria-labelledby="`${uid}-types`">
                    <p :id="`${uid}-types`" class="text-meta font-semibold text-fg-2">{{ $t('explore.types.label') }}</p>
                    <button
                        v-for="option in typeOptions"
                        :key="option.value ?? 'all'"
                        type="button"
                        :aria-pressed="filterType === option.value"
                        :class="[
                            'flex min-h-11 w-full items-center justify-between rounded-control-inner px-3 text-sm transition-colors duration-150',
                            filterType === option.value ? 'bg-surface font-semibold text-fg' : 'font-medium text-fg-2 hover:bg-surface/60',
                        ]"
                        @click="setFilter(option.value)"
                    >
                        <span>{{ option.label }}</span>
                        <span class="text-meta font-normal text-fg-muted">{{ option.count }}</span>
                    </button>
                </div>
            </aside>

            <!-- Keyboard and screen-reader access to every world (the canvas is pointer-only). -->
            <nav class="sr-only focus-within:not-sr-only focus-within:absolute focus-within:start-4 focus-within:top-20 focus-within:z-20 focus-within:max-h-[60dvh] focus-within:overflow-y-auto focus-within:rounded-card focus-within:bg-bg-raised focus-within:p-2 desktop:focus-within:start-90 desktop:focus-within:top-25" :aria-label="$t('explore.worlds.title')">
                <ul>
                    <li v-for="world in visibleWorlds" :key="world.id">
                        <button type="button" class="flex min-h-11 w-full items-center px-3 text-start text-sm text-fg hover:bg-surface" @click="select(world.id, true)">
                            {{ world.name }}
                        </button>
                    </li>
                </ul>
            </nav>

            <PlanetLocationPanel
                v-if="selected"
                ref="panel"
                :location="selected"
                variant="posters"
                class="absolute inset-x-0 bottom-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px))] tablet:bottom-0 tablet:mx-auto tablet:max-w-xl desktop:inset-x-auto desktop:end-10 desktop:top-25 desktop:bottom-auto desktop:mx-0 desktop:w-95"
                @close="selectedCode = null"
            />

            <UiResponsiveSheet :open="settingsOpen" :title="$t('three.settings.title')" data-testid="view3d-settings-sheet" @update:open="settingsOpen = $event">
                <ThreeView3dSettings scene="worlds" />
            </UiResponsiveSheet>
        </div>

        <template #fallback>
            <div class="flex min-h-[calc(100dvh-8rem)] flex-col px-gutter-m tablet:px-gutter-d" data-testid="explore-worlds-unavailable">
                <header class="-ms-3 flex h-16 items-center gap-1 tablet:pt-6 desktop:pt-10">
                    <UiIconButton :icon="ArrowLeft" mirror to="/explore" :label="$t('explore.back')" />
                    <h1 class="type-display text-title leading-none text-fg">{{ $t('explore.worlds.title') }}</h1>
                </header>
                <ThreeUnavailable :body="$t('explore.unavailable.body')" :action-label="$t('explore.unavailable.action')" action-to="/explore" />
            </div>
        </template>
    </ThreeStage>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { ArrowLeft, SlidersHorizontal } from 'lucide-vue-next'
import type { LocationType } from '#shared/schemas'
import type { UniverseSceneState, WatcherScreen, WatcherVariant } from '~/types/universe'
import { GRAPHICS_PROFILES } from '~/utils/view3d'
import ThreeLoading from '~/components/three/Loading.vue'

definePageMeta({ layoutWidth: 'full' })

const WorldsCanvas = defineAsyncComponent({
    loader: () => import('~/components/planet/WorldsCanvas.vue'),
    loadingComponent: ThreeLoading,
    delay: 150,
})

const { t } = useI18n()
useHead({ title: () => t('explore.worlds.title') })

const uid = useId()
const appSettings = useSettingsStore()
const progress = useProgressStore()
const catalog = useCatalogStore()
const { worlds, worldTypeCounts, location } = usePlanetMode()

const hoveredCode = ref<string | null>(null)
const selectedCode = ref<string | null>(null)
const filterType = ref<LocationType | null>(null)
const panel = ref<(ComponentPublicInstance & { focusHeading: () => void }) | null>(null)
const view3d = useView3dStore()
const settingsOpen = ref(false)
const sceneState = ref<UniverseSceneState | null>(null)

const selected = computed(() => location(selectedCode.value))

// The band and panels leave a free zone; the camera target lands there (utils/sceneFraming.ts).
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
const visibleWorlds = computed(() => worlds.value.filter(world => filterType.value === null || world.type === filterType.value))

const typeOptions = computed(() => [
    { value: null, label: t('explore.types.all'), count: worlds.value.length, chip: t('explore.types.all') },
    ...WORLD_TYPES.map((type) => {
        const label = t(`location.type_${type}s`)
        const count = worldTypeCounts.value[type] ?? 0
        return { value: type, label, count, chip: t('explore.types.withCount', { label, n: count }) }
    }),
])

function catalogCount(slugs: readonly string[]): number {
    return slugs.filter(slug => catalog.title(slug)).length
}

const sceneLabels = computed(() => Object.fromEntries(worlds.value.map((world) => {
    const n = catalogCount(world.title_slugs)
    return [world.id, t('location.sceneLabel', { titles: t('location.titles', { n }, n), type: t(`location.type_${world.type}`) })]
})))

const unwatched = computed(() => worlds.value
    .filter(world => world.title_slugs.some(slug => catalog.title(slug) && progress.statusOf(slug) !== 'watched' && progress.statusOf(slug) !== 'skipped'))
    .map(world => world.id))

function setFilter(type: LocationType | null) {
    filterType.value = type
    if (selected.value && type !== null && selected.value.type !== type) selectedCode.value = null
}

function select(code: string | null, fromKeyboard = false) {
    // Earth is its own view: open the globe instead of a panel.
    if (code === 'earth') {
        void navigateTo('/explore/earth')
        return
    }
    selectedCode.value = code
    if (fromKeyboard) nextTick(() => panel.value?.focusHeading())
}

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && selectedCode.value && !settingsOpen.value) selectedCode.value = null
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

// The Watcher hides in the background now and then (utils/watcherSpawn.ts).
const { watcherPosition } = useWatcherSpawn('planet')
const watcherVisible = computed(() => appSettings.hiddenExtras && watcherPosition.value !== null)
const watcherScreen = ref<WatcherScreen | null>(null)
const watcherVariant = ref<WatcherVariant | null>(null)
// He hides in the dark; the pointer on him (canvas) or on his button, or keyboard focus, brings him out.
const watcherHover = ref(false)
const watcherPeek = ref(false)
const watcherRevealed = computed(() => watcherHover.value || watcherPeek.value)
const { discover } = useEasterEggs()
// His button only shows while he stands in the free zone, never over the band or panels.
// Same rule as the timeline: the button is clipped to the free zone (min. 44px), never over panels.
const watcherInZone = computed(() => {
    const screen = watcherScreen.value
    if (!screen) return null
    const room = freeZoneClearance(screen.x, screen.y) * 2
    if (room < WATCHER_BUTTON_MIN) return null
    return { ...screen, size: Math.min(screen.size, room) }
})

function onWatcherFound() {
    void discover('the_watcher')
}

// The hunt's item of this scene hides outside the worlds, somewhere else every visit (utils/stoneModel.ts).
const {
    sceneStones, stoneButtons, stonesAttr, huntAttr,
    onFound: onStoneFound, onScreen: onStoneScreen, onHover: onStoneHover, onPeek: onStonePeek,
} = useSceneCollectibles('scene_worlds', freeZoneClearance)
</script>
