<template>
    <!-- 3D view settings v3 (design "3D-INSTELLINGEN V3", docs/plan-3d-settings-v3.md):
         four groups, Weergave (Vorm, Graphics, Thema), Besturing, Animatie
         and Extra's. Hosted in a sheet on mobile and tablet (groups stacked,
         "Standaard herstellen" at the bottom) and in the desktop timeline
         popover as columns: three from 1200px (Weergave | Besturing |
         Animatie + Extra's), two below; the host puts the reset button in
         its header. `scene` hides what does not apply there. Every change is
         stored right away. -->
    <div
        :class="layout === 'columns' ? 'grid grid-cols-2 items-start gap-6 desktop:grid-cols-3' : 'flex flex-col gap-6'"
        data-testid="view3d-settings"
        :data-scene="scene"
        :data-layout="layout"
    >
        <!-- Weergave -->
        <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-display`" data-testid="view3d-group-display">
            <h3 :id="`${uid}-display`" class="text-base font-semibold text-fg">{{ $t('three.settings.groups.display') }}</h3>
            <div v-if="scene === 'timeline' || scene === 'worlds'" class="flex flex-col gap-2">
                <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.shape') }}</p>
                <ThreeOptionGrid
                    v-if="scene === 'timeline'"
                    :model-value="settings.shape"
                    :options="shapeOptions"
                    :label="$t('three.settings.shape')"
                    data-testid="view3d-shape"
                    @update:model-value="store.update({ shape: $event as View3dShape })"
                >
                    <template #visual="{ option }"><ThreeLayoutIcon :layout="option.value" /></template>
                </ThreeOptionGrid>
                <ThreeOptionGrid
                    v-else
                    :model-value="settings.worldsLayout"
                    :options="worldsLayoutOptions"
                    :label="$t('three.settings.shape')"
                    data-testid="view3d-worlds-layout"
                    @update:model-value="store.update({ worldsLayout: $event as WorldsLayout })"
                >
                    <template #visual="{ option }"><ThreeLayoutIcon :layout="option.value" /></template>
                </ThreeOptionGrid>
            </div>
            <div class="flex flex-col gap-2">
                <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.graphics.label') }}</p>
                <UiSegmentedControl
                    :model-value="settings.graphics"
                    :options="graphicsOptions"
                    :label="$t('three.settings.graphics.label')"
                    :aria-describedby="settings.graphics === 'fast' ? undefined : `${uid}-graphics-meta`"
                    data-testid="view3d-graphics"
                    @update:model-value="store.update({ graphics: $event as View3dGraphics })"
                />
                <!-- The way out when the scene stutters; nothing to suggest once Licht is on. Labels live only in i18n (key `fast`). -->
                <p v-if="settings.graphics !== 'fast'" :id="`${uid}-graphics-meta`" class="text-meta text-fg-muted">{{ $t('three.settings.graphics.meta') }}</p>
            </div>
            <!-- Desktop only: the bottom island (variant A) in full or plain. -->
            <div v-if="scene === 'timeline'" class="hidden flex-col gap-2 desktop:flex">
                <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.dock.label') }}</p>
                <UiSegmentedControl
                    :model-value="store.dockMode"
                    :options="dockOptions"
                    :label="$t('three.settings.dock.label')"
                    :aria-describedby="`${uid}-dock-meta`"
                    data-testid="view3d-dock"
                    @update:model-value="store.setDockMode($event === 'simple' ? 'simple' : 'detailed')"
                />
                <p :id="`${uid}-dock-meta`" class="text-meta text-fg-muted">{{ $t('three.settings.dock.meta') }}</p>
            </div>
            <div class="flex flex-col gap-2">
                <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.theme') }}</p>
                <ThreeOptionGrid
                    :model-value="settings.theme"
                    :options="themeOptions"
                    :label="$t('three.settings.theme')"
                    :columns="2"
                    data-testid="view3d-theme"
                    @update:model-value="store.update({ theme: $event as SceneTheme })"
                >
                    <template #visual="{ option }">
                        <span class="flex h-6 w-full max-w-24 items-center justify-center gap-1.5 rounded-control-inner border border-border" :style="{ backgroundColor: swatch(option.value).background }" aria-hidden="true">
                            <span class="size-2.5 rounded-full" :style="{ backgroundColor: swatch(option.value).pathFrom }" />
                            <span class="size-2.5 rounded-full" :style="{ backgroundColor: swatch(option.value).pathTo }" />
                        </span>
                    </template>
                </ThreeOptionGrid>
                <p class="text-meta text-fg-muted">{{ $t('three.settings.themeMeta') }}</p>
            </div>
        </section>

        <!-- Besturing -->
        <section v-if="scene === 'timeline' || scene === 'earth'" class="flex flex-col gap-3" :aria-labelledby="`${uid}-controls`" data-testid="view3d-group-controls">
            <h3 :id="`${uid}-controls`" class="text-base font-semibold text-fg">{{ $t('three.settings.groups.controls') }}</h3>
            <template v-if="scene === 'timeline'">
                <div class="flex flex-col gap-2">
                    <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.movement') }}</p>
                    <UiSegmentedControl
                        :model-value="settings.movement"
                        :options="movementOptions"
                        :label="$t('three.settings.movement')"
                        data-testid="view3d-movement"
                        @update:model-value="store.update({ movement: $event as View3dMovement })"
                    />
                </div>
                <!-- Wheel rows only with a mouse or trackpad, the swipe row only with touch (both on a hybrid). -->
                <div class="hidden flex-col gap-2 any-pointer-fine:flex">
                    <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.scrollForward.label') }}</p>
                    <UiSegmentedControl
                        :model-value="settings.scrollForward"
                        :options="scrollForwardOptions"
                        :label="$t('three.settings.scrollForward.label')"
                        :aria-describedby="`${uid}-scroll-meta`"
                        data-testid="view3d-scroll-forward"
                        @update:model-value="store.update({ scrollForward: $event as ScrollForward })"
                    />
                    <p :id="`${uid}-scroll-meta`" class="text-meta text-fg-muted">{{ $t('three.settings.scrollForward.meta') }}</p>
                </div>
            </template>
            <div v-if="scene === 'timeline' || scene === 'earth'" class="hidden flex-col gap-2 any-pointer-fine:flex">
                <p class="text-meta font-semibold text-fg-2">{{ $t(scene === 'earth' ? 'three.settings.scrollSpeed.labelZoom' : 'three.settings.scrollSpeed.label') }}</p>
                <UiSegmentedControl
                    :model-value="settings.scrollSpeed"
                    :options="scrollSpeedOptions"
                    :label="$t(scene === 'earth' ? 'three.settings.scrollSpeed.labelZoom' : 'three.settings.scrollSpeed.label')"
                    data-testid="view3d-scroll-speed"
                    @update:model-value="store.update({ scrollSpeed: $event as ScrollSpeed })"
                />
            </div>
            <template v-if="scene === 'timeline'">
                <div class="hidden flex-col gap-2 any-pointer-coarse:flex">
                    <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.swipeForward.label') }}</p>
                    <UiSegmentedControl
                        :model-value="settings.swipeForward"
                        :options="swipeForwardOptions"
                        :label="$t('three.settings.swipeForward.label')"
                        :aria-describedby="`${uid}-swipe-meta`"
                        data-testid="view3d-swipe-forward"
                        @update:model-value="store.update({ swipeForward: $event as SwipeForward })"
                    />
                    <p :id="`${uid}-swipe-meta`" class="text-meta text-fg-muted">{{ $t('three.settings.swipeForward.meta') }}</p>
                </div>
                <div class="flex flex-col gap-2">
                    <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.posterClick.label') }}</p>
                    <UiSegmentedControl
                        :model-value="settings.posterClick"
                        :options="posterClickOptions"
                        :label="$t('three.settings.posterClick.label')"
                        :aria-describedby="`${uid}-poster-meta`"
                        data-testid="view3d-poster-click"
                        @update:model-value="store.update({ posterClick: $event as PosterClick })"
                    />
                    <p :id="`${uid}-poster-meta`" class="text-meta text-fg-muted">{{ $t(`three.settings.posterClick.meta.${settings.posterClick}`) }}</p>
                </div>
                <div class="flex flex-col gap-2">
                    <label :for="`${uid}-start`" class="text-meta font-semibold text-fg-2">{{ $t('three.settings.startAt.label') }}</label>
                    <UiCombobox
                        :id="`${uid}-start`"
                        :model-value="settings.startAt"
                        :options="startAtOptions"
                        :searchable="false"
                        data-testid="view3d-start-at"
                        test-id="view3d-start-at"
                        @update:model-value="store.update({ startAt: ($event ?? 'next') as StartAt })"
                    />
                </div>
                <div v-if="settings.startAt === 'hero'" class="flex flex-col gap-2">
                    <label :for="`${uid}-hero`" class="text-meta font-semibold text-fg-2">{{ $t('three.settings.favoriteHero') }}</label>
                    <UiCombobox
                        :id="`${uid}-hero`"
                        :model-value="settings.favoriteHero"
                        :options="heroOptions"
                        :placeholder="$t('three.settings.favoriteHeroPlaceholder')"
                        :aria-describedby="`${uid}-hero-meta`"
                        data-testid="view3d-favorite-hero"
                        test-id="view3d-favorite-hero"
                        @update:model-value="store.update({ favoriteHero: $event })"
                    />
                    <p :id="`${uid}-hero-meta`" class="text-meta text-fg-muted">{{ $t('three.settings.favoriteHeroMeta') }}</p>
                </div>
            </template>
            <ul v-if="scene === 'earth'" class="overflow-hidden rounded-card bg-surface">
                <li class="flex items-center gap-3 py-1.5 ps-4 pe-2">
                    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span :id="`${uid}-globe`" class="text-ui font-medium text-fg">{{ $t('three.settings.invertGlobeDrag') }}</span>
                        <span :id="`${uid}-globe-meta`" class="text-meta text-fg-muted">{{ $t('three.settings.invertGlobeDragMeta') }}</span>
                    </span>
                    <UiToggleSwitch
                        :model-value="settings.invertGlobeDrag"
                        :aria-labelledby="`${uid}-globe`"
                        :aria-describedby="`${uid}-globe-meta`"
                        data-testid="view3d-invertGlobeDrag"
                        @update:model-value="store.update({ invertGlobeDrag: $event })"
                    />
                </li>
            </ul>
        </section>

        <div class="flex flex-col gap-6">
            <!-- Animatie -->
            <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-motion-group`" data-testid="view3d-group-motion">
                <h3 :id="`${uid}-motion-group`" class="text-base font-semibold text-fg">{{ $t('three.settings.groups.motion') }}</h3>
                <div v-if="scene !== 'worlds'" class="flex flex-col gap-2">
                    <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.transition.label') }}</p>
                    <!-- "Minder beweging" forces "Direct": the choice stays visible but cannot change. -->
                    <UiSegmentedControl
                        :model-value="settings.transition"
                        :options="transitionOptions"
                        :label="$t('three.settings.transition.label')"
                        :disabled="reduced"
                        :aria-describedby="reduced ? `${uid}-transition-meta` : undefined"
                        data-testid="view3d-transition"
                        @update:model-value="store.update({ transition: $event as View3dTransition })"
                    />
                    <p v-if="reduced" :id="`${uid}-transition-meta`" class="text-meta text-fg-muted" data-testid="view3d-transition-reduced">{{ $t('three.settings.transitionReducedMeta') }}</p>
                </div>
                <ul class="overflow-hidden rounded-card bg-surface">
                    <li class="flex items-center gap-3 py-1.5 ps-4 pe-2">
                        <span :id="`${uid}-motion`" class="flex-1 text-ui font-medium text-fg">{{ $t('three.settings.reducedMotionToggle') }}</span>
                        <UiToggleSwitch
                            :model-value="reduced"
                            :aria-labelledby="`${uid}-motion`"
                            data-testid="view3d-reduced-motion"
                            @update:model-value="appSettings.setReducedMotion($event)"
                        />
                    </li>
                </ul>
                <p class="flex gap-2.5 rounded-control bg-surface-2 px-3.5 py-3 text-meta text-fg-2">
                    <Info class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{{ $t('three.settings.reducedMotion') }}</span>
                </p>
            </section>

            <!-- Extra's -->
            <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-extras`" data-testid="view3d-group-extras">
                <h3 :id="`${uid}-extras`" class="text-base font-semibold text-fg">{{ $t('three.settings.groups.extras') }}</h3>
                <ul class="overflow-hidden rounded-card bg-surface">
                    <li class="flex items-center gap-3 py-1.5 ps-4 pe-2">
                        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span :id="`${uid}-eggs`" class="text-ui font-medium text-fg">{{ $t('three.settings.easterEggs') }}</span>
                            <span :id="`${uid}-eggs-meta`" class="text-meta text-fg-muted">{{ $t('three.settings.easterEggsMeta') }}</span>
                        </span>
                        <UiToggleSwitch
                            :model-value="appSettings.hiddenExtras"
                            :aria-labelledby="`${uid}-eggs`"
                            :aria-describedby="`${uid}-eggs-meta`"
                            data-testid="view3d-easter-eggs"
                            @update:model-value="appSettings.setHiddenExtras($event)"
                        />
                    </li>
                </ul>
            </section>
        </div>

        <template v-if="layout === 'stack'">
            <!-- Right after a reset the button offers the undo (the toast cannot be tapped over this modal sheet). -->
            <UiButton v-if="undoPending" variant="secondary" :icon="Undo2" data-testid="view3d-reset-undo" @click="undoReset">
                {{ $t('common.undo') }}
            </UiButton>
            <UiButton v-else variant="secondary" :icon="RotateCcw" data-testid="view3d-reset" @click="resetSettings">
                {{ $t('three.settings.reset') }}
            </UiButton>
            <!-- The toast is outside this modal sheet, so the reset is announced here too. -->
            <p class="sr-only" aria-live="polite" data-testid="view3d-reset-status"><template v-if="undoPending">{{ $t('three.settings.resetDone') }}</template></p>
        </template>
    </div>
</template>

<script setup lang="ts">
import { Info, RotateCcw, Undo2 } from 'lucide-vue-next'
import { FAVORITE_HEROES } from '~/utils/favoriteHeroes'
import {
    POSTER_CLICKS, SCENE_THEMES, SCROLL_FORWARDS, SCROLL_SPEEDS, START_ATS, SWIPE_FORWARDS,
    VIEW3D_GRAPHICS, VIEW3D_SHAPES, VIEW3D_TRANSITIONS, WORLDS_LAYOUTS, sceneColors,
    type PosterClick, type SceneTheme, type ScrollForward, type ScrollSpeed, type StartAt, type SwipeForward,
    type View3dGraphics, type View3dMovement, type View3dShape, type View3dTransition, type WorldsLayout,
} from '~/utils/view3d'

withDefaults(defineProps<{
    /**
     * Which 3D view hosts the settings; options that do not apply there are
     * hidden. `earth`: the globe (also on a location screen); `location`: a
     * world on a location screen (no shape, no controls group).
     */
    scene?: 'timeline' | 'worlds' | 'earth' | 'location'
    /** `stack`: one column with the reset button at the bottom; `columns`: the desktop popover's three columns. */
    layout?: 'stack' | 'columns'
}>(), { scene: 'timeline', layout: 'stack' })

const { t } = useI18n()
const { store, settings, reduced } = useView3d()
const appSettings = useSettingsStore()
const { resetSettings, undoReset, undoPending } = useView3dReset()
const uid = useId()

/** Options for a list of keys whose labels live under `three.settings.<group>.<key>`. */
const labelled = (group: string, keys: readonly string[]) => keys.map(value => ({ value, label: t(`three.settings.${group}.${value}`) }))

const shapeOptions = computed(() => VIEW3D_SHAPES.map(value => ({ value, label: t(`three.settings.layouts.${value}`) })))
const worldsLayoutOptions = computed(() => WORLDS_LAYOUTS.map(value => ({ value, label: t(`three.settings.layouts.${value}`) })))
const themeOptions = computed(() => SCENE_THEMES.map(value => ({ value, label: t(`three.settings.themes.${value}`) })))
const swatch = (theme: string) => sceneColors(theme as SceneTheme)
const graphicsOptions = computed(() => labelled('graphics', VIEW3D_GRAPHICS))
const dockOptions = computed(() => [
    { value: 'detailed', label: t('three.settings.dock.detailed') },
    { value: 'simple', label: t('three.settings.dock.simple') },
])
const movementOptions = computed(() => [
    { value: 'snap', label: t('three.settings.snap') },
    { value: 'free', label: t('three.settings.free') },
])
const scrollForwardOptions = computed(() => labelled('scrollForward', SCROLL_FORWARDS))
const scrollSpeedOptions = computed(() => labelled('scrollSpeed', SCROLL_SPEEDS))
const swipeForwardOptions = computed(() => labelled('swipeForward', SWIPE_FORWARDS))
const posterClickOptions = computed(() => labelled('posterClick', POSTER_CLICKS))
const startAtOptions = computed(() => labelled('startAt', START_ATS))
const transitionOptions = computed(() => labelled('transition', VIEW3D_TRANSITIONS))
const heroOptions = computed(() => FAVORITE_HEROES.map(hero => ({ value: hero.slug, label: hero.name })))
</script>
