<template>
    <!-- 3D view of the same timeline (LRGUI / nPwc3): same titles, order and filters. -->
    <TimelineUniverse
        v-if="view3d.timelineView === '3d'"
        :items="items"
        :groups="jumpGroups"
        :here-slug="hereSlug"
        @toggle="toggleWatched"
    />
    <div v-else class="desktop:grid desktop:grid-cols-[18.75rem_minmax(0,1fr)] desktop:gap-16 desktop:pt-10" data-testid="timeline">
        <!-- Desktop: filters in the rail (UrceJ). -->
        <TimelineFilterRail
            class="hidden desktop:flex"
            :watched="summary.watched"
            :total="summary.total"
            :hours="remaining.hours"
            :loading="loading"
            :order="settings.order"
            :mode="settings.mode"
            :filters="filters"
            :type-counts="typeCounts"
            :mode-counts="modeCounts"
            :sagas="sagas"
            :jump-groups="settings.order === 'release' ? jumpGroups : []"
            :current-key="herePhaseKey"
            @update:order="setOrder"
            @update:mode="setMode"
            @update:filters="setFilters"
            @jump="jumpTo"
        >
            <template #view>
                <TimelineViewToggle block />
            </template>
        </TimelineFilterRail>

        <div class="min-w-0">
            <!-- Mobile (w6jgO) and tablet (VJxpe): title, progress, order + filter. -->
            <header class="-mx-gutter-m flex flex-col gap-3.5 border-b border-border px-5 pb-4 tablet:-mx-gutter-d tablet:gap-4 tablet:px-gutter-d tablet:pt-6 tablet:pb-5 desktop:hidden">
                <div class="flex h-16 items-center justify-between gap-2 tablet:h-auto">
                    <h1 class="type-display text-title leading-none text-fg">{{ $t('timeline.title') }}</h1>
                    <div class="flex items-center gap-1 tablet:gap-5">
                        <TimelineViewToggle />
                        <UiIconButton class="-me-3 tablet:hidden" to="/search" :label="$t('nav.search')" :icon="Search" />
                        <TimelineProgress
                            class="hidden tablet:block"
                            :watched="summary.watched"
                            :total="summary.total"
                            :hours="remaining.hours"
                            :loading="loading"
                            variant="inline"
                        />
                    </div>
                </div>
                <div class="relative tablet:hidden">
                    <TimelineProgress
                        :watched="summary.watched"
                        :total="summary.total"
                        :hours="remaining.hours"
                        :loading="loading"
                    />
                    <!-- Hunt slot in the free end of the progress row (out of the flow). -->
                    <EasterEggsCollectibleSlot area="timeline_list" spot="progress_header" class="absolute end-0 top-1/2 -translate-y-1/2" />
                </div>
                <UiProgressBar
                    class="hidden tablet:flex"
                    :value="loading ? 0 : summary.watched"
                    :max="Math.max(summary.total, 1)"
                    :label="$t('timeline.progress.label')"
                />
                <div class="flex items-center gap-2.5 tablet:justify-between tablet:gap-3">
                    <UiSegmentedControl
                        class="flex-1 tablet:w-80 tablet:flex-none"
                        :model-value="settings.order"
                        :options="orderOptions"
                        :label="$t('timeline.order.label')"
                        data-testid="order-control"
                        @update:model-value="setOrder($event as SortOrder)"
                    />
                    <button
                        type="button"
                        :aria-expanded="sheetOpen"
                        :class="[
                            'inline-flex h-12.5 shrink-0 items-center gap-1.5 rounded-control border px-3.5 text-sm font-semibold transition-colors duration-150',
                            filterCount > 0 ? 'border-accent bg-accent-soft text-accent' : 'border-transparent bg-surface-2 text-fg hover:bg-surface-hover',
                        ]"
                        data-testid="filter-open"
                        @click="sheetOpen = true"
                    >
                        <SlidersHorizontal class="size-4" aria-hidden="true" />
                        {{ filterCount > 0 ? $t('timeline.filter.openCount', { n: filterCount }) : $t('timeline.filter.open') }}
                    </button>
                </div>
                <ul v-if="activeChips.length > 0" class="-my-1.5 flex flex-wrap gap-x-2" :aria-label="$t('timeline.filter.active')">
                    <li v-for="chip in activeChips" :key="`${chip.key}-${chip.value}`">
                        <button
                            type="button"
                            class="group inline-flex min-h-11 items-center"
                            :aria-label="$t('timeline.filter.remove', { label: chip.label })"
                            @click="removeFilter(chip)"
                        >
                            <span class="inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 ps-3 pe-2 text-meta font-medium text-fg group-hover:bg-surface-hover">
                                {{ chip.label }}
                                <X class="size-3.5 text-fg-2" aria-hidden="true" />
                            </span>
                        </button>
                    </li>
                </ul>
            </header>

            <!-- Offline (V3eUC) wins over the guest bar (h51uD). -->
            <div v-if="!online || showGuestBar" class="pt-3 desktop:pt-0 desktop:pb-4">
                <UiInfoBar v-if="!online" :icon="WifiOff" data-testid="offline-banner">
                    {{ $t('timeline.offline') }}
                </UiInfoBar>
                <UiInfoBar
                    v-else
                    :icon="CloudOff"
                    :action-label="$t('timeline.guest.login')"
                    action-to="/login"
                    dismissible
                    data-testid="guest-bar"
                    @dismiss="settings.dismissGuestBar(progress.ticks)"
                >
                    {{ $t('timeline.guest.body') }}
                </UiInfoBar>
            </div>

            <!-- Loading (HwuDK / NrJ3X). -->
            <div v-if="loading" class="pt-2 pb-7 tablet:pt-2 desktop:pt-0" role="status" :aria-label="$t('timeline.loading')" data-testid="timeline-loading">
                <UiSkeleton class="mb-3 h-5.5 w-40" />
                <UiSkeleton v-for="n in 8" :key="n" variant="row" />
            </div>

            <template v-else>
                <!-- No results (GBuB5 / oL06g). -->
                <Transition name="lg-fade">
                    <UiEmptyState
                        v-if="isEmpty"
                        :title="filterCount > 0 ? emptyTitle : $t('timeline.empty.mode')"
                        :body="filterCount > 0 ? $t('timeline.empty.body') : undefined"
                        data-testid="timeline-empty"
                    >
                        <template v-if="filterCount > 0" #action>
                            <UiButton variant="secondary" @click="clearFilters">{{ $t('timeline.filter.clear') }}</UiButton>
                        </template>
                    </UiEmptyState>
                </Transition>

                <!-- The lists stay mounted when empty, so a row that comes back grows in. -->
                <!-- Chronological (sezDc): one list in story order with the in-universe year. -->
                <div v-if="settings.order === 'story'" v-show="!isEmpty" class="-ms-1 pt-2 pb-7 tablet:ms-0 desktop:pt-0" data-testid="timeline-list">
                    <p class="ps-1 pb-2 text-meta text-fg-muted tablet:ps-0">{{ $t('timeline.order.storyCaption') }}</p>
                    <TransitionGroup tag="ol" :css="false" v-bind="listMotion">
                        <TimelineTitleRow
                            v-for="entry in items"
                            :key="entry.title.slug"
                            :title="entry.title"
                            :status="entry.status"
                            :meta="entry.meta"
                            :season="entry.season"
                            :here="entry.here"
                            :missed="entry.missed"
                            :retcon="entry.retcon"
                            :here-label="$t('timeline.here.labelStory')"
                            :line="entry.line"
                            @toggle="toggleWatched(entry.title)"
                        />
                    </TransitionGroup>
                </div>

                <!-- Release order (w6jgO / UrceJ): grouped per phase. -->
                <div v-else v-show="!isEmpty" class="-ms-1 pt-2 pb-7 tablet:ms-0 desktop:pt-0" data-testid="timeline-list">
                    <section
                        v-for="group in groups"
                        :key="group.key"
                        :aria-labelledby="`phase-heading-${group.key}`"
                        class="desktop:not-first:pt-6"
                    >
                        <TimelinePhaseHeader
                            :phase-key="group.key"
                            :label="group.label"
                            :saga="group.saga"
                            :watched="group.watched"
                            :total="group.total"
                        />
                        <TransitionGroup tag="ol" :css="false" v-bind="listMotion">
                            <TimelineTitleRow
                                v-for="entry in group.items"
                                :key="entry.title.slug"
                                :title="entry.title"
                                :status="entry.status"
                                :meta="entry.meta"
                                :season="entry.season"
                                :here="entry.here"
                                :missed="entry.missed"
                                :retcon="entry.retcon"
                                :here-label="$t('timeline.here.label')"
                                :line="entry.line"
                                @toggle="toggleWatched(entry.title)"
                            />
                        </TransitionGroup>
                    </section>
                </div>

                <!-- A character or team filter hid later titles: no count, a count would tell how often someone returns. -->
                <p v-if="peopleHidden" class="flex items-center gap-2 ps-1 pb-7 text-sm text-fg-muted tablet:ps-0" data-testid="timeline-people-hidden">
                    <EyeOff class="size-4 shrink-0" aria-hidden="true" />
                    {{ $t('timeline.filter.laterHidden') }}
                </p>
            </template>

            <!-- Hunt slot after the list, so nothing moves (also there while the list loads, so the item never jumps). -->
            <EasterEggsCollectibleSlot area="timeline_list" spot="list_end" class="ms-auto mb-7" />
        </div>

        <TimelineFilterSheet
            v-model:open="sheetOpen"
            :filters="filters"
            :mode="settings.mode"
            @apply="applySheet"
        />
    </div>
</template>

<script setup lang="ts">
import { CloudOff, EyeOff, Search, SlidersHorizontal, WifiOff, X } from 'lucide-vue-next'
import type { ExperienceMode, SortOrder, TimelineFilters } from '#shared/catalog'
import { getSessionStorage, readTimelinePosition, writeTimelinePosition } from '~/utils/timelinePosition'

const { t } = useI18n()
useHead({ title: () => t('timeline.title') })

const settings = useSettingsStore()
const progress = useProgressStore()
const view3d = useView3dStore()
view3d.ensureHydrated()
const { online } = useOnlineStatus()

const {
    filters,
    summary,
    remaining,
    loading,
    typeCounts,
    modeCounts,
    sagas,
    hereSlug,
    herePhaseKey,
    items,
    groups,
    jumpGroups,
    filterCount,
    activeChips,
    isEmpty,
    emptyTitle,
    peopleHidden,
    setFilters,
    removeFilter,
    clearFilters,
    setMode,
    setOrder,
    toggleWatched,
} = useTimeline()

const sheetOpen = ref(false)

// The list keeps its scroll position per browser tab (utils/timelinePosition.ts):
// back from a title, via the tab bar and after a reload. The router leaves the
// scroll alone here (scrollToTop: false); it is restored on mount, before the
// screen transition captures the new page, so a poster morph lands on its row.
definePageMeta({ scrollToTop: false })
const sessionStore = getSessionStorage()
const router = useRouter()
// The list may still be growing (rows, images) when it mounts: keep applying
// the position while the page grows, for at most a second, unless the user
// scrolls first.
let stopRestore: (() => void) | undefined
function restoreListScroll() {
    stopRestore?.()
    if (view3d.timelineView !== 'list' || loading.value) return
    const target = readTimelinePosition(sessionStore).listScroll
    const apply = () => window.scrollTo({ top: target, behavior: 'instant' })
    apply()
    if (Math.abs(window.scrollY - target) <= 2) return
    const observer = new ResizeObserver(() => {
        apply()
        if (Math.abs(window.scrollY - target) <= 2) stopRestore?.()
    })
    const timer = setTimeout(() => stopRestore?.(), 1000)
    const userScroll = () => stopRestore?.()
    stopRestore = () => {
        observer.disconnect()
        clearTimeout(timer)
        window.removeEventListener('wheel', userScroll)
        window.removeEventListener('touchstart', userScroll)
        stopRestore = undefined
    }
    observer.observe(document.body)
    window.addEventListener('wheel', userScroll, { passive: true, once: true })
    window.addEventListener('touchstart', userScroll, { passive: true, once: true })
}
let scrollFrame = 0
function rememberListScroll() {
    // While leaving, the next page already renders and clamps the scroll: not ours.
    if (view3d.timelineView !== 'list' || loading.value || router.currentRoute.value.path !== '/timeline') return
    cancelAnimationFrame(scrollFrame)
    scrollFrame = requestAnimationFrame(() => writeTimelinePosition(sessionStore, { listScroll: window.scrollY }))
}
onMounted(() => {
    restoreListScroll()
    window.addEventListener('scroll', rememberListScroll, { passive: true })
})
onBeforeUnmount(() => {
    stopRestore?.()
    cancelAnimationFrame(scrollFrame)
    window.removeEventListener('scroll', rememberListScroll)
})
watch(loading, () => nextTick(restoreListScroll))
watch(() => view3d.timelineView, () => nextTick(restoreListScroll))

// 2D list motion: a single row that appears or disappears (a tick under a
// "not watched" filter) animates; filter, mode and order changes never do.
const { hooks: listMotion, suppress: suppressListMotion } = useListMotion()
watch([filters, () => settings.mode, () => settings.order], suppressListMotion, { deep: true })

const orderOptions = computed(() => [
    { value: 'release', label: t('timeline.order.release') },
    { value: 'story', label: t('timeline.order.story') },
])

const showGuestBar = computed(() => progress.isGuest && settings.isGuestBarVisible(progress.ticks))

function applySheet(value: { mode: ExperienceMode, filters: TimelineFilters }) {
    setMode(value.mode)
    setFilters(value.filters)
}

function jumpTo(key: string) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        || document.documentElement.dataset.reducedMotion === 'true'
    document.getElementById(`phase-${key}`)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    document.getElementById(`phase-heading-${key}`)?.focus({ preventScroll: true })
}
</script>
