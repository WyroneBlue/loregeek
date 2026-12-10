<template>
    <div data-testid="title-page" :data-slug="slug">
        <!-- Unknown slug: offline -> error with retry (lZU4j), otherwise not found. -->
        <div v-if="!title" class="mx-auto flex min-h-[70dvh] max-w-content flex-col px-5 tablet:px-gutter-d">
            <div class="pt-8 desktop:hidden">
                <UiIconButton :label="$t('titlePage.back')" :icon="ArrowLeft" class="-ms-3 text-fg" @click="goBack" />
            </div>
            <div class="flex flex-1 items-center justify-center">
                <UiEmptyState
                    v-if="!online"
                    :icon="WifiOff"
                    :title="$t('titlePage.error.title')"
                    :body="$t('titlePage.error.body')"
                    heading-tag="h1"
                    data-testid="title-error"
                >
                    <template #action>
                        <UiButton @click="retry">{{ $t('titlePage.error.retry') }}</UiButton>
                    </template>
                </UiEmptyState>
                <UiEmptyState
                    v-else
                    :title="$t('titlePage.error.notFoundTitle')"
                    :body="$t('titlePage.error.notFoundBody')"
                    heading-tag="h1"
                    data-testid="title-not-found"
                >
                    <template #action>
                        <UiButton variant="secondary" to="/timeline">{{ $t('titlePage.backToTimeline') }}</UiButton>
                    </template>
                </UiEmptyState>
            </div>
        </div>

        <template v-else>
            <!-- Desktop backdrop band (QXBPz). -->
            <div class="relative hidden h-[22.5rem] overflow-hidden bg-bg-raised desktop:block" aria-hidden="true">
                <img v-if="backdrop" :src="backdrop" alt="" class="size-full object-cover" decoding="async" @error="hideBrokenImage">
                <div class="scrim-backdrop absolute inset-0" />
            </div>

            <div class="mx-auto max-w-content px-5 pb-9 tablet:px-gutter-d desktop:grid desktop:grid-cols-[minmax(0,1fr)_17.5rem] desktop:justify-between desktop:gap-12 min-[90rem]:grid-cols-[minmax(0,45rem)_21.25rem] desktop:pb-16">
                <div class="flex min-w-0 flex-col gap-7 desktop:gap-5">
                    <TitleHero
                        :poster-style="posterStyle(title.slug)"
                        :title="title.title"
                        :meta="meta"
                        :backdrop="backdrop"
                        :label="positionLabel"
                        @back="goBack"
                    />

                    <!-- Series: one tab per season; each season is a title of its own (u3tm0 / vAH07). -->
                    <template v-if="title.season_number">
                        <TitleSeasonTabs v-if="seasons.length > 1" :seasons="seasons" :current="title.slug" />
                        <div class="-mb-2 flex flex-col gap-1 desktop:mb-0" data-testid="season-info">
                            <h2 class="text-base font-semibold text-fg">{{ $t('titlePage.season.title', { n: title.season_number, year: title.release_date.slice(0, 4) }) }}</h2>
                            <p class="text-sm text-fg-muted">{{ seasonMeta }}</p>
                        </div>
                    </template>

                    <TitleUpcomingPanel
                        v-if="isUpcoming"
                        :short-name="shortName"
                        :date-label="releaseDateLabel"
                        :platform="title.type === 'movie' ? null : title.streaming_platform"
                        :days="daysToRelease"
                        :readiness="readiness"
                        :plan-link="planLink"
                        :queued="status === 'queued'"
                        :event="{ slug: title.slug, title: title.title, date: title.release_date }"
                        @toggle-queue="setStatus(status === 'queued' ? 'open' : 'queued')"
                    />
                    <TitleActions
                        v-else
                        :status="status"
                        :watched-on="watchedOn"
                        :season-number="title.season_number ?? null"
                        :next="nextTitle"
                        @set="setStatus"
                    >
                        <template v-if="linksInline" #inline>
                            <span class="hidden h-7 w-px bg-border desktop:block" aria-hidden="true" />
                            <div class="hidden items-center gap-3 desktop:flex">
                                <button type="button" class="inline-flex min-h-11 items-center gap-1.5 rounded-control-inner text-ui font-semibold text-accent hover:text-accent-hover" data-testid="open-trailer" @click="trailerOpen = true">
                                    <Play class="size-4.5 shrink-0" aria-hidden="true" />
                                    {{ $t('titlePage.links.trailer') }}
                                </button>
                                <TitleStreamingLink v-if="title.streaming_platform" :platform="title.streaming_platform" />
                            </div>
                        </template>
                    </TitleActions>

                    <TitleRetconNote v-if="retconCardVisible" :note="retconVisible ? title.retcon_notes : null" :slug="title.slug" />

                    <!-- Rating and reviews (Jka4F): right below the status for a watched title. -->
                    <TitleReviews v-if="reviewsPlacement === 'top'" :slug="title.slug" :title="shortName" />

                    <!-- Trailer, watch, tickets, calendar (inline with the buttons on desktop for open titles). -->
                    <nav :class="['-my-2 flex flex-wrap items-center gap-x-6', linksInline && 'desktop:hidden']" :aria-label="$t('titlePage.links.label')">
                        <button type="button" class="inline-flex min-h-11 items-center gap-1.5 rounded-control-inner text-ui font-semibold text-accent hover:text-accent-hover" data-testid="open-trailer" @click="trailerOpen = true">
                            <Play class="size-4.5 shrink-0" aria-hidden="true" />
                            {{ $t('titlePage.links.trailer') }}
                        </button>
                        <TitleStreamingLink v-if="!isUpcoming && title.streaming_platform" :platform="title.streaming_platform" />
                        <button v-if="isUpcoming && title.type === 'movie'" type="button" class="inline-flex min-h-11 items-center gap-1.5 rounded-control-inner text-ui font-semibold text-accent hover:text-accent-hover" data-testid="open-tickets" @click="ticketsOpen = true">
                            <Ticket class="size-4.5 shrink-0" aria-hidden="true" />
                            {{ $t('titlePage.links.tickets') }}
                        </button>
                        <a
                            v-if="isUpcoming"
                            :href="calendarUrl"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-flex min-h-11 items-center gap-1.5 rounded-control-inner text-ui font-semibold text-accent hover:text-accent-hover"
                        >
                            <CalendarPlus class="size-4.5 shrink-0" aria-hidden="true" />
                            {{ $t('titlePage.links.calendar') }}
                            <span class="sr-only">{{ $t('titlePage.links.newWindow') }}</span>
                        </a>
                    </nav>

                    <!-- "Instappen bij <titel>" (xUfE6): open prerequisites -> plan or jump in. Never a primary action. -->
                    <button
                        v-if="showJumpIn"
                        type="button"
                        class="flex min-h-11 items-center gap-3.5 rounded-card bg-surface py-3.5 ps-4 pe-3 text-start transition-colors duration-150 hover:bg-surface-hover desktop:py-4 desktop:ps-4.5 desktop:pe-4"
                        aria-haspopup="dialog"
                        data-testid="open-jump-in"
                        @click="jumpInOpen = true"
                    >
                        <Route class="size-5.5 shrink-0 text-accent" aria-hidden="true" />
                        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span class="text-ui font-semibold text-fg desktop:text-base">{{ $t('jumpIn.row.title', { title: title.title }) }}</span>
                            <span class="text-meta text-fg-muted desktop:text-sm">{{ $t('jumpIn.row.sub', { n: openPrerequisites.length }, openPrerequisites.length) }}</span>
                        </span>
                        <ChevronRight class="size-5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
                    </button>

                    <!-- "Wat vooraf ging" (Recap-rij varianten): while not watched and the chain has recap text. -->
                    <button
                        v-if="rowVisible"
                        type="button"
                        class="flex min-h-11 items-center gap-3.5 rounded-card bg-surface py-3.5 ps-4 pe-3 text-start transition-colors duration-150 hover:bg-surface-hover desktop:py-4 desktop:ps-4.5 desktop:pe-4"
                        data-testid="open-recap"
                        @click="recapOpen = true"
                    >
                        <History class="size-5.5 shrink-0 text-accent" aria-hidden="true" />
                        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span class="text-ui font-semibold text-fg desktop:text-base">{{ $t('titlePage.recapRow.title') }}</span>
                            <span class="text-meta text-fg-muted desktop:text-sm">{{ recapSub }}</span>
                        </span>
                        <ChevronRight class="size-5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
                    </button>

                    <section class="flex flex-col gap-3" aria-labelledby="synopsis-heading">
                        <h2 id="synopsis-heading" class="type-display text-[1.375rem] leading-none text-fg desktop:text-[1.625rem]">{{ $t('titlePage.synopsis.heading') }}</h2>
                        <p v-if="!title.overview" class="text-ui text-fg-muted desktop:text-base">
                            {{ isUpcoming ? $t('titlePage.synopsis.upcoming') : $t('titlePage.synopsis.none') }}
                        </p>
                        <UiSpoilerCover
                            v-else
                            :covered="isCovered(title.slug)"
                            :body="coverBody"
                            data-testid="synopsis-cover"
                            @reveal="reveal(title.slug)"
                        >
                            <div class="flex flex-col items-start gap-2">
                                <p class="text-ui text-fg-2 desktop:text-base" data-testid="synopsis">{{ title.overview }}</p>
                                <button
                                    v-if="isRevealed(title.slug)"
                                    type="button"
                                    class="inline-flex min-h-11 items-center gap-1.5 rounded-control-inner text-sm font-semibold text-accent hover:text-accent-hover"
                                    @click="conceal(title.slug)"
                                >
                                    <EyeOff class="size-4 shrink-0" aria-hidden="true" />
                                    {{ $t('titlePage.synopsis.hide') }}
                                </button>
                            </div>
                        </UiSpoilerCover>
                    </section>

                    <!-- Key moments (RECAP · CLIPS): official clips of this title, behind the same cover and reveal as the synopsis. -->
                    <section v-if="!isUpcoming && ownMoments.length > 0" class="flex flex-col gap-3" aria-labelledby="moments-heading" data-testid="moments-section">
                        <div class="flex items-baseline gap-2">
                            <h2 id="moments-heading" class="type-display text-[1.375rem] leading-none text-fg desktop:text-[1.625rem]">{{ $t('recap.clips.heading') }}</h2>
                            <span class="text-meta text-fg-muted">{{ $t('recap.clips.count', { n: ownMoments.length }, ownMoments.length) }}</span>
                        </div>
                        <UiSpoilerCover :covered="isCovered(title.slug)" :body="coverBody" data-testid="moments-cover" @reveal="reveal(title.slug)">
                            <TitleClipList v-model:active-key="activeMoment" :items="ownMoments" :label="$t('recap.clips.listLabel', { title: shortName })" />
                        </UiSpoilerCover>
                    </section>

                    <!-- Locations (DsG3b / w6tAG): after the summary on mobile and tablet; in the aside on desktop. -->
                    <LocationsBlock v-if="!isDesktopLayout" :slug="title.slug" />

                    <!--
                        Cast: shown for watched titles and the "Hier ben je" title. For a later
                        unwatched title it is not rendered until the synopsis cover is revealed
                        (one reveal for both); without a synopsis the cast gets its own cover.
                    -->
                    <section v-if="credits?.cast.length && (castVisible || !title.overview)" class="flex flex-col gap-2" aria-labelledby="cast-heading" data-testid="cast-section">
                        <h2 id="cast-heading" class="type-display text-[1.375rem] leading-none text-fg desktop:text-[1.625rem]">{{ $t('titlePage.cast.heading') }}</h2>
                        <UiSpoilerCover :covered="!castVisible" :body="coverBody" data-testid="cast-cover" @reveal="reveal(title.slug)">
                            <!-- Photos and roles (TitleCastList); the plain name line stays for an older cached response. -->
                            <div v-if="credits.people?.length" data-testid="title-cast">
                                <TitleCastList :people="credits.people" :detail="castListDetail" :label="$t('titlePage.cast.heading')" />
                            </div>
                            <p v-else class="text-ui text-fg-2 desktop:text-base" data-testid="title-cast">{{ credits.cast.join(', ') }}</p>
                        </UiSpoilerCover>
                    </section>

                    <!-- Not watched yet: reviews after the synopsis, so the page still opens on the story. -->
                    <TitleReviews v-if="reviewsPlacement === 'bottom'" :slug="title.slug" :title="shortName" />

                    <TitleRelatedTitles :titles="related" />

                    <TitleFacts class="desktop:hidden" :facts="facts" />

                    <!-- Hunt slot after everything else, so nothing moves. -->
                    <EasterEggsCollectibleSlot area="title" spot="page_end" class="ms-auto" />
                </div>

                <aside class="relative hidden flex-col gap-6 pt-2 desktop:flex" :aria-label="$t('titlePage.facts.label')">
                    <!-- Hunt slot in the free strip beside the poster, above the facts (out of the flow). -->
                    <EasterEggsCollectibleSlot area="title" spot="facts_heading" class="absolute end-0 top-2" />
                    <div class="w-55" :style="posterStyle(title.slug)">
                        <UiPoster :src="title.poster_url" :alt="title.title" size="fill" eager />
                    </div>
                    <TitleFacts :facts="facts" />
                    <!-- Locations (u9ipde): under the facts on desktop. -->
                    <LocationsBlock v-if="isDesktopLayout" :slug="title.slug" />
                </aside>
            </div>

            <TitleRecapSheet v-model:open="recapOpen" :slug="title.slug" />
            <PlanJumpInSheet v-if="showJumpIn || jumpInOpen" v-model:open="jumpInOpen" :slug="title.slug" @jumped="recapOpen = true" />
            <TitleTrailerSheet
                v-model:open="trailerOpen"
                :title="title.title"
                :tmdb-id="title.tmdb_id"
                :type="title.type"
                :backdrop="backdrop"
                :fallback-url="title.trailer_url"
            />
            <TitleTicketsSheet v-if="isUpcoming" v-model:open="ticketsOpen" :title="title.title" :release-date="title.release_date" />
        </template>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, CalendarPlus, ChevronRight, CircleCheck, EyeOff, History, Play, Route, Ticket, WifiOff } from 'lucide-vue-next'
import {
    buildPrerequisiteIndex,
    canShowTitleBackdrop,
    castDetail,
    daysUntil,
    hasVisibleRetcon,
    isInMode,
    isRetconVisible,
    parseIsoDate,
    phasePosition,
    planChain,
    readinessCount,
    relatedTitles,
    seasonsOf,
    selectHereSlug,
    shortTitle,
    sortTitles,
} from '#shared/catalog'
import type { AnyTitle, CreditScenes, PhaseLabel } from '#shared/schemas'
import type { TitleCredits } from '~/composables/useTMDB'
import LocationsBlock from '~/components/location/LocationsBlock.vue'
import { contextSummaries, retcons } from '~/data/catalog'
import { isLocationChipReturn, readLocationChipReturn } from '~/utils/locationChips'
import { getSessionStorage } from '~/utils/timelinePosition'

definePageMeta({
    layoutWidth: 'full',
    // Back from a location screen opened by a chip here: LocationsBlock restores the scroll and the focus.
    scrollToTop: (to, from) => !isLocationChipReturn(readLocationChipReturn(getSessionStorage()), String(to.params.slug ?? ''), from.path),
})

const prerequisiteIndex = buildPrerequisiteIndex(contextSummaries)

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const catalog = useCatalogStore()
const { posterStyle } = useSharedPoster()
const settings = useSettingsStore()
const progress = useProgressStore()
const toast = useToast()
const { online } = useOnlineStatus()
const { formatRuntime, formatDate, formatReleaseDate } = useFormat()
const { isCovered, reveal, conceal, isRevealed } = useSpoilerFilter()
const { fetchCredits } = useTMDB()
/** The Locations block sits in the aside from 1200 px (desktop), else after the summary. */
const { width: viewportWidth } = useViewport()
const isDesktopLayout = computed(() => viewportWidth.value >= 1200)

const slug = computed(() => String(route.params.slug ?? ''))
const title = computed<AnyTitle | undefined>(() => catalog.title(slug.value) ?? catalog.multiverse.find(entry => entry.slug === slug.value))

useHead({ title: () => title.value?.title ?? t('titlePage.error.notFoundTitle') })

const recapOpen = ref(false)
const trailerOpen = ref(false)
const ticketsOpen = ref(false)
const jumpInOpen = ref(false)

watch(slug, () => {
    recapOpen.value = false
    trailerOpen.value = false
    ticketsOpen.value = false
    jumpInOpen.value = false
})

const status = computed(() => progress.statusOf(slug.value))
const isUpcoming = computed(() => title.value?.release_status !== 'released')
const keyMoments = useKeyMoments()
const ownMoments = computed(() => (title.value ? keyMoments.forTitle(title.value.slug) : []))
const activeMoment = ref<string | null>(null)
watch(() => title.value?.slug, () => {
    activeMoment.value = null
})
/** Trailer and watch links sit next to the buttons on desktop while the title is still open. */
const linksInline = computed(() => !isUpcoming.value && status.value !== 'watched')

/** The active mode in release order; titles outside the mode fall back to "Alles". */
const ordered = computed(() => {
    const inMode = catalog.forMode(settings.mode)
    const source = inMode.some(entry => entry.slug === slug.value) ? inMode : catalog.titles
    return sortTitles(source, 'release')
})

const watchedSet = computed(() => {
    const set = new Set<string>()
    for (const [key, value] of progress.statusMap) if (value === 'watched') set.add(key)
    return set
})

const phaseName = (phase: PhaseLabel | null) => (phase ? t(phaseLabelKey(phase)) : '')

const meta = computed(() => {
    const entry = title.value
    if (!entry) return ''
    const type = t(typeLabelKey(entry.type))
    if (entry.series_key) {
        return [type, t('titlePage.seasons', seasons.value.length), entry.streaming_platform].filter(Boolean).join(' · ')
    }
    if (isUpcoming.value) return [type, phaseName(entry.phase)].filter(Boolean).join(' · ')
    return [entry.release_date.slice(0, 4), formatRuntime(entry.runtime_minutes), type, phaseName(entry.phase)].filter(Boolean).join(' · ')
})

const positionLabel = computed(() => {
    if (!title.value || isUpcoming.value || status.value === 'watched') return null
    const position = phasePosition(title.value.slug, ordered.value)
    if (!position) return null
    return t(position.allMovies ? 'titlePage.position.movie' : 'titlePage.position.title', {
        phase: phaseName(position.phase),
        index: position.index,
        total: position.total,
    })
})

const seasons = computed(() => {
    return seasonsOf(catalog.titles, title.value?.series_key)
        .map(entry => ({ slug: entry.slug, season_number: entry.season_number as number }))
})

const credits = ref<TitleCredits | null>(null)
watch(title, async (entry) => {
    credits.value = null
    if (!entry) return
    const current = entry.slug
    const result = await fetchCredits({ tmdb_id: entry.tmdb_id, type: entry.type, season_number: entry.season_number })
    if (title.value?.slug === current) credits.value = result
}, { immediate: true })

const seasonMeta = computed(() => {
    const entry = title.value
    if (!entry) return ''
    const parts: string[] = []
    if (credits.value?.episodeCount) parts.push(t('titlePage.season.episodes', credits.value.episodeCount))
    if (entry.runtime_minutes) parts.push(t('titlePage.season.hours', { h: Math.round(entry.runtime_minutes / 60) }))
    if (entry.phase) parts.push(phaseName(entry.phase))
    return parts.join(' · ')
})

const watchedOn = computed(() => {
    const at = progress.entries[slug.value]?.at
    return at ? formatDate(at, { day: 'numeric', month: 'long' }) : null
})

const nextTitle = computed(() => {
    const next = selectHereSlug(ordered.value, progress.watchStatusOf, slug.value)
    const entry = next ? catalog.title(next) : undefined
    return entry ? { slug: entry.slug, title: entry.title } : null
})

/** Reviews only for released titles; their position depends on the watch status. */
const reviewsPlacement = computed<'top' | 'bottom' | null>(() => {
    if (!title.value || isUpcoming.value) return null
    return status.value === 'watched' ? 'top' : 'bottom'
})

const retconVisible = computed(() => (title.value ? isRetconVisible(title.value, watchedSet.value) : false))
/** The "Later aangepast" card: its own note or a link where both titles are watched. */
const retconCardVisible = computed(() => (title.value ? hasVisibleRetcon(title.value, retcons, watchedSet.value) : false))
/** "Zelfde personages": with the spoiler filter on, never a later unwatched title (no character returns revealed). */
const related = computed(() => (title.value
    ? relatedTitles(title.value, catalog.titles, 4, {
        spoilerFilterOn: settings.spoilerFilter,
        watched: watchedSet.value,
        hereSlug: hereSlug.value,
    })
    : []))

/** Released titles before this one that are neither watched nor skipped (spoiler cover copy). */
const earlierOpen = computed(() => {
    const index = ordered.value.findIndex(entry => entry.slug === slug.value)
    if (index <= 0) return 0
    return ordered.value.slice(0, index).filter((entry) => {
        if (entry.release_status !== 'released') return false
        const value = progress.watchStatusOf(entry.slug)
        return value !== 'watched' && value !== 'skipped'
    }).length
})

/** "Hier ben je": the next-up title in the active mode (from the jump-in anchor, if any). */
const hereSlug = useHereSlug()
const castVisible = useCastVisible(slug)
/** Roles stay hidden on the "Hier ben je" title until it is watched or revealed (castDetail). */
const castListDetail = computed(() => castDetail({
    spoilerFilterOn: settings.spoilerFilter,
    watched: progress.statusOf(slug.value) === 'watched',
    isHere: hereSlug.value === slug.value,
    revealed: isRevealed(slug.value),
}) === 'names' ? 'names' : 'full')

/** Release day: the key-art backdrop waits until the user reaches the title's phase (as on home). */
const backdrop = computed(() => {
    const entry = title.value
    if (!entry?.backdrop_url) return null
    const here = hereSlug.value ? catalog.title(hereSlug.value) ?? null : null
    return canShowTitleBackdrop(entry, here, new Date()) ? entry.backdrop_url : null
})

const coverBody = computed(() => (earlierOpen.value > 0
    ? t('titlePage.synopsis.coverEarlier', earlierOpen.value)
    : t('titlePage.synopsis.coverTitle', { title: title.value?.title ?? '' })))

// Recap row: "Jouw verhaal · 2 gemist · 3 min" when the story tab is on (also for guests, who get a
// sign-in prompt there), "Per titel · 13 recaps · 6 min" otherwise.
const { items: recapItems, storyPreview, minutesFor, rowVisible } = useRecap(slug)
const aiRecaps = useAiRecapsAvailable()
onMounted(() => void aiRecaps.check())

// Deep link (?recap=1) opens the sheet directly, also for a title without a recap (empty state).
onMounted(() => {
    if (route.query.recap !== undefined) recapOpen.value = true
})
const deferredToast = useDeferredToast()
watch(recapOpen, (open) => {
    // "Undo" after "Direct instappen" waits for this sheet to close (useDeferredToast).
    if (!open) deferredToast.flush()
    if (!open && route.query.recap !== undefined) {
        const { recap: _recap, ...query } = route.query
        void router.replace({ query })
    }
})
const recapSub = computed(() => {
    const preview = storyPreview.value
    if (aiRecaps.available.value === true && preview.hasStory) {
        return preview.missed > 0
            ? t('titlePage.recapRow.story', { n: preview.missed, min: preview.minutes })
            : t('titlePage.recapRow.refresher', { min: preview.minutes })
    }
    const shown = recapItems.value.filter(item => item.summary)
    return t('titlePage.recapRow.perTitle', { n: shown.length, min: minutesFor(shown) }, shown.length)
})

// Upcoming titles.
const shortName = computed(() => shortTitle(title.value?.title ?? ''))
const daysToRelease = computed(() => (title.value ? Math.max(0, daysUntil(title.value.release_date, new Date())) : 0))
const releaseDateLabel = computed(() => (title.value ? formatReleaseDate(parseIsoDate(title.value.release_date)) : ''))
const readiness = computed(() => readinessCount(slug.value, prerequisiteIndex, watchedSet.value))
/** "Bekijk de N titels" on an upcoming title leads to the plan flow. */
const planLink = computed(() => ({ path: '/plan/new', query: { target: slug.value } }))

/** Prerequisites (recursive) not watched yet; drives the jump-in row. */
const openPrerequisites = computed(() => planChain(slug.value, prerequisiteIndex, 'all', { watched: watchedSet.value }))
const showJumpIn = computed(() => Boolean(catalog.title(slug.value)) && !isUpcoming.value && status.value !== 'watched' && openPrerequisites.value.length > 0)
const calendarUrl = computed(() => (title.value ? googleCalendarUrl(title.value.title, title.value.release_date) : ''))

/** "2 scènes", "1 scène · aflevering 6" or "Geen, wel een extraatje": never what happens. */
function creditScenesLabel({ scenes, extra, episodes }: CreditScenes): string {
    if (scenes === 0) return t(extra ? 'titlePage.creditScenes.extraOnly' : 'titlePage.creditScenes.none')
    const count = t('titlePage.creditScenes.count', { n: scenes }, scenes)
    if (!episodes) return count
    const list = new Intl.ListFormat(locale.value, { style: 'long', type: 'conjunction' }).format(episodes.map(String))
    return `${count} · ${t('titlePage.creditScenes.episodes', { list }, episodes.length)}`
}

const facts = computed(() => {
    const entry = title.value
    if (!entry) return []
    const result: Array<{ key: string, label: string, value: string, desktopOnly?: boolean }> = []
    const directors = credits.value?.directors ?? []
    if (directors.length > 0) {
        const value = directors.length === 2 ? t('titlePage.facts.and', { a: directors[0], b: directors[1] }) : directors[0]!
        result.push({ key: 'director', label: t('titlePage.facts.director'), value })
    }
    const setIn = entry.story_year === 'Onbekend' ? t('titlePage.facts.unknown') : entry.story_year.replace(/(\d)-(\d)/g, '$1–$2')
    result.push({ key: 'setIn', label: t('titlePage.facts.setIn'), value: setIn })
    result.push({
        key: 'importance',
        label: t('titlePage.facts.importance'),
        value: isInMode(entry, 'in_depth') ? t('titlePage.facts.mainStory') : t('titlePage.facts.everything'),
    })
    if (settings.creditScenes && entry.credit_scenes) {
        result.push({ key: 'creditScenes', label: t('titlePage.facts.creditScenes'), value: creditScenesLabel(entry.credit_scenes) })
    }
    const watchValue = isUpcoming.value && entry.type === 'movie' ? t('titlePage.facts.cinema') : entry.streaming_platform
    if (watchValue) result.push({ key: 'watch', label: t('titlePage.facts.watch'), value: watchValue, desktopOnly: true })
    return result
})

/** Optimistic status change with a 4 s undo toast (same pattern as the timeline). */
function setStatus(next: TitleStatus) {
    const entry = title.value
    if (!entry) return
    const change = progress.setStatus(entry.slug, next)
    if (change.previous === change.next) return
    const name = entry.title
    const messages: Record<TitleStatus, string> = {
        watched: t('timeline.toast.watched', { title: name }),
        queued: t('titlePage.toast.queued', { title: name }),
        skipped: t('titlePage.toast.skipped', { title: name }),
        open: change.previous === 'queued'
            ? t('titlePage.toast.unqueued', { title: name })
            : change.previous === 'skipped'
                ? t('titlePage.toast.unskipped', { title: name })
                : t('timeline.toast.unwatched', { title: name }),
    }
    toast.show({
        message: messages[next],
        tone: next === 'watched' ? 'success' : 'neutral',
        icon: next === 'watched' ? CircleCheck : undefined,
        onUndo: () => {
            progress.setStatus(change.slug, change.previous)
        },
    })
}

function goBack() {
    if (window.history.state?.back) router.back()
    else void navigateTo('/timeline')
}

function retry() {
    window.location.reload()
}
</script>
