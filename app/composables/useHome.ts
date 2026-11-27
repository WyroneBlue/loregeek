import { CircleCheck } from 'lucide-vue-next'
import {
    buildPrerequisiteIndex,
    canShowKeyArt,
    daysUntil,
    nextUpcomingRelease,
    phasePosition,
    readinessCount,
    releasedToday,
    selectHereSlug,
    shortTitle,
    sortTitles,
    weekStrip,
    type ReadinessCount,
    type WeekDay,
} from '#shared/catalog'
import type { McuTitle, PhaseLabel } from '#shared/schemas'
import { contextSummaries } from '~/data/catalog'

const prerequisiteIndex = buildPrerequisiteIndex(contextSummaries)

export interface PhaseStripItem {
    title: McuTitle
    status: TitleStatus
    here: boolean
}

export interface HomePlan {
    targetSlug: string
    targetTitle: string
    /** Next title of the plan (an item, then the target). */
    next: McuTitle
    position: number
    total: number
    week: WeekDay[]
    finish: Date
}

export interface HomeCountdown {
    title: McuTitle
    days: number
    readiness: ReadinessCount
    /** Key art (poster/backdrop) may show who returns: only once the viewer reached that phase. */
    showArt: boolean
}

/**
 * View model for the home screen (C44ko2 / e2k0Ij / ygmiY): "Kijk hierna",
 * the countdown to the next release, the current phase and the release-day
 * hero. With an active watch plan (OtqhL) the hero follows the plan's next
 * title and the plan card shows this week. Everything derives from the
 * local-first stores, so it works for guests.
 */
export function useHome() {
    const { t } = useI18n()
    const catalog = useCatalogStore()
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const watchPlan = useWatchPlanStore()
    const toast = useToast()
    const today = useState('home-today', () => new Date())

    const modeTitles = computed(() => catalog.forMode(settings.mode))
    const ordered = computed(() => sortTitles(modeTitles.value, 'release'))
    const loading = computed(() => !settings.hydrated || !progress.ready)

    const watched = computed(() => {
        const set = new Set<string>()
        for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
        return set
    })

    const anchor = useHereAnchor()
    const hereSlug = computed(() => selectHereSlug(ordered.value, progress.watchStatusOf, anchor.value))
    const hereTitle = computed(() => (hereSlug.value ? catalog.title(hereSlug.value) ?? null : null))
    const herePosition = computed(() => (hereSlug.value ? phasePosition(hereSlug.value, ordered.value) : null))

    const plan = computed<HomePlan | null>(() => {
        const view = watchPlan.viewAt(today.value)
        if (!view?.nextSlug) return null
        const next = catalog.title(view.nextSlug)
        const target = catalog.title(view.plan.targetSlug)
        if (!next || !target) return null
        return {
            targetSlug: target.slug,
            targetTitle: target.title,
            next,
            position: view.position,
            total: view.total,
            week: weekStrip(view.slots, today.value),
            finish: view.finish,
        }
    })

    /** The hero title: the plan's next title, otherwise "Hier ben je". */
    const heroTitle = computed(() => plan.value?.next ?? hereTitle.value)

    /** A title that comes out today takes over the hero ("Vandaag in de bioscoop"). */
    const releaseDay = computed(() => releasedToday(catalog.titles, today.value))
    const releaseKeyArt = computed(() => (releaseDay.value ? canShowKeyArt(releaseDay.value, hereTitle.value) : false))

    const countdown = computed<HomeCountdown | null>(() => {
        const next = nextUpcomingRelease(catalog.titles, today.value)
        if (!next) return null
        return {
            title: next,
            days: daysUntil(next.release_date, today.value),
            readiness: readinessCount(next.slug, prerequisiteIndex, watched.value),
            showArt: canShowKeyArt(next, hereTitle.value),
        }
    })

    const overall = computed(() => progress.summary(modeTitles.value.map(title => title.slug)))

    /** The phase of "Hier ben je"; once everything is watched, the last phase. */
    const currentPhase = computed<PhaseLabel | null>(() => {
        if (hereTitle.value?.phase) return hereTitle.value.phase
        const last = [...ordered.value].reverse().find(title => title.release_status === 'released' && title.phase)
        return last?.phase ?? null
    })

    const phaseItems = computed<PhaseStripItem[]>(() => ordered.value
        .filter(title => title.phase === currentPhase.value)
        .map(title => ({ title, status: progress.statusOf(title.slug), here: title.slug === hereSlug.value })))

    const phaseSummary = computed(() => progress.summary(phaseItems.value.map(item => item.title.slug)))

    /** Tablet "Daarna": the three titles after "Hier ben je". */
    const afterHere = computed(() => {
        const index = hereSlug.value ? ordered.value.findIndex(title => title.slug === hereSlug.value) : -1
        if (index === -1) return []
        return ordered.value.slice(index + 1).filter(title => title.release_status === 'released').slice(0, 3)
    })

    function markHereWatched(): void {
        const title = heroTitle.value
        if (!title) return
        const change = progress.setStatus(title.slug, 'watched')
        toast.show({
            message: t('timeline.toast.watched', { title: title.title }),
            tone: 'success',
            icon: CircleCheck,
            onUndo: () => {
                progress.setStatus(change.slug, change.previous)
            },
        })
    }

    async function stopPlan(): Promise<void> {
        const stopped = await watchPlan.cancel()
        if (!stopped) return
        const target = catalog.title(stopped.targetSlug)
        toast.show({
            message: t('plan.stopped', { title: target?.title ?? stopped.targetSlug }),
            onUndo: () => {
                void watchPlan.restore(stopped)
            },
        })
    }

    return {
        loading,
        hereTitle,
        heroTitle,
        plan,
        planShortTitle: computed(() => (plan.value ? shortTitle(plan.value.targetTitle) : '')),
        stopPlan,
        herePosition,
        releaseDay,
        releaseKeyArt,
        countdown,
        overall,
        currentPhase,
        phaseItems,
        phaseSummary,
        afterHere,
        markHereWatched,
    }
}
