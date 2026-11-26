/**
 * Payload for the Android home-screen widgets (CPlGQ). Spoiler-safe by
 * construction: only the next title (name, phase position, poster), overall
 * progress and the next release (name + date). Never a synopsis, characters,
 * cast or any image of a title other than the next one.
 *
 * The widget cannot run i18n, so every label arrives translated; the native
 * side only computes the day count to the release (it changes daily).
 */
import { computeProgress, nextUpcomingRelease, phasePosition, selectHereSlug, type WatchStatus } from '#shared/catalog'
import type { PhaseLabel, ReleaseStatus, TitleType } from '#shared/schemas'
import { phaseLabelKey } from '~/utils/timelineLabels'

export const WIDGET_PAYLOAD_VERSION = 1

export interface WidgetPayload {
    v: typeof WIDGET_PAYLOAD_VERSION
    next: {
        slug: string
        title: string
        /** "Fase 1 · film 4 van 6"; empty when the title has no phase. */
        position: string
        posterUrl: string | null
        route: string
    } | null
    progress: {
        watched: number
        total: number
        percent: number
        /** "3 van 61". */
        label: string
    }
    release: {
        slug: string
        title: string
        /** YYYY-MM-DD (local calendar day). */
        date: string
        route: string
    } | null
    labels: {
        /** "Kijk hierna". */
        next: string
        /** "dag tot" / "dagen tot" after the number. */
        daysOne: string
        daysOther: string
        /** Release day itself. */
        today: string
        /** Nothing left to watch. */
        allDone: string
        /** Content description of the whole widget (opens the app). */
        open: string
    }
}

/** The exact keys a payload may carry; the unit test fails on anything extra. */
export const WIDGET_PAYLOAD_KEYS = {
    root: ['v', 'next', 'progress', 'release', 'labels'],
    next: ['slug', 'title', 'position', 'posterUrl', 'route'],
    progress: ['watched', 'total', 'percent', 'label'],
    release: ['slug', 'title', 'date', 'route'],
} as const

export interface WidgetTitle {
    slug: string
    title: string
    type: TitleType
    phase: PhaseLabel | null
    release_date: string
    release_status: ReleaseStatus
    poster_url: string | null
}

export type WidgetTranslate = (key: string, params?: Record<string, unknown>) => string

export interface WidgetInput {
    /** Titles of the active mode in release order. */
    ordered: readonly WidgetTitle[]
    /** All Earth-616 titles (for the next release, whatever the mode). */
    allTitles: readonly WidgetTitle[]
    watchStatusOf: (slug: string) => WatchStatus | undefined
    /** "Hier ben je" anchor (jump-in), if any. */
    anchorSlug: string | null
    /** Next title of the active watch plan, if any (wins over "Hier ben je", as on home). */
    planNextSlug: string | null
    today: Date
    t: WidgetTranslate
}

export function titleRoute(slug: string): string {
    return `/title/${slug}`
}

export function buildWidgetPayload(input: WidgetInput): WidgetPayload {
    const { t } = input
    const bySlug = new Map(input.allTitles.map(title => [title.slug, title]))
    const planNext = input.planNextSlug ? bySlug.get(input.planNextSlug) ?? input.ordered.find(title => title.slug === input.planNextSlug) : undefined
    const hereSlug = selectHereSlug(input.ordered, input.watchStatusOf, input.anchorSlug)
    const next = planNext ?? (hereSlug ? input.ordered.find(title => title.slug === hereSlug) : undefined)

    let position = ''
    if (next) {
        const place = phasePosition(next.slug, input.ordered)
        if (place) {
            position = t(place.allMovies ? 'titlePage.position.movie' : 'titlePage.position.title', {
                phase: t(phaseLabelKey(place.phase)),
                index: place.index,
                total: place.total,
            })
        }
    }

    const statusMap = new Map<string, WatchStatus>()
    for (const title of input.ordered) {
        const status = input.watchStatusOf(title.slug)
        if (status) statusMap.set(title.slug, status)
    }
    const summary = computeProgress(input.ordered.map(title => title.slug), statusMap)
    const release = nextUpcomingRelease(input.allTitles, input.today)

    return {
        v: WIDGET_PAYLOAD_VERSION,
        next: next
            ? { slug: next.slug, title: next.title, position, posterUrl: next.poster_url, route: titleRoute(next.slug) }
            : null,
        progress: {
            watched: summary.watched,
            total: summary.total,
            percent: summary.percent,
            label: t('timeline.phaseCount', { watched: summary.watched, total: summary.total }),
        },
        release: release
            ? { slug: release.slug, title: release.title, date: release.release_date, route: titleRoute(release.slug) }
            : null,
        labels: {
            next: t('widget.next'),
            daysOne: t('widget.daysOne'),
            daysOther: t('widget.daysOther'),
            today: t('widget.today'),
            allDone: t('widget.allDone'),
            open: t('widget.open'),
        },
    }
}
