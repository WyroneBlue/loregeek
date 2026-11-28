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
                            :command="globeCommand"
                            :insets="insets"
                            :stones="NO_STONES"
                            :unlabelled-codes="lockedPinIds"
                            entry
                            :entry-flight="entryFlight"
                            @hover="hoveredCode = $event"
                            @select="onPinSelect"
                        />
                        <LocationWorldCanvas
                            v-else
                            :location="showMist ? null : sceneWorldData"
                            :mist="showMist"
                            :insets="insets"
                            @state="sceneWorld = $event.world"
                        />
                    </div>
                </div>

                <!-- The signature of this place (F9pCA), between the scene and the UI; never for a locked place (uTVdg 9). -->
                <div v-if="signature" class="pointer-events-none absolute inset-0 tablet:top-(--lg-nav-height)" aria-hidden="true">
                    <PlanetTravelSignature :layer="signature" :progress="travel.signatureProgress" :insets="insets" />
                </div>

                <!-- Mobile and tablet: Back and the switcher chips on the top band. -->
                <div class="lg-travel-ui pointer-events-none absolute inset-0 flex flex-col desktop:hidden">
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
                        <!-- Earth: the hint on the whole globe, and the 3D settings (as on Aarde before). -->
                        <template v-if="isEarth">
                            <p v-if="!selectedPin" class="px-5 text-meta text-fg-muted tablet:px-8">{{ $t('explore.earth.hintTouch', { n: globePlaces.length }) }}</p>
                            <div class="pointer-events-auto flex items-center justify-end gap-1 px-4 pt-2 tablet:px-8" data-testid="scene-tools">
                                <ThreePillButton :icon="SlidersHorizontal" :label="$t('three.settings.open')" icon-only :active="settingsOpen" data-testid="view3d-settings-open" @click="settingsOpen = true" />
                            </div>
                        </template>
                    </TimelineUniverseBand>
                </div>

                <!-- Desktop: the top band under the navigation (a scrim; the free zone starts below it). -->
                <TimelineUniverseBand ref="desktopBand" class="lg-travel-ui pointer-events-none absolute inset-x-0 top-0 hidden h-44 desktop:flex" />

                <!-- Desktop: Back and the places of the origin title. -->
                <aside ref="desktopAside" class="lg-travel-ui absolute start-10 top-25 hidden w-75 flex-col gap-5 rounded-sheet border border-border bg-bg-raised p-6 desktop:flex" data-zoomable data-testid="location-aside">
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
                    <!-- Earth: "Hele aarde" sits here on desktop (the panel head is too narrow), plus the 3D settings. -->
                    <template v-if="isEarth">
                        <p class="text-meta text-fg-muted">
                            {{ $t('explore.earth.hint', { n: globePlaces.length }) }}
                            <template v-if="selectedPin">{{ $t('location.wholeEarthHint') }}</template>
                        </p>
                        <button
                            v-if="selectedPin"
                            type="button"
                            class="-my-2 inline-flex min-h-11 w-fit items-center gap-1.5 text-meta font-semibold text-accent hover:text-accent-hover"
                            data-testid="location-whole-earth-desktop"
                            @click="showWholeEarth"
                        >
                            <Globe class="size-4 shrink-0" aria-hidden="true" />
                            {{ $t('location.wholeEarth') }}
                        </button>
                        <button
                            type="button"
                            class="inline-flex min-h-11 w-fit items-center gap-2 rounded-control border border-accent bg-surface px-3 text-sm font-semibold text-accent hover:bg-surface-hover"
                            data-testid="view3d-settings-open-desktop"
                            @click="settingsOpen = true"
                        >
                            <SlidersHorizontal class="size-4" aria-hidden="true" />
                            {{ $t('three.settings.open') }}
                        </button>
                    </template>
                </aside>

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

                <!-- Tablet: a full-width bottom sheet (rr8w5); desktop: the end panel. -->
                <PlanetLocationPanel
                    ref="panel"
                    v-model:revealed="revealed"
                    :location="location"
                    :variant="isEarth ? 'rows' : 'posters'"
                    :from-slug="originSlug"
                    :name-locked="locked"
                    :hidden-label="hiddenLabel"
                    :closable="false"
                    heading-tag="h1"
                    class="lg-travel-panel absolute inset-x-0 bottom-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px))] tablet:bottom-0 desktop:inset-x-auto desktop:end-10 desktop:top-25 desktop:bottom-auto desktop:w-95"
                >
                    <template v-if="isEarth && selectedPin" #head-end>
                        <button
                            type="button"
                            class="-me-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 px-1 text-meta font-semibold text-accent hover:text-accent-hover desktop:hidden"
                            data-testid="location-whole-earth"
                            @click="showWholeEarth"
                        >
                            <Globe class="size-4 shrink-0" aria-hidden="true" />
                            {{ $t('location.wholeEarth') }}
                        </button>
                    </template>
                </PlanetLocationPanel>

                <!-- A tap or click anywhere skips the travel to its end state, from the first frame (note up1h3). -->
                <button
                    v-if="skippable"
                    type="button"
                    class="absolute inset-0 z-30 cursor-default"
                    :aria-label="$t('location.skipTravel')"
                    data-testid="travel-skip"
                    @click="travel.skip()"
                />

                <UiResponsiveSheet v-if="isEarth" :open="settingsOpen" :title="$t('three.settings.title')" data-testid="view3d-settings-sheet" @update:open="settingsOpen = $event">
                    <ThreeView3dSettings scene="earth" />
                </UiResponsiveSheet>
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
                        :closable="false"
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
import { ArrowLeft, Globe, MapPinOff, SlidersHorizontal } from 'lucide-vue-next'
import ThreeLoading from '~/components/three/Loading.vue'
import { markVisited, takeTravelIntent, useLocationTravel } from '~/composables/useLocationTravel'
import { locations as allLocations } from '~/data/catalog'
import type { CameraCommand } from '~/types/universe'
import { flightSeconds } from '~/utils/locationTravel'
import { locationPageKey } from '~/utils/locationScreen'
import type { SceneStone } from '~/utils/stoneModel'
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
    backPath, backLabel, backShortLabel, switcherHeading, switcherItems, documentTitle,
    isEarth, selectedPin, globePlaces, globeLabels, lockedPinIds, earthPlaceItems, pinRoute, wholeEarthRoute,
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
const panel = ref<(ComponentPublicInstance & { focusHeading: () => void }) | null>(null)
const panelBottom = computed(() => (isDesktop.value ? null : panel.value))
const panelEnd = computed(() => (isDesktop.value ? panel.value : null))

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
    top: [mobileBand, desktopBand],
    bottom: [panelBottom],
    left: [desktopAside],
    right: [panelEnd],
    deps: [() => location.value?.id, revealed, travelling],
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

/** Earth: the collectibles hunt comes to this screen in phase 7. */
const NO_STONES: SceneStone[] = []
const hoveredCode = ref<string | null>(null)
const settingsOpen = ref(false)
/** "Hele aarde" and any other way back to the whole globe: the existing reset flight. */
const globeCommand = ref<CameraCommand | null>(null)
watch(selectedPin, (pin, previous) => {
    if (!pin && previous) globeCommand.value = { kind: 'reset', at: Date.now() }
})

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

function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    // Esc during the travel skips it; Esc at rest goes back (note up1h3).
    if (skippable.value) {
        event.preventDefault()
        travel.skip()
        return
    }
    if (travel.phase.value === 'back') return
    // An open dialog or sheet closes first; a field (the search box) keeps its own Esc.
    if (document.querySelector('dialog[open], [role="dialog"]')) return
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
    goBack()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>
