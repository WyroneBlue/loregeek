<template>
    <!-- Current phase as a poster strip (C44ko2 mobile, ygmiY desktop):
         watched titles carry a check, "Hier ben je" has the accent outline,
         later titles are dimmed. -->
    <section class="flex flex-col gap-3.5 desktop:gap-4" :aria-labelledby="headingId" data-testid="phase-progress">
        <div class="relative flex items-start justify-between gap-3 desktop:items-center">
            <div class="flex flex-col gap-0.5 desktop:flex-row desktop:items-baseline desktop:gap-3.5">
                <h2 :id="headingId" class="type-display text-[1.75rem] leading-none text-fg desktop:text-[2.5rem]">{{ phaseLabel }}</h2>
                <p class="text-meta text-fg-muted desktop:text-sm" data-testid="phase-summary">
                    {{ $t('home.phase.summary', { watched, total, all: allWatched, allTotal }) }}
                </p>
            </div>
            <!-- Hunt slot in the free middle of the heading row (out of the flow). Desktop only: on a phone the row is full. -->
            <span class="hidden desktop:contents">
                <EasterEggsCollectibleSlot area="home" spot="section_heading" class="absolute end-52 top-1/2 -translate-y-1/2" />
            </span>
            <NuxtLink :to="timelineLink" class="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-accent hover:text-accent-hover">
                <span class="desktop:hidden">{{ $t('home.phase.timeline') }}</span>
                <span class="hidden desktop:inline">{{ $t('home.phase.toTimeline') }}</span>
                <ArrowRight class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
            </NuxtLink>
        </div>

        <!-- Posters share the width (a phase of 6 fits); a long phase (up to 15)
             scrolls, with a fade at the edge that only shows while there is more,
             and the strip starts at "Hier ben je". The highlight and the focus
             ring are drawn inside the poster, so the scroller never clips them. -->
        <ol
            ref="strip"
            :class="[
                '-mx-5 grid snap-x grid-flow-col auto-cols-[3.3125rem] gap-1.5 overflow-x-auto px-5 pb-1 tablet:mx-0 tablet:px-0 desktop:auto-cols-[minmax(5.75rem,1fr)] desktop:gap-3',
                fadeEnd && 'scroll-fade-end',
            ]"
            :aria-label="$t('home.phase.posters', { phase: phaseLabel })"
            @scroll.passive="updateFade"
        >
            <li v-for="item in items" :key="item.title.slug" class="min-w-0 snap-start" :data-slug="item.title.slug" :data-status="item.status" :data-here="item.here ? 'true' : undefined">
                <NuxtLink
                    :to="`/title/${item.title.slug}`"
                    class="group flex flex-col gap-2 rounded-poster outline-none"
                    :aria-label="$t('components.statusCheck.label', { title: item.title.title, status: $t(titleStatusLabelKey(item.status)) })"
                    :aria-current="item.here ? 'step' : undefined"
                >
                    <span
                        :class="[
                            'relative block overflow-hidden rounded-poster',
                            !item.here && item.status !== 'watched' && 'opacity-50 group-hover:opacity-80 group-focus-visible:opacity-100',
                        ]"
                    >
                        <UiPoster :src="item.title.poster_url" alt="" size="fill" />
                        <span
                            v-if="item.status === 'watched'"
                            class="absolute end-1 bottom-1 inline-flex size-4.5 items-center justify-center rounded-full bg-watched text-bg desktop:end-1.5 desktop:bottom-1.5 desktop:size-5.5"
                            aria-hidden="true"
                        >
                            <Check class="size-3 desktop:size-3.5" stroke-width="3" />
                        </span>
                        <!-- "Hier ben je" outline and the keyboard focus ring, both inside the poster. -->
                        <span
                            :class="[
                                'pointer-events-none absolute inset-0 rounded-poster ring-inset',
                                item.here ? 'ring-2 ring-accent group-focus-visible:ring-4 group-focus-visible:ring-fg' : 'group-focus-visible:ring-2 group-focus-visible:ring-fg',
                            ]"
                            aria-hidden="true"
                        />
                    </span>
                    <span
                        :class="[
                            'hidden truncate text-meta group-focus-visible:underline desktop:block',
                            item.here ? 'font-semibold text-accent' : item.status === 'watched' ? 'font-medium text-fg-2' : 'font-medium text-fg-muted',
                        ]"
                        aria-hidden="true"
                    >{{ item.title.title }}</span>
                </NuxtLink>
            </li>
        </ol>

        <UiProgressBar class="desktop:hidden" :value="watched" :max="Math.max(total, 1)" :label="phaseLabel" />

        <!-- Phase finished: offer the share card (U7KkSB). -->
        <ShareButton
            v-if="sharePhase && total > 0 && watched === total"
            variant="ghost"
            size="sm"
            class="self-start"
            :milestone="{ kind: 'phase', n: sharePhase }"
            data-testid="phase-share"
        />

    </section>
</template>

<script setup lang="ts">
import { ArrowRight, Check } from 'lucide-vue-next'
import type { PhaseStripItem } from '~/composables/useHome'

const props = defineProps<{
    phaseLabel: string
    items: readonly PhaseStripItem[]
    watched: number
    total: number
    allWatched: number
    allTotal: number
    timelineLink: string
    /** Number of the main phase (1-6), for the share card when it is finished. */
    sharePhase?: number
}>()

const headingId = `phase-progress-${useId()}`

const strip = ref<HTMLOListElement | null>(null)
const fadeEnd = ref(false)

/** The end fade shows only while more posters wait past the visible edge. */
function updateFade() {
    const el = strip.value
    if (!el) return
    // scrollLeft is negative in RTL, so compare its size with what is left to scroll.
    fadeEnd.value = el.scrollWidth - el.clientWidth - Math.abs(el.scrollLeft) > 2
}

/** Start the strip at "Hier ben je" (a long phase would otherwise hide it past the edge). */
function revealHere() {
    const el = strip.value
    const here = el?.querySelector<HTMLElement>('[data-here="true"]')
    if (el && here && el.scrollWidth > el.clientWidth) {
        const offset = here.offsetLeft - el.offsetLeft - el.clientWidth / 2 + here.clientWidth / 2
        const rtl = getComputedStyle(el).direction === 'rtl'
        el.scrollLeft = rtl ? -Math.max(0, el.scrollWidth - el.clientWidth - offset) : Math.max(0, offset)
    }
    updateFade()
}

onMounted(() => {
    nextTick(revealHere)
    window.addEventListener('resize', updateFade, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('resize', updateFade))
watch(() => props.items.map(item => `${item.title.slug}:${item.here}`).join(), () => nextTick(revealHere))
</script>
