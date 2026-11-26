<template>
    <!-- OJBCX / mqcvj: the 3D view settings, extended with every option of the
         pre-rebuild app (docs/3d-parity.md) in four groups: Weergave, Camera,
         Sfeer and Extra's. Hosted in a sheet on mobile and tablet, in a popover
         (timeline) or dialog (Werelden, Aarde) on desktop. `scene` hides what
         does not apply there. Every change is stored right away. -->
    <div class="flex flex-col gap-6" data-testid="view3d-settings" :data-scene="scene">
        <!-- Weergave -->
        <section v-if="scene !== 'earth'" class="flex flex-col gap-3" :aria-labelledby="`${uid}-display`" data-testid="view3d-group-display">
            <h3 :id="`${uid}-display`" class="text-base font-semibold text-fg">{{ $t('three.settings.groups.display') }}</h3>
            <div class="flex flex-col gap-2">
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
            <template v-if="scene === 'timeline'">
                <div class="flex flex-col gap-2">
                    <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.cardSize') }}</p>
                    <UiSegmentedControl
                        :model-value="settings.cardSize"
                        :options="cardSizeOptions"
                        :label="$t('three.settings.cardSize')"
                        data-testid="view3d-card-size"
                        @update:model-value="store.update({ cardSize: $event as CardSize })"
                    />
                </div>
                <ul class="overflow-hidden rounded-card bg-surface">
                    <li class="flex items-center gap-3 border-b border-border py-1.5 ps-4 pe-2">
                        <span :id="`${uid}-phase-labels`" class="flex-1 text-ui font-medium text-fg">{{ $t('three.settings.phaseLabels') }}</span>
                        <UiToggleSwitch
                            :model-value="settings.phaseLabels"
                            :aria-labelledby="`${uid}-phase-labels`"
                            data-testid="view3d-phase-labels"
                            @update:model-value="store.update({ phaseLabels: $event })"
                        />
                    </li>
                    <li class="flex items-center gap-3 py-1.5 ps-4 pe-2">
                        <span :id="`${uid}-titles`" class="flex-1 text-ui font-medium text-fg">{{ $t('three.settings.posterTitles') }}</span>
                        <UiToggleSwitch
                            :model-value="settings.posterTitles"
                            :aria-labelledby="`${uid}-titles`"
                            @update:model-value="store.update({ posterTitles: $event })"
                        />
                    </li>
                </ul>
            </template>
        </section>

        <!-- Camera -->
        <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-camera`" data-testid="view3d-group-camera">
            <h3 :id="`${uid}-camera`" class="text-base font-semibold text-fg">{{ $t('three.settings.groups.camera') }}</h3>
            <div v-if="scene === 'timeline'" class="flex flex-col gap-2">
                <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.movement') }}</p>
                <UiSegmentedControl
                    :model-value="settings.movement"
                    :options="movementOptions"
                    :label="$t('three.settings.movement')"
                    @update:model-value="store.update({ movement: $event as View3dMovement })"
                />
            </div>
            <ul class="overflow-hidden rounded-card bg-surface">
                <li v-for="row in cameraRows" :key="row.key" class="flex items-center gap-3 border-b border-border py-1.5 ps-4 pe-2 last:border-b-0">
                    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span :id="`${uid}-${row.key}`" class="text-ui font-medium text-fg">{{ row.label }}</span>
                        <span v-if="row.meta" :id="`${uid}-${row.key}-meta`" class="text-meta text-fg-muted">{{ row.meta }}</span>
                    </span>
                    <UiToggleSwitch
                        :model-value="settings[row.key]"
                        :aria-labelledby="`${uid}-${row.key}`"
                        :aria-describedby="row.meta ? `${uid}-${row.key}-meta` : undefined"
                        :data-testid="`view3d-${row.key}`"
                        @update:model-value="store.update({ [row.key]: $event })"
                    />
                </li>
            </ul>
            <div v-if="scene === 'timeline'" class="flex flex-col gap-2">
                <label :for="`${uid}-hero`" class="text-meta font-semibold text-fg-2">{{ $t('three.settings.favoriteHero') }}</label>
                <select
                    :id="`${uid}-hero`"
                    :value="settings.favoriteHero ?? ''"
                    :aria-describedby="`${uid}-hero-meta`"
                    class="h-11 w-full rounded-control border border-border bg-surface px-3 text-ui text-fg"
                    data-testid="view3d-favorite-hero"
                    @change="store.update({ favoriteHero: ($event.target as HTMLSelectElement).value || null })"
                >
                    <option value="">{{ $t('three.settings.favoriteHeroNone') }}</option>
                    <option v-for="hero in FAVORITE_HEROES" :key="hero.slug" :value="hero.slug">{{ hero.name }}</option>
                </select>
                <p :id="`${uid}-hero-meta`" class="text-meta text-fg-muted">{{ $t('three.settings.favoriteHeroMeta') }}</p>
            </div>
        </section>

        <!-- Sfeer -->
        <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-mood`" data-testid="view3d-group-mood">
            <h3 :id="`${uid}-mood`" class="text-base font-semibold text-fg">{{ $t('three.settings.groups.mood') }}</h3>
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
            <div class="flex flex-col gap-2">
                <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.particles') }}</p>
                <UiSegmentedControl
                    :model-value="settings.particleDensity"
                    :options="particleOptions"
                    :label="$t('three.settings.particles')"
                    data-testid="view3d-particles"
                    @update:model-value="store.update({ particleDensity: $event as ParticleDensity })"
                />
            </div>
            <div class="flex flex-col gap-2">
                <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.quality') }}</p>
                <UiSegmentedControl
                    :model-value="settings.quality"
                    :options="qualityOptions"
                    :label="$t('three.settings.quality')"
                    data-testid="view3d-quality"
                    @update:model-value="store.update({ quality: $event as View3dQuality })"
                />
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
            <div v-if="appSettings.hiddenExtras" class="flex flex-col gap-2">
                <p class="text-meta font-semibold text-fg-2">{{ $t('three.settings.watcherStyle') }}</p>
                <UiSegmentedControl
                    :model-value="settings.watcherStyle"
                    :options="watcherOptions"
                    :label="$t('three.settings.watcherStyle')"
                    data-testid="view3d-watcher-style"
                    @update:model-value="store.update({ watcherStyle: $event as WatcherStyle })"
                />
            </div>
        </section>
    </div>
</template>

<script setup lang="ts">
import { Info } from 'lucide-vue-next'
import { FAVORITE_HEROES } from '~/utils/favoriteHeroes'
import {
    SCENE_THEMES, VIEW3D_SHAPES, WORLDS_LAYOUTS, sceneColors,
    type CardSize, type ParticleDensity, type SceneTheme, type View3dMovement,
    type View3dQuality, type View3dSettings, type View3dShape, type WatcherStyle, type WorldsLayout,
} from '~/utils/view3d'

const props = withDefaults(defineProps<{
    /** Which 3D view hosts the settings; options that do not apply there are hidden. */
    scene?: 'timeline' | 'worlds' | 'earth'
}>(), { scene: 'timeline' })

const { t } = useI18n()
const { store, settings, reduced } = useView3d()
const appSettings = useSettingsStore()
const uid = useId()

const shapeOptions = computed(() => VIEW3D_SHAPES.map(value => ({ value, label: t(`three.settings.layouts.${value}`) })))
const worldsLayoutOptions = computed(() => WORLDS_LAYOUTS.map(value => ({ value, label: t(`three.settings.layouts.${value}`) })))
const themeOptions = computed(() => SCENE_THEMES.map(value => ({ value, label: t(`three.settings.themes.${value}`) })))
const swatch = (theme: string) => sceneColors(theme as SceneTheme)

const cardSizeOptions = computed(() => [
    { value: 'small', label: t('three.settings.cardSizes.small') },
    { value: 'medium', label: t('three.settings.cardSizes.medium') },
    { value: 'large', label: t('three.settings.cardSizes.large') },
])
const movementOptions = computed(() => [
    { value: 'snap', label: t('three.settings.snap') },
    { value: 'free', label: t('three.settings.free') },
])
const qualityOptions = computed(() => [
    { value: 'low', label: t('three.settings.low') },
    { value: 'medium', label: t('three.settings.medium') },
    { value: 'high', label: t('three.settings.high') },
])
const particleOptions = computed(() => [
    { value: 'low', label: t('three.settings.particleLevels.low') },
    { value: 'medium', label: t('three.settings.particleLevels.medium') },
    { value: 'high', label: t('three.settings.particleLevels.high') },
])
const watcherOptions = computed(() => [
    { value: 'sprite', label: t('three.settings.watcherSprite') },
    { value: '3d', label: t('three.settings.watcher3d') },
])

type ToggleKey = keyof Pick<View3dSettings, 'prevNext' | 'cameraAutoReset' | 'layoutDrift' | 'invertGlobeDrag'>

const cameraRows = computed(() => {
    const scene = props.scene
    const rows: Array<{ key: ToggleKey, label: string, meta?: string }> = []
    if (scene === 'timeline') rows.push({ key: 'prevNext', label: t('three.settings.prevNext') })
    if (scene !== 'earth') {
        rows.push({ key: 'cameraAutoReset', label: t('three.settings.cameraAutoReset'), meta: t('three.settings.cameraAutoResetMeta') })
        rows.push({ key: 'layoutDrift', label: t('three.settings.layoutDrift'), meta: t('three.settings.layoutDriftMeta') })
    }
    if (scene !== 'worlds') rows.push({ key: 'invertGlobeDrag', label: t('three.settings.invertGlobeDrag'), meta: t('three.settings.invertGlobeDragMeta') })
    return rows
})
</script>
