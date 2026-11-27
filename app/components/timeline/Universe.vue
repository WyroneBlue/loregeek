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
            :data-watcher="watcherVisible ? settings.watcherStyle : undefined"
            :data-watcher-variant="watcherVisible ? watcherVariant ?? undefined : undefined"
            :data-watcher-revealed="watcherVisible && watcherRevealed ? 'true' : undefined"
            :data-focus-mode="focusMode ? 'on' : undefined"
            :data-scene-insets="insetsAttr"
            :data-focus-y="focusY ?? undefined"
        >
            <div class="absolute inset-0" aria-hidden="true" data-scene-layer>
                <UniverseCanvas
                    v-if="items.length > 0"
                    :items="sceneItems"
                    :focused-index="focusedIndex"
                    :hovered-slug="hoveredSlug"
                    :command="command"
                    :watcher-position="watcherVisible ? watcherPosition : null"
                    :watcher-revealed="watcherRevealed"
                    :phase-markers="phaseMarkers"
                    :insets="insets"
                    @hover="hoveredSlug = $event"
                    @select="focus($event)"
                    @update:focused-index="focus($event)"
                    @state="sceneState = $event"
                    @focus-y="focusY = $event"
                    @watcher-found="onWatcherFound"
                    @watcher-screen="watcherScreen = $event"
                    @watcher-variant="watcherVariant = $event"
                    @watcher-hover="watcherHover = $event"
                />
            </div>

            <!-- The Watcher, when he is in view: a labelled button over him. -->
            <EasterEggsWatcherButton :screen="watcherVisible ? watcherInZone : null" @found="onWatcherFound" @reveal="watcherPeek = $event" />

            <!-- Focus mode: only the scene and this way back. -->
            <div v-if="focusMode" class="absolute end-4 top-4 z-20 tablet:end-gutter-d">
                <ThreePillButton :icon="Minimize2" :label="$t('three.camera.focusExit')" data-testid="focus-mode-exit" @click="exitFocusMode" />
            </div>

            <!-- Mobile and tablet (LRGUI, OJBCX; v2 XCpku). -->
            <div
                v-show="!focusMode"
                class="pointer-events-none absolute inset-0 flex flex-col pb-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px))] tablet:pb-0 desktop:hidden"
            >
                <!-- 1 · Top band: header, phase chips and the stone button on a scrim. -->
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
                    <!-- 4 · Hidden extra: the Mind Stone ("Ergens in de 3D-tijdlijn"), a fixed button in the band. -->
                    <div class="flex h-11 items-center justify-end px-3 pt-1 tablet:px-gutter-d" data-testid="scene-tools">
                        <EasterEggsInfinityStone code="mind_stone" labelled />
                    </div>
                </TimelineUniverseBand>

                <div class="flex-1" />

                <!-- 2 · Bottom panel: camera controls, the selected title, prev/next and (5) the hint. -->
                <section
                    ref="mobilePanel"
                    class="pointer-events-auto flex flex-col gap-2.5 rounded-t-sheet border border-b-0 border-border bg-bg-raised px-4 pt-3 pb-3 tablet:mx-auto tablet:w-full tablet:max-w-xl"
                    data-testid="scene-panel"
                    data-zoomable
                >
                    <div class="flex flex-wrap items-center gap-2" role="group" :aria-label="$t('three.camera.label')">
                        <ThreePillButton :icon="LocateFixed" :label="$t('three.camera.here')" :disabled="hereIndex < 0" surface @click="goHere" />
                        <ThreePillButton :icon="RotateCcw" :label="$t('three.camera.reset')" surface @click="sendCommand('reset')" />
                        <span class="flex-1" />
                        <ThreePillButton :icon="Maximize2" :label="$t('three.camera.focus')" icon-only surface data-testid="focus-mode" @click="toggleFocusMode" />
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
                        <div v-if="settings.prevNext" class="flex justify-between gap-2">
                            <ThreePillButton
                                :icon="ChevronLeft"
                                mirror
                                surface
                                :label="previous?.title.title ?? ''"
                                :aria-label="previous ? $t('timeline.view.previous', { title: previous.title.title }) : undefined"
                                :disabled="!previous"
                                class="max-w-[48%]"
                                data-testid="focus-prev"
                                @click="step(-1)"
                            />
                            <ThreePillButton
                                :icon="ChevronRight"
                                mirror
                                surface
                                trailing-icon
                                :label="next?.title.title ?? ''"
                                :aria-label="next ? $t('timeline.view.next', { title: next.title.title }) : undefined"
                                :disabled="!next"
                                class="max-w-[48%]"
                                data-testid="focus-next"
                                @click="step(1)"
                            />
                        </div>
                    </template>
                    <p v-else class="py-3 text-center text-ui text-fg-2">{{ $t('timeline.view.empty') }}</p>
                    <p class="text-center text-xs text-fg-muted" data-testid="scene-hint">{{ $t('timeline.view.hintTouch') }}</p>
                </section>
            </div>

            <!-- Desktop (nPwc3, mqcvj; v2 QSnfV). -->
            <div v-show="!focusMode" class="pointer-events-none absolute inset-0 hidden desktop:block">
                <!-- 1 · Top band under the navigation, with (4) the stone button at the end. -->
                <TimelineUniverseBand ref="desktopBand" class="absolute inset-x-0 top-0 flex h-44 items-start justify-end px-6 pt-20">
                    <EasterEggsInfinityStone code="mind_stone" labelled />
                </TimelineUniverseBand>

                <aside
                    ref="desktopAside"
                    class="pointer-events-auto absolute start-10 top-25 flex max-h-[calc(100dvh-15.5rem)] w-80 flex-col gap-5 overflow-y-auto rounded-sheet border border-border bg-bg-raised p-6"
                    data-testid="scene-side-panel"
                    data-zoomable
                >
                    <h1 class="type-display text-[2.75rem] leading-none text-fg">{{ $t('timeline.title') }}</h1>
                    <TimelineViewToggle block />
                    <nav class="flex flex-col gap-1" :aria-labelledby="`${uid}-jump`">
                        <p :id="`${uid}-jump`" class="text-meta font-semibold text-fg-2">{{ $t('timeline.jump.label') }}</p>
                        <ul class="flex flex-col gap-1">
                            <li v-for="group in phases" :key="group.key">
                                <button
                                    type="button"
                                    :disabled="group.firstIndex < 0"
                                    :aria-current="group.key === focusedPhaseKey ? 'true' : undefined"
                                    :class="[
                                        'flex min-h-11 w-full items-center justify-between rounded-control-inner px-3 text-sm transition-colors duration-150 disabled:opacity-40',
                                        group.key === focusedPhaseKey ? 'bg-surface font-semibold text-fg' : 'font-medium text-fg-2 hover:bg-surface/60',
                                    ]"
                                    @click="jumpToPhase(group.key)"
                                >
                                    <span>{{ group.label }}</span>
                                    <span class="text-meta font-normal text-fg-muted" :aria-label="$t('timeline.jump.countLabel', { watched: group.watched, total: group.total })">
                                        {{ $t('timeline.jump.count', { watched: group.watched, total: group.total }) }}
                                    </span>
                                </button>
                            </li>
                        </ul>
                    </nav>
                    <button
                        ref="desktopSettingsButton"
                        type="button"
                        :aria-expanded="settingsOpen"
                        :aria-controls="`${uid}-popover`"
                        class="inline-flex min-h-11 w-fit items-center gap-2 rounded-control border border-accent bg-surface px-3 text-sm font-semibold text-accent hover:bg-surface-hover"
                        data-testid="view3d-settings-open-desktop"
                        @click="settingsOpen = !settingsOpen"
                    >
                        <SlidersHorizontal class="size-4" aria-hidden="true" />
                        {{ $t('three.settings.open') }}
                    </button>
                </aside>

                <div
                    v-if="settingsOpen && isDesktop"
                    :id="`${uid}-popover`"
                    ref="popoverEl"
                    role="dialog"
                    :aria-labelledby="`${uid}-popover-title`"
                    class="pointer-events-auto absolute start-95 top-25 z-10 flex max-h-[calc(100dvh-15.5rem)] w-85 flex-col gap-3.5 overflow-y-auto rounded-card border border-border-strong bg-bg-raised p-5 shadow-raised"
                    @keydown.esc.stop="closeSettings"
                >
                    <div class="flex items-center justify-between gap-2">
                        <h2 :id="`${uid}-popover-title`" class="type-display text-2xl text-fg">{{ $t('three.settings.title') }}</h2>
                        <UiIconButton :icon="X" :label="$t('three.settings.close')" size="md" @click="closeSettings" />
                    </div>
                    <ThreeView3dSettings />
                </div>

                <!-- 2 · Full-width dock: camera controls with (5) the hint, then the selected title. -->
                <div
                    ref="desktopDock"
                    class="pointer-events-auto absolute inset-x-0 bottom-0 flex min-h-29 items-center justify-between gap-8 border-t border-border bg-bg-raised px-10 py-4"
                    data-testid="scene-dock"
                    data-zoomable
                >
                    <div class="flex shrink-0 flex-col gap-2.5">
                        <div class="flex gap-2" role="group" :aria-label="$t('three.camera.label')">
                            <ThreePillButton :icon="LocateFixed" :label="$t('three.camera.here')" :disabled="hereIndex < 0" surface @click="goHere" />
                            <ThreePillButton :icon="RotateCcw" :label="$t('three.camera.resetLabel')" icon-only surface @click="sendCommand('reset')" />
                            <ThreePillButton :icon="ZoomIn" :label="$t('three.camera.zoomIn')" icon-only surface @click="sendCommand('zoomIn')" />
                            <ThreePillButton :icon="ZoomOut" :label="$t('three.camera.zoomOut')" icon-only surface @click="sendCommand('zoomOut')" />
                            <ThreePillButton :icon="Maximize2" :label="$t('three.camera.focus')" icon-only surface data-testid="focus-mode-desktop" @click="toggleFocusMode" />
                        </div>
                        <p class="line-clamp-2 max-w-96 text-meta text-fg-muted" data-testid="scene-hint-desktop">{{ $t('timeline.view.hint') }}</p>
                    </div>

                    <section
                        v-if="focused"
                        class="flex min-w-0 flex-1 items-center justify-end gap-6"
                        :aria-label="focused.title.title"
                        data-testid="selected-title-desktop"
                    >
                        <div class="flex min-w-0 max-w-82 flex-1 items-center gap-4">
                            <span class="w-14 shrink-0"><UiPoster :src="focused.title.poster_url" alt="" size="fill" /></span>
                            <div class="flex min-w-0 flex-1 flex-col gap-1">
                                <span class="truncate text-meta font-semibold text-accent">{{ focusLabel(true) }}</span>
                                <h2 class="type-display truncate text-[2rem] leading-none text-fg">{{ focused.title.title }}</h2>
                                <span class="truncate text-sm text-fg-muted">{{ focused.meta }}</span>
                            </div>
                        </div>
                        <div class="flex shrink-0 gap-2.5">
                            <UiButton
                                v-if="focused.status !== 'watched'"
                                variant="primary"
                                block
                                :icon="Check"
                                @click="$emit('toggle', focused.title)"
                            >
                                {{ $t('timeline.view.markWatched') }}
                            </UiButton>
                            <UiButton v-else variant="secondary" block :icon="CircleCheck" @click="$emit('toggle', focused.title)">
                                {{ $t('timeline.view.watched') }}
                            </UiButton>
                            <UiButton variant="secondary" :to="`/title/${focused.title.slug}`">{{ $t('timeline.view.open') }}</UiButton>
                        </div>
                        <div v-if="settings.prevNext" class="flex w-36 shrink-0 flex-col">
                            <button
                                type="button"
                                :disabled="!previous"
                                class="inline-flex min-h-11 min-w-0 items-center gap-1 text-meta font-medium text-fg-2 hover:text-fg disabled:invisible"
                                :aria-label="previous ? $t('timeline.view.previous', { title: previous.title.title }) : undefined"
                                data-testid="focus-prev-desktop"
                                @click="step(-1)"
                            >
                                <ChevronLeft class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                                <span class="truncate">{{ previous?.title.title }}</span>
                            </button>
                            <button
                                type="button"
                                :disabled="!next"
                                class="inline-flex min-h-11 min-w-0 items-center gap-1 text-meta font-medium text-fg-2 hover:text-fg disabled:invisible"
                                :aria-label="next ? $t('timeline.view.next', { title: next.title.title }) : undefined"
                                data-testid="focus-next-desktop"
                                @click="step(1)"
                            >
                                <span class="truncate">{{ next?.title.title }}</span>
                                <ChevronRight class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                            </button>
                        </div>
                    </section>
                    <p v-else class="text-ui text-fg-2">{{ $t('timeline.view.empty') }}</p>
                </div>
            </div>

            <UiSheet
                v-if="!isDesktop"
                :open="settingsOpen"
                :title="$t('three.settings.title')"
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
import { Check, ChevronLeft, ChevronRight, CircleCheck, LocateFixed, Maximize2, Minimize2, RotateCcw, SlidersHorizontal, X, ZoomIn, ZoomOut } from 'lucide-vue-next'
import type { McuTitle, PhaseLabel } from '#shared/schemas'
import type { TimelineItem } from '~/composables/useTimeline'
import type { CameraCommand, PhaseMarker, UniverseItem, UniverseSceneState, WatcherScreen, WatcherVariant } from '~/types/universe'
import { phaseStarts, stepIndex } from '~/utils/timelineLayout'
import { startIndex } from '~/utils/favoriteHeroes'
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
const { settings } = useView3d()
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
/** Opens at the favourite hero's first title (when chosen), else at "Hier ben je". */
const openingIndex = () => startIndex(props.items.map(entry => entry.title.slug), settings.value.favoriteHero, props.hereSlug)
const focusedIndex = ref(openingIndex())
const hoveredSlug = ref<string | null>(null)
const command = ref<CameraCommand | null>(null)
const settingsOpen = ref(false)

// Filters can change the list while the view is open: stay on the same title.
watch(() => props.items.map(entry => entry.title.slug), (slugs, previous) => {
    const slug = previous?.[focusedIndex.value]
    const index = slug ? slugs.indexOf(slug) : -1
    focusedIndex.value = index >= 0 ? index : openingIndex()
})

const sceneState = ref<UniverseSceneState | null>(null)

// Fase-labels: the translated phase name at the first poster of each phase.
const phaseMarkers = computed<PhaseMarker[]>(() => {
    if (!settings.value.phaseLabels) return []
    const phases = props.items.map(entry => (entry.title.phase ?? null) as PhaseLabel | null)
    return phaseStarts(phases).map(index => ({ index, text: t(phaseLabelKey(phases[index] ?? null)) }))
})

// Focus mode: the scene alone, without navigation and panels (Esc or the button leaves it).
const { focusMode, toggleFocusMode, exitFocusMode } = useFocusMode()
onUnmounted(exitFocusMode)

// v2 callout 6: the HTML band and panels leave a free zone; the camera puts
// its focus point there (utils/sceneFraming.ts).
const sceneHost = ref<HTMLElement | null>(null)
const mobileBand = ref<ComponentPublicInstance | null>(null)
const mobilePanel = ref<HTMLElement | null>(null)
const desktopBand = ref<ComponentPublicInstance | null>(null)
const desktopAside = ref<HTMLElement | null>(null)
const desktopDock = ref<HTMLElement | null>(null)
const { insets, freeZoneClearance, insetsAttr } = useSceneInsets({
    container: sceneHost,
    top: [mobileBand, desktopBand],
    bottom: [mobilePanel, desktopDock],
    left: [desktopAside],
    deps: [focusMode, () => focusedIndex.value, () => props.items.length],
})

// Test hook (dev and E2E builds only): the focused poster's height on screen.
const focusY = ref<number | null>(null)

const focused = computed(() => props.items[focusedIndex.value] ?? null)
const previous = computed(() => props.items[focusedIndex.value - 1] ?? null)
const next = computed(() => props.items[focusedIndex.value + 1] ?? null)

const keyOf = (entry: TimelineItem) => phaseKey((entry.title.phase ?? null) as PhaseLabel | null)
const focusedPhaseKey = computed(() => (focused.value ? keyOf(focused.value) : null))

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

function goHere() {
    if (hereIndex.value >= 0) focus(hereIndex.value)
}

function jumpToPhase(key: string) {
    const group = phases.value.find(other => other.key === key)
    if (group && group.firstIndex >= 0) focus(group.firstIndex)
}

function sendCommand(kind: CameraCommand['kind']) {
    command.value = { kind, at: Date.now() }
}

const desktopSettingsButton = ref<HTMLButtonElement | null>(null)
const popoverEl = ref<HTMLElement | null>(null)

function closeSettings() {
    settingsOpen.value = false
    if (isDesktop.value) nextTick(() => desktopSettingsButton.value?.focus())
}

// A press outside the desktop popover closes it (POLISH rule 5). The trigger
// is excluded: it toggles the popover itself. Focus is not moved back here, so
// a press on another control simply goes to that control.
function onSettingsPointerDown(event: PointerEvent) {
    if (!settingsOpen.value || !isDesktop.value) return
    const target = event.target instanceof Node ? event.target : null
    if (!target || popoverEl.value?.contains(target) || desktopSettingsButton.value?.contains(target)) return
    settingsOpen.value = false
}
onMounted(() => document.addEventListener('pointerdown', onSettingsPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onSettingsPointerDown))

// The desktop popover takes focus when it opens.
watch([settingsOpen, popoverEl], ([open, el]) => {
    if (open && el) nextTick(() => el.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus())
})

// Arrow keys step through the timeline (keyboard access to prev/next).
function isTypingTarget(target: EventTarget | null): boolean {
    return target instanceof HTMLElement
        && Boolean(target.closest('input, textarea, select, [contenteditable="true"], [role="radiogroup"], [role="dialog"], dialog'))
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
</script>
