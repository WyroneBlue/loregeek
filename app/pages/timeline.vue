<template>
    <!-- The layout wraps pages in pt-16 (navbar) and pb-20 on mobile (bottom
         nav), so a full-height 3D view has to subtract those or its bottom
         overlay controls end up below the fold. -->
    <div
        ref="timelineContainer"
        :class="is3DView ? 'h-[calc(100dvh-4rem-5rem)] md:h-[calc(100dvh-4rem)] flex flex-col overflow-hidden' : ''"
    >
        <!-- Compact top bar for 3D views -->
        <div v-if="is3DView" class="shrink-0 flex items-center justify-between px-3 sm:px-4 h-12 bg-black/80 backdrop-blur-md border-b border-white/[0.06] z-40 relative">
            <div class="flex items-center gap-3">
                <div class="flex items-center gap-1.5 bg-white/[0.06] rounded-lg p-0.5">
                    <button
                        v-for="v in (['list', 'universe', 'planet'] as const)"
                        :key="v"
                        :class="[
                            'px-3 py-1 rounded-md text-xs font-medium transition-all duration-200',
                            viewMode === v
                                ? 'bg-white/[0.12] text-white shadow-sm'
                                : 'text-white/40 hover:text-white/70'
                        ]"
                        @click="onViewModeChange(v)"
                    >
                        {{ v === 'list' ? 'List' : v === 'universe' ? 'Galaxy' : 'Worlds' }}
                    </button>
                </div>
                <div class="hidden sm:flex items-center gap-2 text-[11px] text-white/30">
                    <span>{{ progressPercent }}%</span>
                    <span class="w-px h-3 bg-white/10" />
                    <span v-if="nextUpTitle">Next: {{ nextUpTitle.title }}</span>
                </div>
            </div>
            <div class="flex items-center gap-2">
                <select
                    :value="sortBy"
                    class="bg-white/[0.06] border border-white/[0.06] rounded-md text-xs text-white/60 px-2 py-1 appearance-none cursor-pointer hover:bg-white/[0.1] transition-colors"
                    @change="sortBy = ($event.target as HTMLSelectElement).value as any"
                >
                    <option value="phase" class="bg-neutral-900">Phase</option>
                    <option value="chronological" class="bg-neutral-900">Release</option>
                    <option value="story" class="bg-neutral-900">Story</option>
                </select>
            </div>
        </div>

        <!-- List view: full scrollable page with backgrounds, hero, toolbar -->
        <template v-if="viewMode === 'list' && !focusMode">
            <TimelineParticleBackground :active-phase="scrollPhase" />
            <TimelinePhaseBackground :active-phase="scrollPhase" />

            <TimelineProgress
                :percent="progressPercent"
                :current-phase="currentPhase"
                :next-up="nextUpTitle"
            />

            <TimelineIntro
                :posters="introPosters"
                :title-count="titles.length"
                :phase-count="phases.length"
                :percent="progressPercent"
            />

            <div class="hidden sm:block sticky top-[7.5rem] z-30 py-4 px-4">
                <div class="flex flex-wrap items-center justify-center gap-2">
                    <TimelineModeSelector v-model="mode" :sort-by="sortBy" :view-mode="viewMode" @update:sort-by="sortBy = $event" @update:view-mode="onViewModeChange" />
                    <TimelineFilters
                        v-model:filters="activeFilters"
                        :titles="allTitles"
                        :filtered-count="filteredTitles.length"
                        :total-count="allTitles.length"
                    />
                </div>
            </div>
        </template>

        <!-- Mobile: floating controls FAB + bottom sheet -->
        <TimelineControlsSheet
            v-if="viewMode === 'list'"
            v-model="mode"
            v-model:filters="activeFilters"
            :sort-by="sortBy"
            :view-mode="viewMode"
            :titles="allTitles"
            :filtered-count="filteredTitles.length"
            :total-count="allTitles.length"
            @update:sort-by="sortBy = $event"
            @update:view-mode="onViewModeChange"
        />

        <!-- Loading state -->
        <div v-if="loading" class="flex items-center justify-center py-24">
            <div class="w-6 h-6 border-2 border-white/20 border-t-white/60 rounded-full animate-spin" />
        </div>

        <!-- Empty state -->
        <div v-else-if="titles.length === 0" class="text-center py-24 px-6">
            <p class="text-white/30 text-sm">{{ $t('timeline.noTitles') }}</p>
        </div>

        <Transition v-if="!loading && titles.length > 0" name="view-fade" mode="out-in">
        <!-- Universe 3D View — fullscreen -->
        <div v-if="viewMode === 'universe'" key="universe" class="relative flex-1 min-h-0">
            <TimelineUniverse
                :titles="sortBy === 'story' ? storyTitles : sortBy === 'phase' ? phaseSortedTitles : chronologicalTitles"
                :progress-map="progressMap"
                :active-phase="scrollPhase"
                :fullscreen="true"
                @mark-watched="handleMarkWatched"
                @mark-skipped="handleMarkSkipped"
            />
        </div>

        <!-- Planet View (3D Solar System) — fullscreen -->
        <div v-else-if="viewMode === 'planet'" key="planet" class="relative flex-1 min-h-0">
            <TimelinePlanetView
                :titles="chronologicalTitles"
                :progress-map="progressMap"
                :fullscreen="true"
                @mark-watched="handleMarkWatched"
                @mark-skipped="handleMarkSkipped"
            />
        </div>

        <!-- List View: Phase grouped -->
        <div v-else-if="sortBy === 'phase'" :key="'phase-' + filterKey" class="max-w-4xl mx-auto px-4 sm:px-6 pb-24">
            <template v-for="(phase, phaseIdx) in phases" :key="phase.number">
                <TimelinePhaseTransition
                    v-if="phaseIdx > 0 && settings.showPhaseLabels"
                    :from-phase="phases[phaseIdx - 1].number"
                    :to-phase="phase.number"
                />

                <TimelinePhaseHeader
                    v-if="settings.showPhaseLabels"
                    :phase="phase.number"
                    :saga="phase.saga"
                />

                <TimelineScrollPosition
                    v-if="nextUpTitle && firstTitleInPhase(phase.number)?.id === nextUpTitle.id"
                />

                <div class="space-y-3.5 mb-6">
                    <TimelineCard
                        v-for="title in phase.titles"
                        :key="title.id"
                        :title="title"
                        :status="getStatus(title.id)"
                        :can-show="isRevealed(title.id)"
                        :has-retcons="hasRetcon(title.id)"
                        @mark-watched="handleMarkWatched"
                        @mark-skipped="handleMarkSkipped"
                    />
                </div>
            </template>

            <TimelineScrollPosition v-if="!nextUpTitle && progressPercent > 0" />

            <div v-if="progressPercent === 100" class="text-center py-16">
                <div class="font-display text-3xl sm:text-4xl tracking-wider text-white mb-2">
                    {{ $t('timeline.journeyComplete') }}
                </div>
                <p class="text-white/40 text-sm">{{ $t('timeline.journeyCompleteDesc') }}</p>
            </div>
        </div>

        <!-- List View: Release order -->
        <div v-else-if="sortBy === 'chronological'" :key="'chrono-' + filterKey" class="max-w-4xl mx-auto px-4 sm:px-6 pb-24">
            <div class="space-y-3.5">
                <template v-for="(title, idx) in chronologicalTitles" :key="title.id">
                    <TimelineScrollPosition
                        v-if="nextUpTitle && title.id === nextUpTitle.id"
                    />
                    <TimelineCard
                        :title="title"
                        :status="getStatus(title.id)"
                        :can-show="isRevealed(title.id)"
                        :has-retcons="hasRetcon(title.id)"
                        @mark-watched="handleMarkWatched"
                        @mark-skipped="handleMarkSkipped"
                    />
                </template>
            </div>

            <TimelineScrollPosition v-if="!nextUpTitle && progressPercent > 0" />

            <div v-if="progressPercent === 100" class="text-center py-16">
                <div class="font-display text-3xl sm:text-4xl tracking-wider text-white mb-2">
                    {{ $t('timeline.journeyComplete') }}
                </div>
                <p class="text-white/40 text-sm">{{ $t('timeline.journeyCompleteDesc') }}</p>
            </div>
        </div>

        <!-- List View: Story chronological -->
        <div v-else :key="'story-' + filterKey" class="max-w-4xl mx-auto px-4 sm:px-6 pb-24">
            <div class="space-y-3.5">
                <template v-for="title in storyTitles" :key="title.id">
                    <TimelineScrollPosition
                        v-if="nextUpTitle && title.id === nextUpTitle.id"
                    />
                    <TimelineCard
                        :title="title"
                        :status="getStatus(title.id)"
                        :can-show="isRevealed(title.id)"
                        :has-retcons="hasRetcon(title.id)"
                        :show-story-year="true"
                        @mark-watched="handleMarkWatched"
                        @mark-skipped="handleMarkSkipped"
                    />
                </template>
            </div>

            <TimelineScrollPosition v-if="!nextUpTitle && progressPercent > 0" />

            <div v-if="progressPercent === 100" class="text-center py-16">
                <div class="font-display text-3xl sm:text-4xl tracking-wider text-white mb-2">
                    {{ $t('timeline.journeyComplete') }}
                </div>
                <p class="text-white/40 text-sm">{{ $t('timeline.journeyCompleteDesc') }}</p>
            </div>
        </div>
        </Transition>
    </div>
</template>

<script setup lang="ts">
definePageMeta({ ssr: false, layoutWidth: 'full' })

import type { Database } from '~/types/supabase'

type Title = Database['public']['Tables']['titles']['Row']
type ProgressStatus = 'queued' | 'watching' | 'watched' | 'skipped'

const { t } = useI18n()
const { settings } = useSettings()
const { playTransition } = useTransitionEffects()
const timelineContainer = ref<HTMLElement | null>(null)
const { focusMode, exitFocusMode } = useFocusMode()

interface Filters {
    franchises: Set<string>
    teams: Set<string>
    characters: Set<string>
    years: Set<string>
    types: Set<string>
    statuses: Set<string>
    canonLevels: Set<string>
    sagas: Set<string>
    releaseStatuses: Set<string>
}

const mode = ref<'simple' | 'in_depth' | 'extreme'>(
    (typeof localStorage !== 'undefined' && localStorage.getItem('ck:mode') as any) || 'in_depth'
)
const sortBy = ref<'phase' | 'chronological' | 'story'>(
    (typeof localStorage !== 'undefined' && localStorage.getItem('ck:sortBy') as any) || 'phase'
)
const viewMode = ref<'list' | 'universe' | 'planet'>(
    (typeof localStorage !== 'undefined' && localStorage.getItem('ck:viewMode') as any) || 'list'
)

const is3DView = computed(() => viewMode.value === 'universe' || viewMode.value === 'planet')

watch(mode, v => localStorage.setItem('ck:mode', v))
watch(sortBy, v => localStorage.setItem('ck:sortBy', v))
watch(viewMode, (v) => {
    localStorage.setItem('ck:viewMode', v)
    if (v === 'list') exitFocusMode()
})

function onViewModeChange(v: 'list' | 'universe' | 'planet') {
    const from = viewMode.value
    if (from === v) return
    const swap = () => { viewMode.value = v }

    if (from === 'list') {
        // Leaving the list: the cards crumble to dust (snap)
        const cards = Array.from(document.querySelectorAll<HTMLElement>('.timeline-card-item'))
        playTransition('snap-dissolve', { elements: cards, midpoint: swap })
    } else {
        // 3D <-> 3D and 3D -> list travel over the bifrost
        playTransition('bifrost', { midpoint: swap })
    }
}
const loading = ref(true)
const allTitles = ref<Title[]>([])
const progressMap = ref<Map<number, ProgressStatus>>(new Map())
const activeFilters = ref<Filters>({
    franchises: new Set(),
    teams: new Set(),
    characters: new Set(),
    years: new Set(),
    types: new Set(),
    statuses: new Set(),
    canonLevels: new Set(),
    sagas: new Set(),
    releaseStatuses: new Set(),
})

const filteredTitles = computed(() => {
    const f = activeFilters.value
    const hasFilters = f.franchises.size > 0 || f.teams.size > 0 || f.characters.size > 0 ||
        f.years.size > 0 || f.types.size > 0 || f.statuses.size > 0 ||
        f.canonLevels.size > 0 || f.sagas.size > 0 || f.releaseStatuses.size > 0

    if (!hasFilters) return allTitles.value

    return allTitles.value.filter((t: any) => {
        if (f.franchises.size > 0 && !f.franchises.has(t.franchise ?? '')) return false
        if (f.teams.size > 0 && !(t.teams ?? []).some((tm: string) => f.teams.has(tm))) return false
        if (f.characters.size > 0 && !(t.characters ?? []).some((c: string) => f.characters.has(c))) return false
        if (f.years.size > 0 && !f.years.has(t.release_date?.slice(0, 4) ?? '')) return false
        if (f.types.size > 0 && !f.types.has(t.type ?? '')) return false
        if (f.canonLevels.size > 0 && !f.canonLevels.has(t.canon_level ?? '')) return false
        if (f.sagas.size > 0 && !f.sagas.has(t.saga ?? '')) return false
        if (f.releaseStatuses.size > 0 && !f.releaseStatuses.has(t.release_status ?? '')) return false
        if (f.statuses.size > 0) {
            const status = progressMap.value.get(t.id) ?? 'none'
            if (!f.statuses.has(status)) return false
        }
        return true
    })
})

const titles = filteredTitles

const filterKey = computed(() => {
    const f = activeFilters.value
    const parts: string[] = []
    f.franchises.forEach(v => parts.push('f:' + v))
    f.teams.forEach(v => parts.push('t:' + v))
    f.characters.forEach(v => parts.push('c:' + v))
    f.years.forEach(v => parts.push('y:' + v))
    f.types.forEach(v => parts.push('tp:' + v))
    f.statuses.forEach(v => parts.push('s:' + v))
    f.canonLevels.forEach(v => parts.push('cl:' + v))
    f.sagas.forEach(v => parts.push('sg:' + v))
    f.releaseStatuses.forEach(v => parts.push('rs:' + v))
    return parts.sort().join('|') || 'none'
})

const retconTitleIds = ref<Set<number>>(new Set())
const scrollPhase = ref<number | null>(1)

const { getTitlesForMode } = useTitles()
const { getProgressForUser, markWatched, markSkipped } = useProgress()
const { awardWatchXP } = useXP()
const { checkAndAwardBadges } = useBadges()
const { checkUnlocks: checkArtifactUnlocks } = useArtifacts()
const { isRevealed: spoilerRevealed } = useSpoilerGuard()
const user = useSupabaseUser()
const client = useSupabaseClient<Database>()

const watchedIds = computed(() => {
    const ids = new Set<number>()
    for (const [id, status] of progressMap.value) {
        if (status === 'watched') ids.add(id)
    }
    return ids
})

function isRevealed(titleId: number) {
    return spoilerRevealed(titleId, watchedIds.value)
}

function getStatus(titleId: number): ProgressStatus | null {
    return progressMap.value.get(titleId) ?? null
}

function hasRetcon(titleId: number) {
    return retconTitleIds.value.has(titleId)
}

// Group titles by phase
const phases = computed(() => {
    const map = new Map<number, { number: number; saga: string; titles: Title[] }>()

    for (const title of titles.value) {
        const phaseMatch = title.phase?.match(/\d+/)
        const num = phaseMatch ? parseInt(phaseMatch[0]) : 0
        if (!map.has(num)) {
            let saga = ''
            if (num <= 3) saga = 'The Infinity Saga'
            else if (num <= 5) saga = 'The Multiverse Saga'
            else saga = 'The Secret Wars Saga'
            map.set(num, { number: num, saga, titles: [] })
        }
        map.get(num)!.titles.push(title)
    }

    return Array.from(map.values()).sort((a, b) => a.number - b.number)
})

const chronologicalTitles = computed(() => {
    return [...titles.value].sort((a, b) => (a.chronology_index ?? 0) - (b.chronology_index ?? 0))
})

const storyTitles = computed(() => {
    return [...titles.value].sort((a, b) => {
        const aOrder = 'story_order' in a ? (a as any).story_order : null
        const bOrder = 'story_order' in b ? (b as any).story_order : null
        return (aOrder ?? 999) - (bOrder ?? 999)
    })
})

const phaseSortedTitles = computed(() => {
    return phases.value.flatMap(p => p.titles)
})

const introPosters = computed(() => {
    return titles.value
        .slice(0, 24)
        .map(t => t.poster_url || null)
})

const progressPercent = computed(() => {
    if (titles.value.length === 0) return 0
    const watched = titles.value.filter(t => progressMap.value.get(t.id) === 'watched').length
    return Math.round((watched / titles.value.length) * 100)
})

const currentPhase = computed(() => {
    const next = nextUpTitle.value
    if (!next) return phases.value[phases.value.length - 1]?.number ?? null
    const match = next.phase?.match(/\d+/)
    return match ? parseInt(match[0]) : null
})

const nextUpTitle = computed(() => {
    const sorted = [...titles.value].sort((a, b) => (a.chronology_index ?? 0) - (b.chronology_index ?? 0))
    const doneIds = new Set<number>()
    for (const [id, status] of progressMap.value) {
        if (status === 'watched' || status === 'skipped') doneIds.add(id)
    }
    return sorted.find(t => !doneIds.has(t.id)) ?? null
})

function firstTitleInPhase(phaseNumber: number) {
    const phase = phases.value.find(p => p.number === phaseNumber)
    return phase?.titles[0] ?? null
}

async function loadData() {
    loading.value = true
    try {
        allTitles.value = await getTitlesForMode(mode.value)

        if (user.value) {
            const progress = await getProgressForUser()
            const map = new Map<number, ProgressStatus>()
            for (const p of progress) {
                map.set(p.title_id, p.status as ProgressStatus)
            }
            progressMap.value = map
        }

        try {
            const { data: retcons } = await client.from('retcons').select('affected_title_id')
            if (retcons) {
                retconTitleIds.value = new Set(retcons.map(r => r.affected_title_id))
            }
        } catch {
            // Retcons unavailable, non-critical
        }
    } catch (e) {
        console.error('Failed to load timeline data:', e)
    } finally {
        loading.value = false
    }
}

watch(mode, () => loadData())

let phaseObserver: IntersectionObserver | null = null

onMounted(() => {
    loadData()

    nextTick(() => {
        phaseObserver = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (entry.isIntersecting) {
                        const phase = parseInt((entry.target as HTMLElement).dataset.phase || '1')
                        if (!isNaN(phase)) scrollPhase.value = phase
                    }
                }
            },
            { rootMargin: '-30% 0px -50% 0px' }
        )
    })
})

watch([loading, phases], () => {
    nextTick(() => {
        if (!phaseObserver) return
        phaseObserver.disconnect()
        document.querySelectorAll('.phase-header-section').forEach((el) => {
            phaseObserver!.observe(el)
        })
    })
})

onUnmounted(() => {
    phaseObserver?.disconnect()
})

async function handleMarkWatched(titleId: number) {
    progressMap.value.set(titleId, 'watched')
    progressMap.value = new Map(progressMap.value)

    if (user.value) {
        try {
            await markWatched(titleId)
            const title = titles.value.find(t => t.id === titleId)
            if (title) {
                await awardWatchXP(titleId, title.type as 'movie' | 'series')
                await checkAndAwardBadges({
                    watchedCount: watchedIds.value.size,
                    totalCount: titles.value.length,
                })
                const slugs = new Set<string>()
                for (const [id, status] of progressMap.value) {
                    if (status === 'watched') {
                        const t = allTitles.value.find(t => t.id === id)
                        if (t) slugs.add(t.slug)
                    }
                }
                checkArtifactUnlocks(slugs)
            }
        } catch (e) {
            progressMap.value.delete(titleId)
            progressMap.value = new Map(progressMap.value)
            console.error('Failed to mark watched:', e)
        }
    }
}

async function handleMarkSkipped(titleId: number) {
    progressMap.value.set(titleId, 'skipped')
    progressMap.value = new Map(progressMap.value)

    if (user.value) {
        try {
            await markSkipped(titleId)
        } catch (e) {
            progressMap.value.delete(titleId)
            progressMap.value = new Map(progressMap.value)
            console.error('Failed to mark skipped:', e)
        }
    }
}
</script>

<style scoped>
/* Kept subtle on purpose: the transition overlay (bifrost/snap/portal)
   already masks the swap at its peak, so the DOM fade only needs to be a
   short settle instead of a second full animation on top. */
.view-fade-enter-active {
    transition: opacity 0.3s ease-out, transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
.view-fade-leave-active {
    transition: opacity 0.16s ease-in;
}
.view-fade-enter-from {
    opacity: 0;
    transform: scale(0.985);
}
.view-fade-leave-to {
    opacity: 0;
}

</style>
