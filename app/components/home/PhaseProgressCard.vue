<template>
    <!-- Current phase as a poster strip (C44ko2 mobile, ygmiY desktop):
         watched titles carry a check, "Hier ben je" has the accent outline,
         later titles are dimmed. -->
    <section class="flex flex-col gap-3.5 desktop:gap-4" :aria-labelledby="headingId" data-testid="phase-progress">
        <div class="flex items-start justify-between gap-3 desktop:items-center">
            <div class="flex flex-col gap-0.5 desktop:flex-row desktop:items-baseline desktop:gap-3.5">
                <h2 :id="headingId" class="type-display text-[1.75rem] leading-none text-fg desktop:text-[2.5rem]">{{ phaseLabel }}</h2>
                <p class="text-meta text-fg-muted desktop:text-sm" data-testid="phase-summary">
                    {{ $t('home.phase.summary', { watched, total, all: allWatched, allTotal }) }}
                </p>
            </div>
            <NuxtLink :to="timelineLink" class="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-accent hover:text-accent-hover">
                <span class="desktop:hidden">{{ $t('home.phase.timeline') }}</span>
                <span class="hidden desktop:inline">{{ $t('home.phase.toTimeline') }}</span>
                <ArrowRight class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
            </NuxtLink>
        </div>

        <ol class="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 tablet:mx-0 tablet:px-0 desktop:gap-3" :aria-label="$t('home.phase.posters', { phase: phaseLabel })">
            <li v-for="item in items" :key="item.title.slug" class="w-[3.3125rem] shrink-0 desktop:w-[7.4375rem]" :data-slug="item.title.slug" :data-status="item.status">
                <NuxtLink
                    :to="`/title/${item.title.slug}`"
                    class="group flex flex-col gap-2 rounded-poster"
                    :aria-label="$t('components.statusCheck.label', { title: item.title.title, status: $t(titleStatusLabelKey(item.status)) })"
                    :aria-current="item.here ? 'step' : undefined"
                >
                    <span
                        :class="[
                            'relative block overflow-hidden rounded-poster',
                            item.here && 'outline-2 outline-offset-0 outline-accent',
                            !item.here && item.status !== 'watched' && 'opacity-50',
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
                    </span>
                    <span
                        :class="[
                            'hidden truncate text-meta desktop:block',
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

defineProps<{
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
</script>
