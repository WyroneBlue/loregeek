<template>
    <!-- The location screen's start panel, in the pattern of the 3D
         timeline's "Overzicht" (variant A, Rwxnh): "Locaties in <title>"
         with that title's places and their type (switching replaces the
         history entry, so Back still leads to the title), and on Earth the
         hint and "Hele aarde". A floating panel on desktop, a sheet on touch
         (the sheet shows the heading itself). Locked places keep their
         neutral label. -->
    <section class="flex min-h-0 flex-col" :aria-labelledby="showHeader ? `${uid}-title` : undefined" :aria-label="showHeader ? undefined : heading" data-testid="location-overview">
        <header v-if="showHeader" class="px-6 pt-5 pb-3">
            <h2 :id="`${uid}-title`" class="type-display text-[1.75rem] leading-none text-balance text-fg">{{ heading }}</h2>
        </header>

        <LocationSwitcher
            :items="items"
            :heading="heading"
            variant="list"
            :show-heading="false"
            :class="['min-h-0 overflow-y-auto overscroll-contain', showHeader ? 'px-3 pb-3' : '']"
        />

        <div v-if="isEarth" :class="['flex flex-col gap-1', showHeader ? 'px-6 pb-5' : 'pt-3']">
            <p class="text-meta text-fg-muted">
                {{ hint }}
                <template v-if="pinSelected">{{ $t('location.wholeEarthHint') }}</template>
            </p>
            <button
                v-if="pinSelected"
                type="button"
                class="-ms-1 inline-flex min-h-11 w-fit items-center gap-1.5 px-1 text-meta font-semibold text-accent hover:text-accent-hover"
                :data-testid="wholeEarthTestid"
                @click="$emit('wholeEarth')"
            >
                <Globe class="size-4 shrink-0" aria-hidden="true" />
                {{ $t('location.wholeEarth') }}
            </button>
        </div>
    </section>
</template>

<script setup lang="ts">
import { Globe } from 'lucide-vue-next'
import type { LocationSwitcherItem } from '~/composables/useLocationScreen'

withDefaults(defineProps<{
    /** "Locaties in Thor" (or "Plekken op aarde" without an origin title). */
    heading: string
    items: LocationSwitcherItem[]
    isEarth: boolean
    /** A pin is selected on the globe ("Hele aarde" lets go of it). */
    pinSelected: boolean
    /** "12 plekken op aarde. Klik op een pin om te wisselen." */
    hint: string
    /** False in a sheet, whose own title is the heading. */
    showHeader?: boolean
    wholeEarthTestid?: string
}>(), { showHeader: true, wholeEarthTestid: 'location-whole-earth-desktop' })

defineEmits<{ wholeEarth: [] }>()

const uid = useId()
</script>
