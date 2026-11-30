<template>
    <!-- Location screen (B2Kjx / rr8w5 / T8jWMT, name lock k49s3l / RTLCm,
         Earth yKIOC / y7Mlt / AMhEe, rules uTVdg): one world in the free zone
         (a place on Earth: the globe on its pin), Back to the origin title,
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
            <!-- Travel (tuvfg / F9pCA): useLocationTravel drives the scene, the
                 signature layer, the UI and the reduced-motion fade through CSS
                 variables (motion.css); the data attributes expose the state. -->
            <div
                ref="screen"
                class="lg-travel-screen fixed inset-0 z-0 bg-bg"
                :style="travelling ? { backgroundColor: sceneBackground } : undefined"
                data-testid="location-screen"
                :data-scene="isEarth ? 'earth' : 'world'"
                :data-scene-world="isEarth ? undefined : sceneWorld ?? undefined"
                :data-pin="isEarth ? (selectedPin ? 'selected' : 'none') : undefined"
                :data-unlabelled-pins="isEarth ? lockedPinIds.length : undefined"
                :data-travel-phase="travel.phase.value"
                :data-travel-mode="travel.mode.value ?? undefined"
                :data-travel-preset="travel.mode.value ? travel.effect.value : undefined"
                :data-travel-duration="travel.duration.value ?? undefined"
                :data-focus-mode="focusMode ? 'on' : undefined"
                :data-spin="spinning ? 'on' : undefined"
                :data-camera-zoom="cameraZoom === null ? undefined : cameraZoom.toFixed(2)"
                :data-stones="isEarth ? globeStonesAttr : worldStonesAttr"
                :data-hunt="isEarth ? globeHuntAttr : worldHuntAttr"
            >
                <!-- The scene starts below the top navigation (tablet and up). -->
                <div ref="sceneHost" class="absolute inset-0 tablet:top-(--lg-nav-height)" aria-hidden="true" data-scene-layer :data-scene-insets="insetsAttr">
                    <!-- The flight scales this layer from the free-zone centre, where the world lands. -->
                    <div
                        class="lg-travel-scene absolute inset-0"
                        :style="{ transformOrigin: sceneOrigin, '--lg-travel-origin': sceneOrigin }"
                        :data-travelling="travelling ? 'true' : undefined"
                        data-testid="travel-scene"
                    >
                        <!-- Earth (uTVdg callout 6): the globe turned to the pin; a locked pin has no label (rule 9). -->
                        <EarthCanvas
                            v-if="isEarth"
                            :places="globePlaces"
                            :labels="globeLabels"
                            :hovered-code="hoveredCode"
                            :selected-code="selectedPin"
                            :command="command"
                            :recentre="recentreAt"
                            :auto-rotate="spinning"
                            :insets="insets"
                            :stones="globeStones"
                            :unlabelled-codes="lockedPinIds"
                            entry
                            :entry-flight="entryFlight"
                            @hover="hoveredCode = $event"
                            @select="onPinSelect"
                            @zoom="cameraZoom = $event"
                            @stone-found="onStoneFound"
                            @stone-screen="onGlobeStoneScreen"
                            @stone-hover="onGlobeStoneHover"
                        />
                        <LocationWorldCanvas
                            v-else
                            :location="showMist ? null : sceneWorldData"
                            :mist="showMist"
                            :insets="insets"
                            :command="command"
                            :recentre="recentreAt"
                            :auto-rotate="spinning"
                            :stones="worldStones"
                            @state="sceneWorld = $event.world"
                            @zoom="cameraZoom = $event"
                            @stone-found="onStoneFound"
                            @stone-screen="onWorldStoneScreen"
                            @stone-hover="onWorldStoneHover"
                        />
                    </div>
                </div>

                <!-- The signature of this place (F9pCA), between the scene and the UI; never for a locked place (uTVdg 9). -->
                <div v-if="signature" class="pointer-events-none absolute inset-0 tablet:top-(--lg-nav-height)" aria-hidden="true">
                    <PlanetTravelSignature :layer="signature" :progress="travel.signatureProgress" :insets="insets" />
                </div>

                <!-- Hidden extra: whatever the hunt hides on this world or globe today; a labelled button over it while it is in view (not during the flight). -->
                <EasterEggsSpotButton
                    v-for="stone in stoneButtons"
                    :key="stone.code"
                    :screen="stone.screen"
                    :label="$t('extras.spotLabel')"
                    :testid="`collectible-${stone.code}`"
                    @found="onStoneFound(stone.code)"
                    @reveal="onStonePeek(stone.code, $event)"
                />

                <!-- Focus mode: only the scene and this way back. -->
                <ThreeFocusExit v-if="focusMode" ref="focusExit" @exit="exitFocusMode" />

                <!-- Phones and tablets (as the 3D timeline): Back and Locaties on the top band; the places open as a sheet. -->
                <div v-show="!focusMode" class="lg-travel-ui pointer-events-none absolute inset-0 flex flex-col desktop:hidden">
                    <TimelineUniverseBand ref="mobileBand" class="pb-1 tablet:pt-16">
                        <header class="pointer-events-auto flex items-center gap-2 py-1.5 ps-2 pe-4 tablet:py-4 tablet:ps-6 tablet:pe-8">
                            <button
                                type="button"
                                class="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-bg-raised/70 ps-3 pe-4 text-ui font-semibold text-fg transition-colors duration-150 hover:bg-bg-raised"
                                :aria-label="backLabel"
                                data-testid="location-back"
                                @click="goBack"
                            >
                                <ArrowLeft class="size-5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                                <span class="truncate tablet:hidden">{{ backShortLabel }}</span>
                                <span class="hidden truncate tablet:inline">{{ backLabel }}</span>
                            </button>
                            <span class="flex-1" />
                            <ThreePillButton
                                v-if="hasPlacesPanel"
                                :icon="MapPinned"
                                :label="$t('location.places')"
                                :active="placesSheetOpen"
                                :aria-haspopup="'dialog'"
                                data-testid="location-places-open"
                                @click="placesSheetOpen = true"
                            />
                        </header>
                        <!-- Earth: the hint on the whole globe. -->
                        <p v-if="isEarth && !selectedPin" class="px-5 text-meta text-fg-muted tablet:px-8">{{ $t('explore.earth.hintTouch', { n: globePlaces.length }) }}</p>
                    </TimelineUniverseBand>
                </div>

                <!-- Desktop, variant A of the 3D timeline (Rwxnh, zUSUN, n6XCJ3): the scene
                     runs edge to edge; the controls float over it. Top start: the
                     Locaties panel and Back. Top end: Weergave and Focus. Bottom end:
                     the camera. Bottom centre: the place with previous/next. -->
                <div v-show="!focusMode" class="lg-travel-ui pointer-events-none absolute inset-0 hidden desktop:block">
                    <div ref="desktopTopBar" :class="[SCENE_TOOLBAR, 'start-4 max-w-[calc(50%-2rem)]', SCENE_TOP]" data-testid="location-toolbar-start" data-zoomable>
                        <template v-if="hasPlacesPanel">
                            <button
                                type="button"
                                :class="SCENE_TOOLBAR_BUTTON"
                                :aria-expanded="placesOpen"
                                :aria-controls="`${uid}-places`"
                                :aria-label="placesOpen ? $t('location.panelHide') : $t('location.panelShow')"
                                :data-tooltip="placesOpen ? $t('location.panelHide') : undefined"
                                data-testid="location-places-toggle"
                                @click="placesOpen = !placesOpen"
                            >
                                <component :is="placesOpen ? PanelLeftClose : PanelLeftOpen" class="size-4.5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                                <span v-if="!placesOpen" aria-hidden="true">{{ $t('location.places') }}</span>
                            </button>
                            <span class="h-6 w-px shrink-0 bg-border" aria-hidden="true" />
                        </template>
                        <button type="button" :class="[SCENE_TOOLBAR_BUTTON, 'min-w-0']" data-testid="location-back" @click="goBack">
                            <ArrowLeft class="size-4.5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                            <span class="truncate">{{ backLabel }}</span>
                        </button>
                    </div>

                    <Transition name="lg-popover">
                        <aside
                            v-if="hasPlacesPanel && placesOpen"
                            :id="`${uid}-places`"
                            ref="desktopAside"
                            :class="['pointer-events-auto absolute start-4 flex max-h-[calc(100dvh-var(--lg-nav-height)-16.5rem)] w-76 origin-top-left flex-col overflow-hidden rounded-sheet border border-border bg-bg-raised shadow-raised rtl:origin-top-right', SCENE_PANEL_TOP]"
                            data-testid="location-aside"
                            data-zoomable
                        >
                            <LocationOverview
                                :heading="placesHeading"
                                :items="placeItems"
                                :is-earth="isEarth"
                                :pin-selected="Boolean(selectedPin)"
                                :hint="$t('explore.earth.hint', { n: globePlaces.length })"
                                @whole-earth="showWholeEarth"
                            />
                        </aside>
                    </Transition>

                    <ThreeViewToolbar
                        ref="viewToolbar"
                        :class="['end-4', SCENE_TOP]"
                        :settings-open="settingsOpen"
                        :popover-id="`${uid}-popover`"
                        data-testid="location-toolbar-end"
                        @settings="settingsOpen = !settingsOpen"
                        @focus="toggleFocus"
                    />

                    <ThreeSettingsPopover
                        :id="`${uid}-popover`"
                        :open="settingsOpen && isDesktop"
                        :trigger="desktopSettingsButton"
                        :scene="settingsScene"
                        @update:open="settingsOpen = $event"
                    />

                    <ThreeCameraRail
                        class="end-4 bottom-4"
                        data-testid="location-camera"
                        :recentre-label="$t('location.recentre')"
                        :reset-label="resetLabel"
                        :reset-icon="resetIcon"
                        :playing="spinning"
                        :play-disabled="view3d.reduced.value"
                        :play-label="spinning ? $t('location.spinStop') : $t('location.spin')"
                        play-testid="location-spin"
                        @recentre="recentre"
                        @zoom-in="sendCommand('zoomIn')"
                        @zoom-out="sendCommand('zoomOut')"
                        @reset="resetCamera"
                        @toggle-play="spinning = !spinning"
                    />

                    <LocationIsland
                        ref="desktopDock"
                        variant="dock"
                        class="absolute inset-x-0 bottom-4 mx-auto w-[min(48rem,calc(100%-10rem))]"
                        v-bind="islandProps"
                        @step="goToPlace"
                    />
                </div>

                <!-- Earth: keyboard and screen-reader access to every pin (the canvas is pointer-only); locked names stay masked. -->
                <nav
                    v-if="isEarth"
                    class="sr-only focus-within:not-sr-only focus-within:absolute focus-within:start-4 focus-within:top-20 focus-within:z-20 focus-within:max-h-[60dvh] focus-within:overflow-y-auto focus-within:rounded-card focus-within:bg-bg-raised focus-within:p-2 desktop:focus-within:start-90 desktop:focus-within:top-25"
                    :aria-label="$t('location.earthPlaces')"
                    data-testid="location-earth-places"
                >
                    <ul>
                        <li v-for="item in earthPlaceItems" :key="item.id">
                            <button
                                type="button"
                                class="flex min-h-11 w-full items-center px-3 text-start text-sm text-fg hover:bg-surface"
                                :aria-current="item.current ? 'location' : undefined"
                                @click="goToPin(item.id, true)"
                            >
                                {{ item.label }}
                            </button>
                        </li>
                    </ul>
                </nav>

                <!-- Phones and tablets: the island (camera row, previous/next) right above the place panel, a
                     full-width bottom sheet; never over it. Desktop: this box dissolves and the panel floats
                     at the top end, above the camera rail, and folds to its head. -->
                <div
                    v-show="!focusMode"
                    ref="bottomStack"
                    class="pointer-events-none absolute inset-x-0 bottom-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px))] flex flex-col gap-2 tablet:bottom-0 desktop:contents"
                    data-testid="location-bottom"
                >
                    <LocationIsland variant="sheet" class="lg-travel-ui mx-3 desktop:hidden" v-bind="islandProps" @step="goToPlace">
                        <div class="flex items-center gap-2" role="group" :aria-label="$t('three.camera.label')">
                            <ThreePillButton :icon="LocateFixed" :label="$t('location.recentre')" icon-only surface data-testid="camera-recentre" @click="recentre" />
                            <ThreePillButton
                                :icon="resetIcon"
                                :label="resetLabel"
                                :icon-only="!selectedPin"
                                surface
                                :data-testid="selectedPin ? 'location-whole-earth' : 'camera-reset'"
                                @click="resetCamera"
                            />
                            <ThreePillButton
                                :icon="spinning ? Square : Play"
                                :label="spinning ? $t('location.spinStop') : $t('location.spin')"
                                icon-only
                                surface
                                :active="spinning"
                                :disabled="!spinning && view3d.reduced.value"
                                :aria-pressed="spinning"
                                data-testid="location-spin-mobile"
                                @click="spinning = !spinning"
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
                    </LocationIsland>

                    <div class="desktop:pointer-events-none desktop:absolute desktop:end-4 desktop:top-[calc(var(--lg-nav-height)+5rem)] desktop:flex desktop:max-h-[calc(100dvh-var(--lg-nav-height)-23rem)] desktop:w-95 desktop:flex-col">
                        <PlanetLocationPanel
                            ref="panel"
                            v-model:revealed="revealed"
                            v-model:collapsed="infoCollapsed"
                            :location="location"
                            :variant="isEarth ? 'rows' : 'posters'"
                            :from-slug="originSlug"
                            :name-locked="locked"
                            :hidden-label="hiddenLabel"
                            collapsible
                            heading-tag="h1"
                            class="lg-travel-panel pointer-events-auto min-h-0 desktop:shadow-raised"
                        />
                    </div>
                </div>

                <!-- A tap or click anywhere skips the travel to its end state, from the first frame (note up1h3). -->
                <button
                    v-if="skippable"
                    type="button"
                    class="absolute inset-0 z-30 cursor-default"
                    :aria-label="$t('location.skipTravel')"
                    data-testid="travel-skip"
                    @click="travel.skip()"
                />

                <!-- Touch: the settings and the places as sheets (the desktop popover and panel above). -->
                <UiSheet v-if="!isDesktop" :open="settingsOpen" :title="$t('three.settings.title')" full-height data-testid="view3d-settings-sheet" @update:open="settingsOpen = $event">
                    <!-- Mounted only while the sheet is rendered, like its siblings: nothing of it sits in the DOM in between. -->
                    <template #default="{ rendered }">
                        <ThreeView3dSettings v-if="rendered" :scene="settingsScene" />
                    </template>
                </UiSheet>
                <UiSheet v-if="!isDesktop && hasPlacesPanel" :open="placesSheetOpen" :title="placesHeading" data-testid="location-places-sheet" @update:open="placesSheetOpen = $event">
                    <template #default="{ rendered }">
                        <LocationOverview
                            v-if="rendered"
                            :heading="placesHeading"
                            :items="placeItems"
                            :is-earth="isEarth"
                            :pin-selected="Boolean(selectedPin)"
                            :hint="$t('explore.earth.hintTouch', { n: globePlaces.length })"
                            :show-header="false"
                            whole-earth-testid="location-whole-earth-sheet"
                            @whole-earth="showWholeEarth"
                        />
                    </template>
                </UiSheet>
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
                        :variant="isEarth ? 'rows' : 'posters'"
                        :from-slug="originSlug"
                        :name-locked="locked"
                        :hidden-label="hiddenLabel"
                        heading-tag="h1"
                        as-page
                    >
                        <template v-if="isEarth && selectedPin" #head-end>
                            <button
                                type="button"
                                class="-me-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 px-1 text-meta font-semibold text-accent hover:text-accent-hover"
                                data-testid="location-whole-earth"
                                @click="showWholeEarth"
                            >
                                <Globe class="size-4 shrink-0" aria-hidden="true" />
                                {{ $t('location.wholeEarth') }}
                            </button>
                        </template>
                    </PlanetLocationPanel>
                </div>
            </template>
        </ThreeStage>
    </div>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { ArrowLeft, Globe, LocateFixed, MapPinned, MapPinOff, Maximize2, PanelLeftClose, PanelLeftOpen, Play, RotateCcw, SlidersHorizontal, Square } from 'lucide-vue-next'
import ThreeLoading from '~/components/three/Loading.vue'
import { markVisited, takeTravelIntent, useLocationTravel } from '~/composables/useLocationTravel'
import { locations as allLocations } from '~/data/catalog'
import type { CameraCommand } from '~/types/universe'
import { flightSeconds } from '~/utils/locationTravel'
import { locationPageKey } from '~/utils/locationScreen'
import { SCENE_PANEL_TOP, SCENE_TOOLBAR, SCENE_TOOLBAR_BUTTON, SCENE_TOP } from '~/utils/sceneChrome'
import { signatureLayer } from '~/utils/travelPresets'
import { TRANSITION_PROFILES } from '~/utils/view3d'
import { travelKind, viewTransitionControl } from '~/utils/viewTransition'

// One page instance for every place on the globe, so a pin switch flies the camera instead of remounting.
definePageMeta({ layoutWidth: 'full', key: route => locationPageKey(String(route.params.code ?? ''), allLocations) })

const LocationWorldCanvas = defineAsyncComponent({
    loader: () => import('~/components/planet/LocationWorldCanvas.vue'),
    loadingComponent: ThreeLoading,
    delay: 150,
})
const EarthCanvas = defineAsyncComponent({
    loader: () => import('~/components/planet/EarthCanvas.vue'),
    loadingComponent: ThreeLoading,
    delay: 150,
})

const router = useRouter()
const {
    location, sceneLocation, locked, hiddenLabel, originSlug, canonicalKey,
    backPath, backLabel, backShortLabel, backTitle, switcherHeading, switcherItems, documentTitle,
    placeItems, placeIndex, previousPlace, nextPlace, placeLabel, placeMeta,
    isEarth, selectedPin, globePlaces, globeLabels, lockedPinIds, earthPlaceItems, pinRoute, wholeEarthRoute,
} = useLocationScreen()
const { t } = useI18n()
const uid = useId()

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
const desktopTopBar = ref<HTMLElement | null>(null)
const desktopAside = ref<HTMLElement | null>(null)
const desktopDock = ref<ComponentPublicInstance | null>(null)
/** Phones and tablets: the island and the panel; it dissolves on desktop (display: contents measures 0 and is skipped). */
const bottomStack = ref<HTMLElement | null>(null)
const panel = ref<(ComponentPublicInstance & { focusHeading: () => void }) | null>(null)
const panelEnd = computed(() => (isDesktop.value ? panel.value : null))

/**
 * The chrome of the 3D timeline (variant A), mapped onto this screen: the
 * start panel with the title's places, the folding place panel and focus
 * mode. Both panel states live for the session, so they survive a switch
 * to another place (a new page instance).
 */
const placesOpen = useState('location-places-open', () => true)
const infoCollapsed = useState('location-info-collapsed', () => false)
const placesSheetOpen = ref(false)
const settingsOpen = ref(false)
/** The start panel: the title's places (two or more), and on Earth also the hint and "Hele aarde". */
const hasPlacesPanel = computed(() => placeItems.value.length > 1 || isEarth.value)
const placesHeading = computed(() => switcherHeading.value || t(isEarth.value ? 'location.earthPlaces' : 'location.places'))
const settingsScene = computed(() => (isEarth.value ? 'earth' : 'location'))
watch(() => location.value?.id, () => {
    placesSheetOpen.value = false
})

const focusExit = ref<{ focus: () => void } | null>(null)
const viewToolbar = ref<{ settingsButton: HTMLButtonElement | null, focusButton: HTMLButtonElement | null } | null>(null)
const desktopSettingsButton = computed(() => viewToolbar.value?.settingsButton ?? null)
const { focusMode, toggleFocus, exitFocusMode } = useSceneFocusMode({
    exit: focusExit,
    toggle: () => viewToolbar.value?.focusButton ?? null,
    isDesktop,
    beforeToggle: () => {
        settingsOpen.value = false
        placesSheetOpen.value = false
    },
})
function closeSettings() {
    settingsOpen.value = false
    if (isDesktop.value) nextTick(() => desktopSettingsButton.value?.focus())
}

/**
 * Travel (tuvfg, F9pCA): the run the navigation planned plays here, in the
 * live page. While it runs the panels move with a transform, so the insets
 * are measured at rest just before it starts and again when it ends.
 */
const screen = ref<HTMLElement | null>(null)
const travel = useLocationTravel(screen)
const travelling = computed(() => travel.phase.value !== 'done')
/**
 * Tap, click or Esc skips the travel in. Not a switch between places: the UI
 * stays in place and usable then (Esc goes back as usual), nor the way back.
 */
const skippable = computed(() => travelling.value && travel.phase.value !== 'back' && travel.mode.value !== 'switch')
const { insets, insetsAttr, measure } = useSceneInsets({
    container: sceneHost,
    top: [mobileBand, desktopTopBar],
    bottom: [bottomStack, desktopDock],
    left: [desktopAside],
    right: [panelEnd],
    deps: [() => location.value?.id, revealed, travelling, focusMode, placesOpen, infoCollapsed],
    paused: () => travelling.value,
})
/** The flight grows the world out of the centre of the free zone. */
const sceneOrigin = computed(() => {
    const { top, right, bottom, left } = insets.value
    return `calc(${Math.round(left)}px + (100% - ${Math.round(left + right)}px) / 2) calc(${Math.round(top)}px + (100% - ${Math.round(top + bottom)}px) / 2)`
})
const view3d = useView3d()
/** During the flight the screen takes the scene's own background, so the scaled canvas has no visible edge. */
const sceneBackground = computed(() => view3d.colors.value.background)
const signature = computed(() => (travel.signatureOn.value ? signatureLayer(travel.effect.value, view3d.settings.value.graphics) : null))
/** Earth: seconds of the globe's own approach flight onto the pin (0 = the existing cut). */
const entryFlight = ref(0)
watch(travelling, (running) => {
    if (!running) entryFlight.value = 0
})

/** Starts the travel the navigation handed over for this place (once), and marks the place visited. */
function arrive(id: string, sameInstance: boolean) {
    const next = takeTravelIntent(id)
    markVisited(id)
    if (!next || !screen.value) return
    measure()
    // A pin switch keeps the same globe, which flies there itself: no scene scale.
    travel.start(next, { sceneMotion: !sameInstance })
    entryFlight.value = isEarth.value && !sameInstance ? flightSeconds(next.mode) : 0
    // The departure starts now: the View Transition stops waiting for the page.
    viewTransitionControl.ready()
}
onMounted(() => {
    if (location.value) arrive(location.value.id, false)
})
watch(() => location.value?.id, (id, previous) => {
    if (id && previous && id !== previous) arrive(id, true)
})

/**
 * Back to the title (button, system Back or Esc at rest), also mid-flight:
 * the reverse plays from what is on screen (at most 400 ms, no signature),
 * then the title page returns in the View Transition (travel-back).
 */
onBeforeRouteLeave(async (to, from) => {
    if (!screen.value || travelKind(from.path, to.path) !== 'travel-back') {
        travel.finish()
        return
    }
    const scale = (TRANSITION_PROFILES[view3d.settings.value.transition] ?? TRANSITION_PROFILES.smooth).scale
    await travel.back({ reduced: view3d.reduced.value, scale })
})

/**
 * The collectibles hunt (utils/collectibleHunt.ts): a world is the location
 * screens' area (scene_location), and only the item planned for this very
 * world shows; the globe is scene_earth, on every place on Earth. One page
 * shows one of the two scenes, so only that one has its slot on screen, and
 * none on the page without WebGL (it has no scene).
 */
const { supported: webgl } = useWebglSupport()
/**
 * Distance from a viewport point to the edge of the measured free zone. Not
 * useSceneInsets' freeZoneClearance: that one keeps at least a third of the
 * screen as zone, and on a phone the place panel takes more, so a stone's
 * button would land on the island's camera row and take its taps.
 */
function stoneClearance(clientX: number, clientY: number): number {
    const host = sceneHost.value
    if (!host) return 0
    const box = host.getBoundingClientRect()
    const { top, right, bottom, left } = insets.value
    return Math.min(clientX - box.left - left, box.right - right - clientX, clientY - box.top - top, box.bottom - bottom - clientY)
}
const {
    sceneStones: worldStones, stoneButtons: worldStoneButtons, stonesAttr: worldStonesAttr, huntAttr: worldHuntAttr,
    onFound: onStoneFound, onScreen: onWorldStoneScreen, onHover: onWorldStoneHover, onPeek: onWorldStonePeek,
} = useSceneCollectibles('scene_location', stoneClearance, {
    locationId: () => location.value?.id ?? null,
    active: () => webgl.value === true && location.value !== null && !isEarth.value,
})
const {
    sceneStones: globeStones, stoneButtons: globeStoneButtons, stonesAttr: globeStonesAttr, huntAttr: globeHuntAttr,
    onScreen: onGlobeStoneScreen, onHover: onGlobeStoneHover, onPeek: onGlobeStonePeek,
} = useSceneCollectibles('scene_earth', stoneClearance, { active: () => webgl.value === true && isEarth.value })
/** The buttons over the items in view; none while the flight scales the scene (their place would be off). */
const stoneButtons = computed(() => (travelling.value ? [] : isEarth.value ? globeStoneButtons.value : worldStoneButtons.value))
function onStonePeek(code: string, on: boolean) {
    if (isEarth.value) onGlobeStonePeek(code, on)
    else onWorldStonePeek(code, on)
}
const hoveredCode = ref<string | null>(null)

/**
 * The camera rail (and the camera row on touch): zoom and reset go to the
 * globe or the world as a command, recentre as a timestamp. "Hele aarde"
 * and any other way back to the whole globe use the existing reset flight.
 */
const command = ref<CameraCommand | null>(null)
const recentreAt = ref(0)
/** Auto-rotate (play); never under reduced motion (the scenes keep still then). */
const spinning = ref(false)
/** Where the last command aims (globe distance or world zoom factor): a test hook. */
const cameraZoom = ref<number | null>(null)
function sendCommand(kind: CameraCommand['kind']) {
    command.value = { kind, at: Date.now() }
}
function recentre() {
    recentreAt.value = Date.now()
}
/** Reset; on a pin it is "Hele aarde" (the pin lets go, the globe flies back). */
function resetCamera() {
    if (selectedPin.value) showWholeEarth()
    else sendCommand('reset')
}
const resetLabel = computed(() => (selectedPin.value ? t('location.wholeEarth') : t('three.camera.resetLabel')))
const resetIcon = computed(() => (selectedPin.value ? Globe : RotateCcw))
watch(selectedPin, (pin, previous) => {
    if (!pin && previous) sendCommand('reset')
})

/** The island: the place on screen and the previous/next place of the title Back leads to. */
const islandProps = computed(() => {
    const total = placeItems.value.length
    const steps = total > 1 && placeIndex.value >= 0
    const swatch = showMist.value ? null : sceneLocation.value?.color ?? null
    return {
        label: placeLabel.value,
        meta: placeMeta.value,
        typeLabel: location.value ? t(`location.type_${location.value.type}`) : '',
        position: steps && backTitle.value ? t('location.position', { title: backTitle.value, n: placeIndex.value + 1, total }) : null,
        locked: locked.value,
        swatch,
        previous: steps ? previousPlace.value : null,
        next: steps ? nextPlace.value : null,
        showSteps: steps,
    }
})
/** Previous/next: a replace that keeps ?from=, like the place list. */
function goToPlace(item: { to: Parameters<typeof router.replace>[0] }) {
    void router.replace(item.to)
}

/**
 * Another pin (uTVdg callout 6): the panel and the URL follow, as a replace
 * that keeps ?from=, so Back still leads to the title. From the keyboard
 * list, focus moves to the new panel heading.
 */
function goToPin(id: string, fromKeyboard = false) {
    const to = pinRoute(id)
    if (!to) return
    const done = id === location.value?.id ? Promise.resolve() : router.replace(to)
    if (fromKeyboard) void done.then(() => nextTick(() => panel.value?.focusHeading()))
}
function onPinSelect(code: string | null) {
    // A tap beside the globe keeps the pin; "Hele aarde" is the way to let go.
    if (code && code !== location.value?.id) goToPin(code)
}
/** "Hele aarde": no pin, the globe unfocused, and the panel shows Earth. */
function showWholeEarth() {
    void router.replace(wholeEarthRoute.value)
}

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

/** A field, a radio group or an open dialog keeps its own keys. */
function isTypingTarget(target: EventTarget | null): boolean {
    return target instanceof Element
        && Boolean(target.closest('input, textarea, select, [contenteditable="true"], [role="radiogroup"], [role="dialog"], dialog'))
}

/** F toggles focus mode and the arrow keys step through the title's places, as on the 3D timeline. */
function onChromeKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
    // Not while the travel in or back runs; a switch between places keeps the UI usable.
    if (skippable.value || travel.phase.value === 'back' || document.querySelector('dialog[open]')) return
    if (event.key === 'f' || event.key === 'F') {
        event.preventDefault()
        toggleFocus()
        return
    }
    const rtl = document.documentElement.dir === 'rtl'
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
    const backward = rtl ? 'ArrowRight' : 'ArrowLeft'
    const target = event.key === forward ? islandProps.value.next : event.key === backward ? islandProps.value.previous : null
    if (target) {
        event.preventDefault()
        goToPlace(target)
    }
}

function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') {
        onChromeKeydown(event)
        return
    }
    if (event.defaultPrevented) return
    // Esc during the travel skips it; Esc at rest goes back (note up1h3).
    if (skippable.value) {
        event.preventDefault()
        travel.skip()
        return
    }
    if (travel.phase.value === 'back') return
    // The settings popover and focus mode close first, as on the 3D timeline.
    if (settingsOpen.value && isDesktop.value) {
        closeSettings()
        return
    }
    if (focusMode.value) {
        exitFocusMode()
        return
    }
    // An open dialog or sheet closes first; a field (the search box) keeps its own Esc.
    if (document.querySelector('dialog[open], [role="dialog"]')) return
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
    goBack()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>
