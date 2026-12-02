import { CircleCheck } from 'lucide-vue-next'
import {
    activeFilterCount,
    applyFilters,
    countByType,
    emptyFilters,
    EXPERIENCE_MODES,
    hasHiddenPeopleMatches,
    groupByPhase,
    hasVisibleRetcon,
    pruneFilters,
    sagasIn,
    seasonsOf,
    selectHereSlug,
    selectMissedSlugs,
    sortTitles,
    type ExperienceMode,
    type SortOrder,
    type StatusFilter,
    type TimelineFilters,
} from '#shared/catalog'
import type { McuTitle, PhaseLabel, Saga, TitleType } from '#shared/schemas'
import { retcons } from '~/data/catalog'

/** Where a season sits in its show, with one block per season. */
export interface TimelineSeason {
    number: number
    total: number
    blocks: Array<{ number: number, watched: boolean }>
}

export interface TimelineItem {
    title: McuTitle
    status: TitleStatus
    meta: string
    /** Null for films and shows without separate seasons. */
    season: TimelineSeason | null
    here: boolean
    /** Passed without watching: open or queued, before the last watched title (not skipped). */
    missed: boolean
    /** "Later aangepast": a visible retcon note or link (both titles watched). */
    retcon: boolean
    line: 'done' | 'here' | 'todo'
}

export interface TimelineGroup {
    key: string
    label: string
    saga: string | undefined
    watched: number
    total: number
    items: TimelineItem[]
}

export type ActiveFilterChip =
    | { key: 'types', value: TitleType, label: string }
    | { key: 'statuses', value: StatusFilter, label: string }
    | { key: 'sagas', value: Saga, label: string }
    | { key: 'characters', value: string, label: string }
    | { key: 'teams', value: string, label: string }

/**
 * View model for /timeline: everything is derived from the stores (mode,
 * order, statuses by slug) plus the session filters (type, status, saga).
 */
export function useTimeline() {
    const { t, locale } = useI18n()
    const { formatRuntime } = useFormat()
    const catalog = useCatalogStore()
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const toast = useToast()

    const filters = useState<TimelineFilters>('timeline-filters', emptyFilters)

    const modeTitles = computed(() => catalog.forMode(settings.mode))
    const modeSlugs = computed(() => modeTitles.value.map(title => title.slug))
    const ordered = computed(() => sortTitles(modeTitles.value, settings.order))
    const summary = computed(() => progress.summary(modeSlugs.value))
    const remaining = computed(() => progress.remainingRuntime(modeTitles.value))
    const loading = computed(() => !settings.hydrated || !progress.ready)

    const typeCounts = computed(() => countByType(modeTitles.value))
    const sagas = computed(() => sagasIn(modeTitles.value))
    const modeCounts = computed(() =>
        Object.fromEntries(EXPERIENCE_MODES.map(mode => [mode, catalog.forMode(mode).length])) as Record<ExperienceMode, number>,
    )

    const anchor = useHereAnchor()
    const hereSlug = computed(() => selectHereSlug(ordered.value, progress.watchStatusOf, anchor.value))
    const hereIndex = computed(() => (hereSlug.value ? ordered.value.findIndex(title => title.slug === hereSlug.value) : -1))
    const missedSlugs = computed(() => selectMissedSlugs(ordered.value, progress.watchStatusOf, anchor.value))
    const watchedSlugs = computed(() => {
        const set = new Set<string>()
        for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
        return set
    })
    const orderIndex = computed(() => new Map(ordered.value.map((title, index) => [title.slug, index])))

    const people = useTimelinePeople(() => settings.mode)
    const filtered = computed(() => applyFilters(ordered.value, filters.value, progress.watchStatusOf, people.allowed.value))
    /** A character or team filter hid later titles: say so, without a count. */
    const peopleHidden = computed(() => hasHiddenPeopleMatches(ordered.value, filters.value, progress.watchStatusOf, people.allowed.value))
    const filterCount = computed(() => activeFilterCount(filters.value))
    const isEmpty = computed(() => filtered.value.length === 0)
    /** Names the active filters ("Je hebt geen series in je wachtrij"). */
    const emptyTitle = computed(() => emptyFilterTitle(filters.value, t, locale.value))

    function meta(title: McuTitle, here: boolean): string {
        const year = title.release_date.slice(0, 4)
        const type = t(typeLabelKey(title.type))
        if (settings.order === 'story') {
            return [title.story_year.replace('-', '–'), type, t('timeline.row.released', { year })].join(' · ')
        }
        const parts = [year, formatRuntime(title.runtime_minutes), type]
        if (here && title.streaming_platform) parts.push(title.streaming_platform)
        return parts.filter(Boolean).join(' · ')
    }

    function lineFor(slug: string): TimelineItem['line'] {
        const index = orderIndex.value.get(slug) ?? 0
        if (hereIndex.value === -1) return 'done'
        if (index < hereIndex.value) return 'done'
        return index === hereIndex.value ? 'here' : 'todo'
    }

    function season(title: McuTitle): TimelineSeason | null {
        const all = seasonsOf(modeTitles.value, title.series_key)
        if (all.length < 2 || !title.season_number) return null
        return {
            number: title.season_number,
            total: all.length,
            blocks: all.map(entry => ({ number: entry.season_number ?? 0, watched: progress.statusOf(entry.slug) === 'watched' })),
        }
    }

    function item(title: McuTitle): TimelineItem {
        const here = title.slug === hereSlug.value
        return { title, status: progress.statusOf(title.slug), meta: meta(title, here), season: season(title), here, missed: missedSlugs.value.has(title.slug), retcon: hasVisibleRetcon(title, retcons, watchedSlugs.value), line: lineFor(title.slug) }
    }

    const items = computed(() => filtered.value.map(item))

    /** Release order: grouped per phase; counts use the whole phase in this mode. */
    const groups = computed<TimelineGroup[]>(() => {
        const all = groupByPhase(modeTitles.value)
        const shown = groupByPhase(items.value.map(entry => ({ ...entry, phase: entry.title.phase })))
        const result: TimelineGroup[] = []
        for (const [phase, entries] of shown) {
            const phaseTitles = all.get(phase) ?? []
            const count = progress.summary(phaseTitles.map(title => title.slug))
            const saga = phaseTitles[0]?.saga
            result.push({
                key: phaseKey(phase),
                label: t(phaseLabelKey(phase)),
                saga: saga ? t(sagaLabelKey(saga)) : undefined,
                watched: count.watched,
                total: count.total,
                items: entries,
            })
        }
        return result
    })

    const jumpGroups = computed(() => {
        const result: Array<{ key: string, label: string, watched: number, total: number }> = []
        for (const [phase, phaseTitles] of groupByPhase(modeTitles.value)) {
            const count = progress.summary(phaseTitles.map(title => title.slug))
            result.push({ key: phaseKey(phase), label: t(phaseLabelKey(phase)), watched: count.watched, total: count.total })
        }
        return result
    })

    const herePhaseKey = computed(() => {
        const title = hereSlug.value ? catalog.title(hereSlug.value) : undefined
        return title ? phaseKey(title.phase as PhaseLabel | null) : null
    })

    const activeChips = computed<ActiveFilterChip[]>(() => [
        ...filters.value.types.map(value => ({ key: 'types' as const, value, label: t(typesLabelKey(value)) })),
        ...filters.value.statuses.map(value => ({ key: 'statuses' as const, value, label: t(`timeline.statusFilter.${value}`) })),
        ...filters.value.sagas.map(value => ({ key: 'sagas' as const, value, label: t(sagaLabelKey(value)) })),
        ...filters.value.characters.map(value => ({ key: 'characters' as const, value, label: people.labelOf('characters', value) })),
        ...filters.value.teams.map(value => ({ key: 'teams' as const, value, label: people.labelOf('teams', value) })),
    ])

    function setFilters(next: TimelineFilters): void {
        filters.value = pruneFilters(next, modeTitles.value, people.optionKeys.value)
    }

    function removeFilter(chip: ActiveFilterChip): void {
        const list = filters.value[chip.key] as string[]
        setFilters({ ...filters.value, [chip.key]: list.filter(value => value !== chip.value) })
    }

    function clearFilters(): void {
        filters.value = emptyFilters()
    }

    function setMode(mode: ExperienceMode): void {
        settings.setMode(mode)
        setFilters(filters.value)
    }

    function setOrder(order: SortOrder): void {
        settings.setOrder(order)
    }

    /** Tap on the circle: optimistic, with a 4 s undo toast. */
    function toggleWatched(title: McuTitle): void {
        const change = progress.toggleWatched(title.slug)
        const watched = change.next === 'watched'
        toast.show({
            message: t(watched ? 'timeline.toast.watched' : 'timeline.toast.unwatched', { title: title.title }),
            tone: watched ? 'success' : 'neutral',
            icon: watched ? CircleCheck : undefined,
            onUndo: () => {
                progress.setStatus(change.slug, change.previous)
            },
        })
    }

    return {
        filters,
        modeTitles,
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
    }
}
