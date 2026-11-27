<template>
    <!-- Countdown to the next release: card on mobile (C44ko2) and desktop
         (ygmiY), "Binnenkort in de bioscoop" column on tablet (e2k0Ij).
         "Nog 8 titels vóór Doomsday" = prerequisite chain minus watched. -->
    <section :aria-labelledby="headingId" data-testid="countdown" :data-days="days" :data-remaining="readiness.remaining">
        <!-- Mobile + desktop card -->
        <div class="flex gap-4 rounded-card bg-surface p-4 tablet:hidden desktop:flex desktop:flex-col desktop:gap-3.5 desktop:p-5">
            <h2 :id="headingId" class="sr-only text-meta font-semibold text-fg-2 desktop:not-sr-only">{{ $t('home.countdown.label') }}</h2>
            <div class="flex min-w-0 flex-1 gap-4 desktop:gap-3.5">
                <NuxtLink :to="titleLink" class="w-14 shrink-0 self-center rounded-poster desktop:w-16" tabindex="-1" aria-hidden="true">
                    <UiPoster :src="showArt ? title.poster_url : null" alt="" size="fill" />
                </NuxtLink>
                <div class="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
                    <p class="flex items-baseline gap-2">
                        <span class="type-display text-stat leading-none text-accent desktop:text-[3.5rem]" data-testid="countdown-days">{{ days }}</span>
                        <span class="text-sm font-medium text-fg-2">
                            <span class="desktop:hidden">{{ $t('home.countdown.daysUntil', days) }}</span>
                            <span class="hidden desktop:inline">{{ $t('home.countdown.days', days) }}</span>
                        </span>
                    </p>
                    <NuxtLink :to="titleLink" class="-my-2.5 inline-flex min-h-11 items-center self-start text-base font-semibold text-fg hover:underline desktop:text-ui">{{ title.title }}</NuxtLink>
                    <NuxtLink
                        v-if="readinessLabel"
                        :to="titleLink"
                        class="inline-flex min-h-11 items-center gap-1 self-start text-meta font-semibold text-accent hover:text-accent-hover desktop:hidden"
                        data-testid="countdown-readiness"
                    >
                        {{ readinessLabel }}
                        <ArrowRight class="size-3.5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                    </NuxtLink>
                </div>
            </div>
            <div v-if="readinessLabel" class="hidden desktop:block">
                <UiButton variant="secondary" size="sm" block :to="titleLink">
                    {{ readinessLabel }}
                </UiButton>
            </div>
        </div>

        <!-- Tablet column -->
        <div class="hidden flex-col gap-3.5 tablet:flex desktop:hidden">
            <h2 class="text-ui font-semibold text-fg-2" aria-hidden="true">{{ $t('home.countdown.comingSoon') }}</h2>
            <NuxtLink :to="titleLink" class="group flex flex-col gap-3.5 rounded-poster">
                <span class="block aspect-[220/186] overflow-hidden rounded-poster bg-surface-2">
                    <img v-if="showArt && (title.backdrop_url ?? title.poster_url)" :src="title.backdrop_url ?? title.poster_url ?? undefined" alt="" class="size-full object-cover" loading="lazy" @error="hideBrokenImage">
                </span>
                <span class="type-display text-[1.1875rem] leading-tight text-fg group-hover:underline">{{ title.title }}</span>
            </NuxtLink>
            <p class="text-meta text-fg-2">{{ $t('home.countdown.dateIn', { date: dateLabel, n: days }, days) }}</p>
        </div>
    </section>
</template>

<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next'
import { parseIsoDate, shortTitle, type ReadinessCount } from '#shared/catalog'
import type { McuTitle } from '#shared/schemas'

const props = defineProps<{
    title: McuTitle
    days: number
    readiness: ReadinessCount
    /** Upcoming key art can spoil who returns: show it only once the viewer reached that phase. */
    showArt?: boolean
}>()

const { t } = useI18n()
const { formatDate } = useFormat()
const headingId = `countdown-${useId()}`

const titleLink = computed(() => `/title/${props.title.slug}`)
const dateLabel = computed(() => formatDate(parseIsoDate(props.title.release_date), { day: 'numeric', month: 'long' }))

/** Hidden when the prerequisites of the release are not known yet. */
const readinessLabel = computed(() => {
    if (props.readiness.total === 0) return ''
    const name = shortTitle(props.title.title)
    return props.readiness.remaining > 0
        ? t('home.countdown.remaining', { n: props.readiness.remaining, title: name }, props.readiness.remaining)
        : t('home.countdown.ready', { title: name })
})
</script>
