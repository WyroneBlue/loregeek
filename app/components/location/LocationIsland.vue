<template>
    <!-- The location screen's bottom island, in the pattern of the 3D
         timeline's selected-title island (variant A): the place on screen
         (name, type, titles and watched count) with the previous and next
         place of the origin title, which replaces the switcher chips.
         `dock`: the desktop island at the bottom centre. `sheet`: phones and
         tablets, a compact card above the place panel with the camera row
         (default slot) and previous/next. Locked places keep their neutral
         label everywhere, also in the aria labels and tooltips. -->
    <section
        v-if="variant === 'dock'"
        class="pointer-events-auto flex flex-col gap-3 rounded-sheet border border-border bg-bg-raised p-3 shadow-raised"
        :aria-label="label"
        data-testid="location-island"
        data-variant="dock"
        data-zoomable
    >
        <div class="flex items-center gap-4 ps-1">
            <span
                :class="['flex size-12 shrink-0 items-center justify-center rounded-card border border-border', !swatch && 'bg-surface-2']"
                :style="swatch ? { backgroundColor: swatch } : undefined"
                aria-hidden="true"
            >
                <Lock v-if="locked" class="size-5 text-fg-2" />
            </span>
            <div class="flex min-w-0 flex-1 flex-col gap-1">
                <p class="truncate text-meta text-fg-muted" data-testid="location-island-position">{{ position ?? typeLabel }}</p>
                <p :class="['type-display truncate leading-none text-fg', nameSize]" :title="label" data-testid="location-island-name">{{ label }}</p>
                <p class="truncate text-sm text-fg-muted" data-testid="location-island-meta">{{ meta }}</p>
            </div>
        </div>

        <div v-if="showSteps" class="flex items-center gap-3 rounded-card bg-surface px-2 py-1.5">
            <button
                type="button"
                :disabled="!previous"
                :class="[SCENE_DOCK_STEP, 'min-w-0 max-w-[45%] pe-3']"
                data-testid="location-prev"
                @click="previous && $emit('step', previous)"
            >
                <!-- The visible words are the name ("Vorige Aarde"), so voice control can say what it shows. -->
                <ChevronLeft class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                <Lock v-if="previous?.kind === 'locked'" class="size-3.5 shrink-0" aria-hidden="true" />
                <span class="flex min-w-0 flex-col items-start text-start">
                    <span class="text-xs text-fg-muted">{{ $t('timeline.view.previousShort') }}</span>{{ ' ' }}
                    <span class="max-w-full truncate text-sm font-semibold">{{ previous?.label }}</span>
                </span>
            </button>
            <span class="flex-1" />
            <button
                type="button"
                :disabled="!next"
                :class="[SCENE_DOCK_STEP, 'min-w-0 max-w-[45%] ps-3']"
                data-testid="location-next"
                @click="next && $emit('step', next)"
            >
                <span class="flex min-w-0 flex-col items-end text-end">
                    <span class="text-xs text-fg-muted">{{ $t('timeline.view.nextShort') }}</span>{{ ' ' }}
                    <span class="max-w-full truncate text-sm font-semibold">{{ next?.label }}</span>
                </span>
                <Lock v-if="next?.kind === 'locked'" class="size-3.5 shrink-0" aria-hidden="true" />
                <ChevronRight class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
            </button>
        </div>
    </section>

    <section
        v-else
        class="pointer-events-auto flex flex-col gap-2 rounded-card border border-border bg-bg-raised p-2 shadow-raised"
        :aria-label="label"
        data-testid="location-island"
        data-variant="sheet"
        data-zoomable
    >
        <slot />
        <div v-if="showSteps" class="flex justify-between gap-2">
            <ThreePillButton
                :icon="ChevronLeft"
                mirror
                surface
                :label="previous?.label ?? ''"
                :aria-label="previous ? $t('timeline.view.previous', { title: previous.label }) : undefined"
                :disabled="!previous"
                class="max-w-[48%]"
                data-testid="location-prev"
                @click="previous && $emit('step', previous)"
            />
            <ThreePillButton
                :icon="ChevronRight"
                mirror
                surface
                trailing-icon
                :label="next?.label ?? ''"
                :aria-label="next ? $t('timeline.view.next', { title: next.label }) : undefined"
                :disabled="!next"
                class="max-w-[48%]"
                data-testid="location-next"
                @click="next && $emit('step', next)"
            />
        </div>
    </section>
</template>

<script setup lang="ts">
import { ChevronLeft, ChevronRight, Lock } from 'lucide-vue-next'
import type { LocationSwitcherItem } from '~/composables/useLocationScreen'
import { SCENE_DOCK_STEP } from '~/utils/sceneChrome'

const props = withDefaults(defineProps<{
    variant: 'dock' | 'sheet'
    /** The place's name, or "Verborgen plek (n)" while its name is locked. */
    label: string
    /** "Rijk · 7 titels · 1 gezien". */
    meta: string
    /** "Rijk": the top line when there is no position. */
    typeLabel: string
    /** "Thor, plek 2 van 3"; null without an origin title. */
    position?: string | null
    locked?: boolean
    /** The world's colour for the swatch; null for a locked place (neutral). */
    swatch?: string | null
    previous?: LocationSwitcherItem | null
    next?: LocationSwitcherItem | null
    /** Previous/next of the origin title (hidden without one, or with a single place). */
    showSteps?: boolean
}>(), { position: null, locked: false, swatch: null, previous: null, next: null, showSteps: false })

defineEmits<{ step: [item: LocationSwitcherItem] }>()

/** Long names get a smaller size, so the island keeps its height (as on the timeline). */
const nameSize = computed(() => {
    const length = props.label.length
    if (length > 34) return 'text-[1.125rem]'
    if (length > 22) return 'text-[1.375rem]'
    return 'text-[1.75rem]'
})
</script>
