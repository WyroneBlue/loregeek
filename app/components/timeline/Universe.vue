<template>
    <!-- The 3D view of the timeline (LRGUI / nPwc3, settings OJBCX / mqcvj).
         Same titles, order and filters as the list. The scene fills the
         viewport behind the navigation; this file holds only the HTML
         controls, the WebGL part loads lazily (UniverseCanvas). -->
    <ThreeStage>
        <div
            ref="sceneHost"
            class="fixed inset-0 z-0 bg-bg"
            data-testid="timeline-3d"
            :data-scene-layout="sceneState?.layout"
            :data-scene-bg="sceneState?.background"
            :data-scene-cards="sceneState?.cards"
            :data-scene-theme="settings.theme"
            :data-watcher="watcherVisible ? profile.watcherStyle : undefined"
            :data-watcher-variant="watcherVisible ? watcherVariant ?? undefined : undefined"
            :data-watcher-revealed="watcherVisible && watcherRevealed ? 'true' : undefined"
            :data-stones="stonesAttr"
            :data-hunt="huntAttr"
            :data-focus-mode="focusMode ? 'on' : undefined"
            :data-scene-insets="insetsAttr"
            :data-focus-y="focusY ?? undefined"
        >
            <div class="absolute inset-0" aria-hidden="true" data-scene-layer>
                <UniverseCanvas
                    v-if="items.length > 0 && !deferScene"
                    :items="sceneItems"
                    :focused-index="focusedIndex"
                    :hovered-slug="hoveredSlug"
                    :command="command"
                    :watcher-position="watcherVisible ? watcherPosition : null"
                    :watcher-revealed="watcherRevealed"
                    :phase-markers="phaseMarkers"
                    :insets="insets"
                    :stones="sceneStones"
                    @hover="hoveredSlug = $event"
                    @select="onSelect"
                    @update:focused-index="focus($event)"
                    @state="sceneState = $event"
                    @focus-y="focusY = $event"
                    @focus-rect="sceneRect = $event"
                    @rotating="rotating = $event"
                    @watcher-found="onWatcherFound"
                    @watcher-screen="watcherScreen = $event"
                    @watcher-variant="watcherVariant = $event"
                    @watcher-hover="watcherHover = $event"
                    @stone-found="onStoneFound"
                    @stone-screen="onStoneScreen"
                    @stone-hover="onStoneHover"
                />
            </div>

            <!-- Poster morph (useSharedPoster): while the focused poster flies to or
                 from its title page, an HTML copy lies exactly over the WebGL card. -->
            <div v-if="posterGhost" class="pointer-events-none fixed overflow-hidden rounded-poster" :style="posterGhost.style" aria-hidden="true" data-testid="poster-ghost">
                <img v-if="posterGhost.src" :src="posterGhost.src" alt="" class="size-full object-cover" decoding="sync">
            </div>

            <!-- The Watcher, when he is in view: a labelled button over him. -->
            <EasterEggsWatcherButton :screen="watcherVisible ? watcherInZone : null" @found="onWatcherFound" @reveal="watcherPeek = $event" />
            <!-- 4 · Hidden extra: whatever the hunt hides in this scene today; a labelled button over it while it is in view. -->
            <EasterEggsSpotButton
                v-for="stone in stoneButtons"
                :key="stone.code"
                :screen="stone.screen"
                :label="$t('extras.spotLabel')"
                :testid="`collectible-${stone.code}`"
                @found="onStoneFound(stone.code)"
                @reveal="onStonePeek(stone.code, $event)"
            />

            <!-- Touch in "Per titel": a held finger rotates the camera. The free zone
                 gets an accent frame and a "Draaien" label while it does. -->
            <Transition
                enter-active-class="transition-opacity duration-150 ease-out"
                leave-active-class="transition-opacity duration-150 ease-in"
                enter-from-class="opacity-0"
                leave-to-class="opacity-0"
            >
                <div
                    v-if="rotating"
                    class="pointer-events-none absolute inset-x-2 z-10 rounded-sheet border-2 border-accent"
                    :style="{ top: `${insets.top}px`, bottom: `${insets.bottom + 8}px` }"
                    role="status"
                    data-testid="scene-rotating"
                >
                    <span class="absolute inset-x-0 top-3 mx-auto flex w-fit items-center gap-1.5 rounded-full border border-accent bg-bg-raised px-3 py-1.5 text-sm font-semibold text-accent shadow-raised">
                        <Rotate3d class="size-4 shrink-0" aria-hidden="true" />
                        {{ $t('timeline.view.rotating') }}
                    </span>
                </div>
            </Transition>

            <!-- Focus mode: only the scene and this way back. -->
            <ThreeFocusExit v-if="focusMode" ref="focusExit" @exit="exitFocusMode" />

            <!-- Auto-tour status, just above the bottom panel or dock; a tap anywhere stops the tour. -->
            <div v-if="touring" class="pointer-events-none absolute inset-x-0 z-20 flex justify-center px-4" :style="{ bottom: `${insets.bottom + 12}px` }" role="status">
                <button
                    type="button"
                    class="pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full border border-border bg-bg-raised px-4 text-sm font-semibold text-fg shadow-raised"
                    data-tour-toggle
                    data-testid="tour-status"
                    @click="stopTour"
                >
                    <span class="size-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                    {{ $t('three.settings.tour.status', { n: focusedIndex + 1, total: items.length }) }}
                </button>
            </div>

            <!-- Mobile and tablet (LRGUI, OJBCX; v2 XCpku). -->
            <div
                v-show="!focusMode"
                class="pointer-events-none absolute inset-0 flex flex-col pb-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px))] tablet:pb-0 desktop:hidden"
            >
                <!-- 1 · Top band: header and phase chips on a scrim. -->
                <TimelineUniverseBand ref="mobileBand" class="flex flex-col pb-1 tablet:pt-16">
                    <header class="pointer-events-auto flex h-16 items-center justify-between gap-3 ps-5 pe-4 tablet:px-gutter-d">
                        <h1 class="type-display text-title leading-none text-fg">{{ $t('timeline.title') }}</h1>
                        <TimelineViewToggle />
                    </header>
                    <nav class="pointer-events-auto" :aria-label="$t('timeline.view.phases')">
                        <ul class="flex gap-2 overflow-x-auto ps-5 pe-4 tablet:px-gutter-d" data-testid="phase-chips">
                            <li v-for="group in phases" :key="group.key" class="shrink-0">
                                <UiChip :selected="group.key === focusedPhaseKey" :disabled="group.firstIndex < 0" @update:selected="jumpToPhase(group.key)">
                                    {{ group.label }}
                                </UiChip>
                            </li>
                        </ul>
                    </nav>
                </TimelineUniverseBand>

                <div class="flex-1" />

                <!-- 2 · Bottom panel: camera controls, the selected title, prev/next and (5) the hint.
                     Collapsible: folded, only previous/next and the toggle between them stay. -->
                <section
                    :id="`${uid}-panel`"
                    ref="mobilePanel"
                    class="pointer-events-auto flex flex-col gap-2.5 rounded-t-sheet border border-b-0 border-border bg-bg-raised px-4 pt-3 pb-3 tablet:mx-auto tablet:w-full tablet:max-w-xl"
                    :data-collapsed="panelCollapsed || undefined"
                    data-testid="scene-panel"
                    data-zoomable
                >
                    <!-- Grip (as on UiSheet): tap toggles, drag down folds, drag up unfolds.
                         Hidden from assistive tech; the chevron is the accessible control. -->
                    <div
                        v-if="focused"
                        class="-mt-3 -mb-1 flex h-6 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
                        aria-hidden="true"
                        data-testid="scene-panel-grip"
                        @pointerdown="panelGrip.onPointerdown"
                        @pointermove="panelGrip.onPointermove"
                        @pointerup="panelGrip.onPointerup"
                        @pointercancel="panelGrip.onPointercancel"
                    >
                        <div :class="['h-1 w-9 rounded-full transition-colors duration-150', panelGrip.dragging.value ? 'bg-fg-muted' : 'bg-border-strong']" />
                    </div>
                    <div v-show="!panelCollapsed" class="flex flex-wrap items-center gap-2" role="group" :aria-label="$t('three.camera.label')">
                        <ThreePillButton v-if="!hereHidden" :icon="LocateFixed" :label="$t('three.camera.here')" :disabled="hereDisabled" surface @click="goHere" />
                        <ThreePillButton
                            v-for="target in jumpTargets"
                            :key="target.kind"
                            :icon="target.icon"
                            :label="target.shortLabel"
                            surface
                            :data-testid="`jump-${target.kind}`"
                            @click="goToTarget(target.indices)"
                        />
                        <ThreePillButton :icon="RotateCcw" :label="$t('three.camera.reset')" icon-only surface @click="sendCommand('reset')" />
                        <ThreePillButton
                            :icon="touring ? Square : Play"
                            :label="touring ? $t('three.settings.tour.stop') : $t('three.settings.tour.start')"
                            icon-only
                            :active="touring"
                            :disabled="!touring && !next"
                            surface
                            data-tour-toggle
                            data-testid="tour-toggle"
                            @click="toggleTour"
                        />
                        <span class="flex-1" />
                        <ThreePillButton :icon="Maximize2" :label="$t('three.camera.focus')" icon-only surface data-testid="focus-mode" @click="toggleFocus" />
                        <ThreePillButton
                            :icon="SlidersHorizontal"
                            :label="$t('three.settings.open')"
                            icon-only
                            surface
                            :active="settingsOpen"
                            data-testid="view3d-settings-open"
                            @click="settingsOpen = true"
                        />
                    </div>

                    <template v-if="focused">
                        <div
                            v-show="!panelCollapsed"
                            class="flex items-center gap-3 rounded-card border border-accent bg-surface p-3"
                            :aria-label="focused.title.title"
                            role="group"
                            data-testid="selected-title"
                        >
                            <NuxtLink :to="`/title/${focused.title.slug}`" class="flex min-w-0 flex-1 items-center gap-3 rounded-control-inner">
                                <span class="w-13 shrink-0"><UiPoster :src="focused.title.poster_url" alt="" size="fill" /></span>
                                <span class="flex min-w-0 flex-1 flex-col gap-0.75">
                                    <span class="text-xs font-semibold text-accent">{{ focusLabel(false) }}</span>
                                    <span class="truncate text-[1.0625rem] font-semibold text-fg" data-testid="selected-title-name">{{ focused.title.title }}</span>
                                    <span class="truncate text-meta text-fg-muted">{{ focused.meta }}</span>
                                </span>
                            </NuxtLink>
                            <UiStatusCheck :status="focused.status" :title="focused.title.title" @toggle="$emit('toggle', focused.title)" />
                        </div>
                        <div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                            <ThreePillButton
                                :icon="ChevronLeft"
                                mirror
                                surface
                                :label="previous?.title.title ?? ''"
                                :aria-label="previous ? $t('timeline.view.previous', { title: previous.title.title }) : undefined"
                                :disabled="!previous"
                                align="start"
                                class="w-full min-w-0"
                                data-testid="focus-prev"
                                @click="step(-1)"
                            />
                            <ThreePillButton
                                :icon="panelCollapsed ? ChevronUp : ChevronDown"
                                :label="panelCollapsed ? $t('timeline.view.panelShow') : $t('timeline.view.panelHide')"
                                icon-only
                                surface
                                :aria-expanded="!panelCollapsed"
                                :aria-controls="`${uid}-panel`"
                                data-testid="scene-panel-toggle"
                                @click="view3d.setPanelCollapsed(!panelCollapsed)"
                            />
                            <ThreePillButton
                                :icon="ChevronRight"
                                mirror
                                surface
                                trailing-icon
                                :label="next?.title.title ?? ''"
                                :aria-label="next ? $t('timeline.view.next', { title: next.title.title }) : undefined"
                                :disabled="!next"
                                align="end"
                                class="w-full min-w-0"
                                data-testid="focus-next"
                                @click="step(1)"
                            />
                        </div>
                    </template>
                    <p v-else class="py-3 text-center text-ui text-fg-2">{{ $t('timeline.view.empty') }}</p>
                    <p v-show="!panelCollapsed" class="text-center text-xs text-fg-muted" data-testid="scene-hint">{{ $t(hintKey(coarsePointer)) }}</p>
                </section>
            </div>

            <!-- Desktop, variant A (Rwxnh, zUSUN, n6XCJ3): the scene runs edge to
                 edge; the controls float over it in four groups. Top start: the
                 Overzicht panel and List/3D. Top end: Weergave and Focus. Bottom
                 end: the camera. Bottom centre: the selected title with the scrubber. -->
            <div v-show="!focusMode" class="pointer-events-none absolute inset-0 hidden desktop:block">
                <div
                    ref="desktopTopBar"
                    :class="[TOOLBAR, 'start-4', SCENE_TOP]"
                    data-testid="scene-toolbar-start"
                    data-zoomable
                >
                    <button
                        type="button"
                        :class="TOOLBAR_BUTTON"
                        :aria-expanded="view3d.overviewOpen"
                        :aria-controls="`${uid}-overview`"
                        :aria-label="view3d.overviewOpen ? $t('timeline.overview.hide') : $t('timeline.overview.show')"
                        :data-tooltip="view3d.overviewOpen ? $t('timeline.overview.hide') : undefined"
                        data-testid="overview-toggle"
                        @click="view3d.setOverviewOpen(!view3d.overviewOpen)"
                    >
                        <component :is="view3d.overviewOpen ? PanelLeftClose : PanelLeftOpen" class="size-4.5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                        <span v-if="!view3d.overviewOpen" aria-hidden="true">{{ $t('timeline.overview.title') }}</span>
                    </button>
                    <span class="h-6 w-px bg-border" aria-hidden="true" />
                    <TimelineViewToggle bare />
                </div>

                <Transition name="lg-popover">
                    <aside
                        v-if="view3d.overviewOpen"
                        :id="`${uid}-overview`"
                        ref="desktopAside"
                        class="pointer-events-auto absolute start-4 top-[calc(var(--lg-nav-height)+5rem)] flex max-h-[calc(100dvh-var(--lg-nav-height)-16.5rem)] w-76 origin-top-left flex-col overflow-hidden rounded-sheet border border-border bg-bg-raised shadow-raised rtl:origin-top-right"
                        data-testid="scene-side-panel"
                        data-zoomable
                    >
                        <TimelineUniverseOverview
                            :items="items"
                            :groups="phases"
                            :focused-index="focusedIndex"
                            :here-slug="hereSlug"
                            @jump="jumpToPhase"
                            @focus="focus"
                        />
                    </aside>
                </Transition>

                <ThreeViewToolbar
                    ref="viewToolbar"
                    :class="['end-4', SCENE_TOP]"
                    :settings-open="settingsOpen"
                    :popover-id="`${uid}-popover`"
                    data-testid="scene-toolbar-end"
                    @settings="settingsOpen = !settingsOpen"
                    @focus="toggleFocus"
                />

                <ThreeSettingsPopover
                    :id="`${uid}-popover`"
                    :open="settingsOpen && isDesktop"
                    :trigger="desktopSettingsButton"
                    @update:open="settingsOpen = $event"
                />

                <!-- Camera: a rail at the bottom end, like a map. -->
                <ThreeCameraRail
                    ref="desktopRail"
                    class="end-4 bottom-4"
                    data-testid="scene-camera"
                    :recentre-label="$t('three.camera.here')"
                    :recentre-disabled="hereDisabled"
                    :recentre-hint="focusedIsHere ? $t('three.camera.hereNow') : $t('three.camera.hereNone')"
                    :recentre-hidden="hereHidden"
                    :reset-label="$t('three.camera.resetLabel')"
                    :playing="touring"
                    :play-disabled="!next"
                    :play-label="touring ? $t('three.settings.tour.stop') : $t('three.settings.tour.start')"
                    play-testid="tour-toggle-desktop"
                    @recentre="goHere"
                    @zoom-in="sendCommand('zoomIn')"
                    @zoom-out="sendCommand('zoomOut')"
                    @reset="sendCommand('reset')"
                    @toggle-play="toggleTour"
                >
                    <template #targets>
                        <button
                            v-for="target in jumpTargets"
                            :key="target.kind"
                            type="button"
                            :class="SCENE_RAIL_BUTTON"
                            :aria-label="target.label"
                            :data-tooltip="target.label"
                            data-tooltip-side="start"
                            :data-testid="`jump-${target.kind}-desktop`"
                            @click="goToTarget(target.indices)"
                        >
                            <component :is="target.icon" class="size-5 text-accent" aria-hidden="true" />
                        </button>
                    </template>
                </ThreeCameraRail>

                <!-- The selected title and the scrubber, an island at the bottom centre. -->
                <section
                    ref="desktopDock"
                    class="pointer-events-auto absolute inset-x-0 bottom-4 mx-auto flex w-[min(48rem,calc(100%-10rem))] flex-col gap-3 rounded-sheet border border-border bg-bg-raised p-3 shadow-raised"
                    :aria-describedby="`${uid}-hint`"
                    data-testid="scene-dock"
                    data-zoomable
                >
                    <!-- How the scene responds, per movement mode; variant A shows no hint line, so it is for assistive tech. -->
                    <p :id="`${uid}-hint`" class="sr-only" data-testid="scene-hint-desktop">{{ $t(hintKey(false)) }}</p>
                    <div
                        v-if="focused"
                        class="flex items-center gap-4 ps-1"
                        role="group"
                        :aria-label="focused.title.title"
                        data-testid="selected-title-desktop"
                    >
                        <NuxtLink :to="`/title/${focused.title.slug}`" class="w-12 shrink-0 rounded-poster" tabindex="-1" aria-hidden="true">
                            <UiPoster :src="focused.title.poster_url" alt="" size="fill" />
                        </NuxtLink>
                        <div class="flex min-w-0 flex-1 flex-col gap-1">
                            <p class="flex min-w-0 items-center gap-2 text-meta">
                                <template v-if="focusedIsHere">
                                    <span class="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                                    <span class="shrink-0 font-semibold text-accent">{{ $t('timeline.here.label') }}</span>
                                </template>
                                <span class="truncate text-fg-muted">{{ positionLabel }}</span>
                            </p>
                            <h2 :class="['type-display truncate leading-none text-fg', islandTitleSize]" :title="focused.title.title">{{ focused.title.title }}</h2>
                            <span class="truncate text-sm text-fg-muted">{{ focused.meta }}</span>
                        </div>
                        <div class="flex shrink-0 gap-2">
                            <UiButton v-if="focused.status !== 'watched'" variant="primary" :icon="Check" @click="$emit('toggle', focused.title)">
                                {{ $t('timeline.view.markWatched') }}
                            </UiButton>
                            <UiButton v-else variant="secondary" :icon="CircleCheck" @click="$emit('toggle', focused.title)">
                                {{ $t('timeline.view.watched') }}
                            </UiButton>
                            <UiButton variant="secondary" :to="`/title/${focused.title.slug}`">{{ $t('timeline.view.open') }}</UiButton>
                        </div>
                    </div>
                    <p v-else class="px-1 py-3 text-ui text-fg-2">{{ $t('timeline.view.empty') }}</p>

                    <div v-if="items.length > 0" class="flex items-center gap-3 rounded-card bg-surface px-2 py-1.5">
                        <button
                            type="button"
                            :disabled="!previous"
                            :class="[DOCK_STEP, simpleDock ? 'min-w-0 max-w-[45%] pe-3' : 'shrink-0']"
                            :aria-label="previous ? $t('timeline.view.previous', { title: previous.title.title }) : undefined"
                            :data-tooltip="previous && !simpleDock ? $t('timeline.view.previous', { title: previous.title.title }) : undefined"
                            data-testid="focus-prev-desktop"
                            @click="step(-1)"
                        >
                            <ChevronLeft class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                            <span class="w-7 shrink-0"><UiPoster :src="previous?.title.poster_url" alt="" size="fill" /></span>
                            <span v-if="simpleDock" class="flex min-w-0 flex-col items-start text-start">
                                <span class="text-xs text-fg-muted">{{ $t('timeline.view.previousShort') }}</span>
                                <span class="max-w-full truncate text-sm font-semibold">{{ previous?.title.title }}</span>
                            </span>
                        </button>
                        <TimelineUniverseScrubber v-if="!simpleDock" :items="items" :groups="phases" :focused-index="focusedIndex" :here-slug="hereSlug" @focus="focus" />
                        <span v-else class="flex-1" />
                        <button
                            type="button"
                            :disabled="!next"
                            :class="[DOCK_STEP, simpleDock ? 'min-w-0 max-w-[45%] ps-3' : 'shrink-0']"
                            :aria-label="next ? $t('timeline.view.next', { title: next.title.title }) : undefined"
                            :data-tooltip="next && !simpleDock ? $t('timeline.view.next', { title: next.title.title }) : undefined"
                            data-testid="focus-next-desktop"
                            @click="step(1)"
                        >
                            <span v-if="simpleDock" class="flex min-w-0 flex-col items-end text-end">
                                <span class="text-xs text-fg-muted">{{ $t('timeline.view.nextShort') }}</span>
                                <span class="max-w-full truncate text-sm font-semibold">{{ next?.title.title }}</span>
                            </span>
                            <span class="w-7 shrink-0"><UiPoster :src="next?.title.poster_url" alt="" size="fill" /></span>
                            <ChevronRight class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                        </button>
                    </div>
                </section>
            </div>

            <UiSheet
                v-if="!isDesktop"
                :open="settingsOpen"
                :title="$t('three.settings.title')"
                full-height
                data-testid="view3d-settings-sheet"
                @update:open="settingsOpen = $event"
            >
                <ThreeView3dSettings />
            </UiSheet>

            <DevFpsOverlay v-if="showFps" />
        </div>

        <template #fallback>
            <div class="flex min-h-[calc(100dvh-8rem)] flex-col" data-testid="timeline-3d-unavailable">
                <header class="flex h-16 items-center justify-between gap-3 tablet:pt-6 desktop:pt-10">
                    <h1 class="type-display text-title leading-none text-fg">{{ $t('timeline.title') }}</h1>
                    <TimelineViewToggle />
                </header>
                <ThreeUnavailable @action="view3d.setTimelineView('list')" />
            </div>
        </template>
    </ThreeStage>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { CalendarClock, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleCheck, ListX, LocateFixed, Maximize2, PanelLeftClose, PanelLeftOpen, Play, Rotate3d, RotateCcw, SlidersHorizontal, Square } from 'lucide-vue-next'
import { nextInCycle } from '#shared/catalog'
import type { McuTitle, PhaseLabel } from '#shared/schemas'
import type { TimelineItem } from '~/composables/useTimeline'
import type { CameraCommand, PhaseMarker, UniverseItem, UniverseSceneState, WatcherScreen, WatcherVariant } from '~/types/universe'
import { phaseStarts, stepIndex } from '~/utils/timelineLayout'
import { startIndex } from '~/utils/favoriteHeroes'
import { getSessionStorage, readTimelinePosition, rememberedIndex, writeTimelinePosition } from '~/utils/timelinePosition'
import { getStorage, readJson, STORAGE_KEYS, writeJson } from '~/utils/storage'
import { viewTransitionControl } from '~/utils/viewTransition'
import { flightProfile, TITLE_FLIGHT_SECONDS } from '~/utils/view3d'
import { SCENE_DOCK_STEP as DOCK_STEP, SCENE_RAIL_BUTTON, SCENE_TOOLBAR as TOOLBAR, SCENE_TOOLBAR_BUTTON as TOOLBAR_BUTTON, SCENE_TOP } from '~/utils/sceneChrome'
import ThreeLoading from '~/components/three/Loading.vue'

// The only way into three.js from here: a separate chunk, fetched once WebGL is confirmed.
const UniverseCanvas = defineAsyncComponent({
    loader: () => import('./UniverseCanvas.vue'),
    loadingComponent: ThreeLoading,
    delay: 150,
})

const props = defineProps<{
    items: TimelineItem[]
    groups: Array<{ key: string, label: string, watched: number, total: number }>
    hereSlug: string | null
}>()

defineEmits<{ toggle: [title: McuTitle] }>()

const { t } = useI18n()
const uid = useId()
const appSettings = useSettingsStore()
const view3d = useView3dStore()
const { settings, profile, motion, transition } = useView3d()

// The hint follows the settings: Per titel or Vrij, and swipe/pinch for touch
// or wheel/keys for a mouse (the primary pointer decides on mobile and tablet).
const coarsePointer = ref(false)
let pointerQuery: MediaQueryList | null = null
const onPointerQuery = (event: MediaQueryListEvent) => { coarsePointer.value = event.matches }
onMounted(() => {
    if (typeof window.matchMedia !== 'function') return
    pointerQuery = window.matchMedia('(pointer: coarse)')
    coarsePointer.value = pointerQuery.matches
    pointerQuery.addEventListener?.('change', onPointerQuery)
})
onBeforeUnmount(() => pointerQuery?.removeEventListener?.('change', onPointerQuery))
function hintKey(touch: boolean): string {
    const snap = settings.value.movement === 'snap'
    if (touch) return snap ? 'timeline.view.hintTouchSnap' : 'timeline.view.hintTouchFree'
    return snap ? 'timeline.view.hintSnap' : 'timeline.view.hintFree'
}
const { width } = useViewport()
const isDesktop = computed(() => width.value >= 1200)
const { showFps } = useRenderStats()

const sceneItems = computed<UniverseItem[]>(() => props.items.map(entry => ({
    slug: entry.title.slug,
    title: entry.title.title,
    posterUrl: entry.title.poster_url ?? null,
    phase: (entry.title.phase ?? null) as PhaseLabel | null,
    status: entry.status,
})))

const hereIndex = computed(() => (props.hereSlug ? props.items.findIndex(entry => entry.title.slug === props.hereSlug) : -1))
// "Starten bij": the first title, the last focused one on this device
// (`loregeek:3d-last-title`), "Hier ben je" or the favourite hero's first
// title; a missing target falls back to "Hier ben je", then the first title.
const localStore = import.meta.client ? getStorage() : null
const readLastSlug = () => {
    const slug = readJson<unknown>(localStore, STORAGE_KEYS.lastTitle3d, null)
    return typeof slug === 'string' && slug.length > 0 ? slug : null
}
const openingIndex = () => startIndex(props.items.map(entry => entry.title.slug), {
    startAt: settings.value.startAt,
    favoriteHero: settings.value.favoriteHero,
    hereSlug: props.hereSlug,
    lastSlug: readLastSlug(),
})
// Back from a title page, after a reload or a tab switch: the title that was
// focused in this browser tab (utils/timelinePosition.ts), else the opening title.
const sessionStore = import.meta.client ? getSessionStorage() : null
const focusedIndex = ref(rememberedIndex(
    props.items.map(entry => entry.title.slug),
    readTimelinePosition(sessionStore).focusedSlug,
    openingIndex(),
))
watch(() => props.items[focusedIndex.value]?.title.slug, (slug) => {
    if (!slug) return
    writeTimelinePosition(sessionStore, { focusedSlug: slug })
    writeJson(localStore, STORAGE_KEYS.lastTitle3d, slug)
})
// Changing "Starten bij" (or the hero) while the view is open jumps there.
// A primitive key: store.update() replaces the settings object, so a getter
// returning a fresh array would fire on every other setting (theme, graphics).
watch(() => `${settings.value.startAt}|${settings.value.favoriteHero ?? ''}`, () => {
    focus(openingIndex())
})
const { slug: morphingSlug, sceneRect, posterStyle } = useSharedPoster()
/** The focused 3D poster's box while it morphs to or from the title page (an HTML copy over the WebGL card). */
// Arriving with a poster morph (back from its title page), the scene starts
// only after the transition: building it would stall the animation. The HTML
// copy keeps standing in for the poster until the scene has drawn.
const deferScene = ref(Boolean(morphingSlug.value))
const holdGhost = ref(Boolean(morphingSlug.value))
watch(morphingSlug, (slug) => {
    if (!slug) deferScene.value = false
})
const posterGhost = computed(() => {
    const entry = focused.value
    const rect = sceneRect.value
    if (!entry || !rect || (morphingSlug.value !== entry.title.slug && !holdGhost.value)) return null
    return { src: entry.title.poster_url, style: { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px`, ...posterStyle(entry.title.slug) } }
})
// The HTML around the scene (with the poster that morphs) is ready on mount;
// the scene itself fades in, so the screen transition need not wait for it.
onMounted(() => nextTick(() => viewTransitionControl.ready()))
const hoveredSlug = ref<string | null>(null)
const command = ref<CameraCommand | null>(null)
const settingsOpen = ref(false)
/** Touch in "Per titel": a held finger rotates the camera right now (UniverseScene). */
const rotating = ref(false)

// Filters can change the list while the view is open: stay on the same title.
watch(() => props.items.map(entry => entry.title.slug), (slugs, previous) => {
    const slug = previous?.[focusedIndex.value]
    const index = slug ? slugs.indexOf(slug) : -1
    focusedIndex.value = index >= 0 ? index : openingIndex()
})

const sceneState = ref<UniverseSceneState | null>(null)
// The scene's first report: it has drawn, so the morph's stand-in can go.
watch(sceneState, (state) => {
    if (state && holdGhost.value && !morphingSlug.value) holdGhost.value = false
})
watch(morphingSlug, (slug) => {
    if (!slug && sceneState.value) holdGhost.value = false
})

// Phase labels: the translated phase name at the first poster of each phase (a 3D setting, off by default).
const phaseMarkers = computed<PhaseMarker[]>(() => {
    if (!settings.value.phaseLabels) return []
    const phases = props.items.map(entry => (entry.title.phase ?? null) as PhaseLabel | null)
    return phaseStarts(phases).map(index => ({ index, text: t(phaseLabelKey(phases[index] ?? null)) }))
})

// Focus mode: the scene alone, without navigation and panels (Esc, F or the button leaves it).
const focusExit = ref<{ focus: () => void } | null>(null)
const viewToolbar = ref<{ settingsButton: HTMLButtonElement | null, focusButton: HTMLButtonElement | null } | null>(null)
const desktopSettingsButton = computed(() => viewToolbar.value?.settingsButton ?? null)
const { focusMode, toggleFocus, exitFocusMode } = useSceneFocusMode({
    exit: focusExit,
    toggle: () => viewToolbar.value?.focusButton ?? null,
    isDesktop,
    beforeToggle: () => {
        settingsOpen.value = false
    },
})

// v2 callout 6: the HTML band and panels leave a free zone; the camera puts
// its focus point there (utils/sceneFraming.ts).
const sceneHost = ref<HTMLElement | null>(null)
const mobileBand = ref<ComponentPublicInstance | null>(null)
const mobilePanel = ref<HTMLElement | null>(null)
const desktopTopBar = ref<HTMLElement | null>(null)
const desktopAside = ref<HTMLElement | null>(null)
const desktopDock = ref<HTMLElement | null>(null)
const desktopRail = ref<ComponentPublicInstance | null>(null)
const { insets, freeZoneClearance, insetsAttr } = useSceneInsets({
    container: sceneHost,
    top: [mobileBand, desktopTopBar],
    bottom: [mobilePanel, desktopDock],
    left: [desktopAside],
    right: [desktopRail],
    deps: [focusMode, () => focusedIndex.value, () => props.items.length, () => view3d.overviewOpen, () => view3d.panelCollapsed],
})

/**
 * Mobile and tablet: the bottom panel folded to previous/next (stored on this
 * device). Without a focused title there is no previous/next row with the
 * toggle, so the panel then stays open.
 */
const panelCollapsed = computed(() => view3d.panelCollapsed && focused.value !== null)
const panelGrip = usePanelFoldDrag({ collapsed: panelCollapsed, setCollapsed: collapsed => view3d.setPanelCollapsed(collapsed) })

/** Bottom island: the full scrubber, or just previous/next with their titles (Weergave → Onderbalk). */
const simpleDock = computed(() => view3d.dockMode === 'simple')

// Test hook (dev and E2E builds only): the focused poster's height on screen.
const focusY = ref<number | null>(null)

const focused = computed(() => props.items[focusedIndex.value] ?? null)
const previous = computed(() => props.items[focusedIndex.value - 1] ?? null)
const next = computed(() => props.items[focusedIndex.value + 1] ?? null)

const keyOf = (entry: TimelineItem) => phaseKey((entry.title.phase ?? null) as PhaseLabel | null)
const focusedPhaseKey = computed(() => (focused.value ? keyOf(focused.value) : null))
const focusedIsHere = computed(() => focused.value?.title.slug === props.hereSlug)
/** Long titles get a smaller size, so the island keeps its height (the free zone and camera stay put); truncation is the last resort. */
const islandTitleSize = computed(() => {
    const length = focused.value?.title.title.length ?? 0
    if (length > 34) return 'text-[1.125rem]'
    if (length > 22) return 'text-[1.375rem]'
    return 'text-[1.75rem]'
})
/** "Fase 1, titel 4 van 6" (the island shows "Hier ben je" next to it). */
const positionLabel = computed(() => {
    const entry = focused.value
    if (!entry) return ''
    const inPhase = props.items.filter(other => keyOf(other) === keyOf(entry))
    return t('timeline.view.phaseLabelLong', {
        phase: t(phaseLabelKey((entry.title.phase ?? null) as PhaseLabel | null)),
        n: inPhase.indexOf(entry) + 1,
        total: inPhase.length,
    })
})

const phases = computed(() => props.groups.map(group => ({
    ...group,
    firstIndex: props.items.findIndex(entry => keyOf(entry) === group.key),
})))

function focusLabel(long: boolean): string {
    const entry = focused.value
    if (!entry) return ''
    const phase = t(phaseLabelKey((entry.title.phase ?? null) as PhaseLabel | null))
    const inPhase = props.items.filter(other => keyOf(other) === keyOf(entry))
    const n = inPhase.indexOf(entry) + 1
    const here = entry.title.slug === props.hereSlug
    if (!long) return here ? t('timeline.view.hereLabel', { phase }) : phase
    const params = { phase, n, total: inPhase.length }
    return here ? t('timeline.view.hereLabelLong', params) : t('timeline.view.phaseLabelLong', params)
}

function focus(index: number) {
    focusedIndex.value = stepIndex(index, 0, props.items.length)
}

function step(delta: number) {
    focus(focusedIndex.value + delta)
}

/** Opens the title page of `index`, focusing it first so its poster morphs from the panel. */
function openTitle(index: number) {
    const entry = props.items[index]
    if (!entry) return
    focus(index)
    void nextTick(() => {
        void navigateTo(`/title/${entry.title.slug}`)
    })
}

/**
 * A tap or click on a poster ("Klik op poster"): `focus` focuses it first and
 * opens it on a second tap; `open` opens it right away.
 */
function onSelect(index: number) {
    if (settings.value.posterClick === 'open' || index === focusedIndex.value) openTitle(index)
    else focus(index)
}

function goHere() {
    if (hereIndex.value >= 0) focus(hereIndex.value)
}

const hereDisabled = computed(() => hereIndex.value < 0 || focusedIsHere.value)

/**
 * The targets besides "Hier ben je". Upcoming is always there (when the list
 * has titles that are not out yet), so the end is one click away, whatever the
 * user still has open. Missed only shows when there are missed titles; it
 * never stands in the way of the others. Every click goes to the next title
 * and starts again after the last.
 */
const jumpTargets = computed(() => {
    const indices = (match: (entry: TimelineItem) => boolean) => props.items.flatMap((entry, index) => (match(entry) ? [index] : []))
    const upcoming = indices(entry => entry.title.release_status !== 'released')
    const missed = indices(entry => entry.missed)
    return [
        { kind: 'upcoming', icon: CalendarClock, indices: upcoming, label: t('three.camera.upcoming', { n: upcoming.length }), shortLabel: t('three.camera.upcomingShort', { n: upcoming.length }) },
        { kind: 'missed', icon: ListX, indices: missed, label: t('three.camera.missed', { n: missed.length }), shortLabel: t('three.camera.missedShort', { n: missed.length }) },
    ].filter(target => target.indices.length > 0)
})

/** Nothing left to go to as "Hier ben je": the button goes, instead of staying disabled, while there is another target. */
const hereHidden = computed(() => hereIndex.value < 0 && jumpTargets.value.length > 0)

function goToTarget(indices: readonly number[]) {
    const index = nextInCycle(indices, focusedIndex.value)
    if (index !== null) focus(index)
}

function jumpToPhase(key: string) {
    const group = phases.value.find(other => other.key === key)
    if (group && group.firstIndex >= 0) focus(group.firstIndex)
}

function sendCommand(kind: CameraCommand['kind']) {
    command.value = { kind, at: Date.now() }
}

function closeSettings() {
    settingsOpen.value = false
    if (isDesktop.value) nextTick(() => desktopSettingsButton.value?.focus())
}

// Arrow keys step through the timeline (keyboard access to prev/next);
// Home/End jump to the first/last title and Enter opens the focused one.
function isTypingTarget(target: EventTarget | null): boolean {
    return target instanceof HTMLElement
        && Boolean(target.closest('input, textarea, select, [contenteditable="true"], [role="radiogroup"], [role="dialog"], dialog'))
}

/** Enter on a button or link activates that control, never the focused title. */
function isControlTarget(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && Boolean(target.closest('button, a, [role="button"], [role="option"], [role="switch"]'))
}

function onKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
    if (settingsOpen.value && event.key === 'Escape') {
        closeSettings()
        return
    }
    if (focusMode.value && event.key === 'Escape') {
        exitFocusMode()
        return
    }
    if (event.key === 'f' || event.key === 'F') {
        event.preventDefault()
        toggleFocus()
        return
    }
    if (event.key === 'Enter') {
        if (isControlTarget(event.target)) return
        event.preventDefault()
        openTitle(focusedIndex.value)
        return
    }
    if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault()
        focus(event.key === 'Home' ? 0 : props.items.length - 1)
        return
    }
    const rtl = document.documentElement.dir === 'rtl'
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
    const backward = rtl ? 'ArrowRight' : 'ArrowLeft'
    if (event.key === forward || event.key === 'ArrowDown') {
        event.preventDefault()
        step(1)
    }
    else if (event.key === backward || event.key === 'ArrowUp') {
        event.preventDefault()
        step(-1)
    }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

// Auto-tour: plays the titles from the focused one, each flight in the chosen
// transition (a jump under reduced motion) followed by TOUR_PAUSE_MS. Any
// tap, wheel, key or drag stops it; the tour controls handle themselves.
const TOUR_PAUSE_MS = 2500
const touring = ref(false)
let tourTimer: ReturnType<typeof setTimeout> | null = null

function isTourControl(target: EventTarget | null): boolean {
    return target instanceof Element && Boolean(target.closest('[data-tour-toggle]'))
}

/** Enter and Space on a tour control activate it (its click toggles); any other input stops the tour. */
function onTourInterrupt(event: Event) {
    const activation = event instanceof KeyboardEvent ? event.key === 'Enter' || event.key === ' ' : true
    if (activation && isTourControl(event.target)) return
    stopTour()
}

function scheduleTourStep(delayMs: number) {
    if (tourTimer) clearTimeout(tourTimer)
    tourTimer = setTimeout(tourStep, delayMs)
}

function tourStep() {
    tourTimer = null
    if (!touring.value) return
    if (focusedIndex.value >= props.items.length - 1) {
        stopTour()
        return
    }
    focus(focusedIndex.value + 1)
    const flight = flightProfile(transition.value, motion.value, TITLE_FLIGHT_SECONDS).duration
    scheduleTourStep(flight * 1000 + TOUR_PAUSE_MS)
}

function startTour() {
    if (touring.value || focusedIndex.value >= props.items.length - 1) return
    touring.value = true
    settingsOpen.value = false
    window.addEventListener('pointerdown', onTourInterrupt, true)
    window.addEventListener('wheel', onTourInterrupt, { capture: true, passive: true })
    window.addEventListener('keydown', onTourInterrupt, true)
    scheduleTourStep(TOUR_PAUSE_MS)
}

function stopTour() {
    touring.value = false
    if (tourTimer) clearTimeout(tourTimer)
    tourTimer = null
    window.removeEventListener('pointerdown', onTourInterrupt, true)
    window.removeEventListener('wheel', onTourInterrupt, true)
    window.removeEventListener('keydown', onTourInterrupt, true)
}

function toggleTour() {
    if (touring.value) stopTour()
    else startTour()
}

onUnmounted(stopTour)

// The Watcher hides in the background now and then (utils/watcherSpawn.ts).
const { watcherPosition } = useWatcherSpawn('universe')
const watcherVisible = computed(() => appSettings.hiddenExtras && watcherPosition.value !== null)
const watcherScreen = ref<WatcherScreen | null>(null)
const watcherVariant = ref<WatcherVariant | null>(null)
// He hides in the dark; the pointer on him (canvas) or on his button, or keyboard focus, brings him out.
const watcherHover = ref(false)
const watcherPeek = ref(false)
const watcherRevealed = computed(() => watcherHover.value || watcherPeek.value)
const { discover } = useEasterEggs()

// His button only shows while he stands in the free zone, and it never reaches
// over the band or panels: its size is clipped to the room around his centre
// (at least a 44px target, else it hides), so it can't swallow taps on controls.
const watcherInZone = computed<WatcherScreen | null>(() => {
    const screen = watcherScreen.value
    if (!screen) return null
    const room = freeZoneClearance(screen.x, screen.y) * 2
    if (room < WATCHER_BUTTON_MIN) return null
    return { ...screen, size: Math.min(screen.size, room) }
})

function onWatcherFound() {
    void discover('the_watcher')
}

// The hunt's item of this scene hides somewhere outside the layout, somewhere else every visit (utils/stoneModel.ts).
const {
    sceneStones, stoneButtons, stonesAttr, huntAttr,
    onFound: onStoneFound, onScreen: onStoneScreen, onHover: onStoneHover, onPeek: onStonePeek,
} = useSceneCollectibles('scene_universe', freeZoneClearance)
</script>
