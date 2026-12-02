import { sortTitles, type OrderedTitle } from './order'
import { phaseNumber } from './phases'
import type { PhaseLabel } from '../schemas/title'

export interface RetconTitle {
    slug: string
    retcon_notes: string | null
    retcon_mention_slugs?: readonly string[]
}

/** "Later aangepast" shows only when this title and every title the note names are watched. */
export function isRetconVisible(title: RetconTitle, watched: ReadonlySet<string>): boolean {
    if (title.retcon_notes === null) return false
    if (!watched.has(title.slug)) return false
    return (title.retcon_mention_slugs ?? []).every(slug => watched.has(slug))
}

export interface RetconLinkLike {
    source_slug: string
    affected_slug: string
}

/**
 * Links between titles ("Aangepast door" / "Past aan") that this viewer may
 * see: only when both titles are watched, whatever the spoiler filter says,
 * exactly like the note. A self-reference is never a link.
 */
export function visibleRetconLinks<T extends RetconLinkLike>(slug: string, links: readonly T[], watched: ReadonlySet<string>): { changedBy: T[], changes: T[] } {
    const visible = links.filter(link => link.source_slug !== link.affected_slug && watched.has(link.source_slug) && watched.has(link.affected_slug))
    return {
        changedBy: visible.filter(link => link.affected_slug === slug),
        changes: visible.filter(link => link.source_slug === slug),
    }
}

/** The "Later aangepast" row tag: a visible note or at least one visible link. */
export function hasVisibleRetcon(title: RetconTitle, links: readonly RetconLinkLike[], watched: ReadonlySet<string>): boolean {
    if (isRetconVisible(title, watched)) return true
    const { changedBy, changes } = visibleRetconLinks(title.slug, links, watched)
    return changedBy.length + changes.length > 0
}

/** i18n key of a title's translated retcon note (slugs use "-", message keys "_"). */
export function retconNoteKey(slug: string): string {
    return slug.replace(/-/g, '_')
}

/** i18n key of a link's translated description (slugs use "-", message keys "_"). */
export function retconLinkKey(link: RetconLinkLike): string {
    return `${link.source_slug}__${link.affected_slug}`.replace(/-/g, '_')
}

export interface SpoilerLocation {
    description_safe: string
    description: string
    spoiler_after_slug: string | null
}

export interface SpoilerViewer {
    watched: ReadonlySet<string>
    spoilerFilterOn: boolean
}

export function isLocationExtendedVisible(location: SpoilerLocation, viewer: SpoilerViewer): boolean {
    if (!viewer.spoilerFilterOn) return true
    if (location.spoiler_after_slug === null) return true
    return viewer.watched.has(location.spoiler_after_slug)
}

export interface LocationTexts {
    safe: string
    extended: string | null
}

/** The safe base text is always shown; the extended text only when allowed. */
export function locationTexts(location: SpoilerLocation, viewer: SpoilerViewer): LocationTexts {
    return {
        safe: location.description_safe,
        extended: isLocationExtendedVisible(location, viewer) ? location.description : null,
    }
}

/**
 * What the lock line may say about the title that unlocks a location: only its
 * main phase ("Meer info komt vrij na een titel in Fase 3"), never its name.
 * Null when there is no such title or it has no numbered phase.
 */
export function locationLockPhase(
    location: Pick<SpoilerLocation, 'spoiler_after_slug'>,
    phaseOf: (slug: string) => PhaseLabel | null | undefined,
): number | null {
    if (location.spoiler_after_slug === null) return null
    return phaseNumber(phaseOf(location.spoiler_after_slug) ?? null)
}

export interface SpoilerReview {
    title_slug: string
    contains_spoilers: boolean
}

export interface ReviewViewer {
    watched: ReadonlySet<string>
    /** Released titles in the viewer's mode, in their viewing order. */
    orderedSlugs: readonly string[]
}

/**
 * A review marked as containing spoilers collapses for viewers who have not seen
 * the title, or who miss any title that comes after it in their order. This
 * holds regardless of the viewer's spoiler-filter setting; the caller exempts
 * the viewer's own review.
 */
export function shouldCollapseReview(review: SpoilerReview, viewer: ReviewViewer): boolean {
    if (!review.contains_spoilers) return false
    if (!viewer.watched.has(review.title_slug)) return true
    const position = viewer.orderedSlugs.indexOf(review.title_slug)
    if (position === -1) return false
    return viewer.orderedSlugs.slice(position + 1).some(slug => !viewer.watched.has(slug))
}

/**
 * The order shouldCollapseReview reads "later titles" from: the released titles
 * of the active mode when the reviewed title is in it; otherwise every
 * released title (catalogue plus multiverse) in release order. Without that
 * fallback a review on a title outside the mode (position -1) never collapses.
 */
export function reviewOrderSlugs<T extends OrderedTitle & { release_status: string }>(
    slug: string,
    modeTitles: readonly T[],
    allTitles: readonly T[],
): string[] {
    const source = modeTitles.some(title => title.slug === slug) ? modeTitles : allTitles
    return sortTitles(source, 'release')
        .filter(title => title.release_status === 'released')
        .map(title => title.slug)
}

export interface CastViewer {
    spoilerFilterOn: boolean
    /** This title is watched. */
    watched: boolean
    /** This title is the "Hier ben je" (next-up) title. */
    isHere: boolean
    /** The user tapped "Toon toch" for this title this session (reveals synopsis and cast together). */
    revealed: boolean
}

/**
 * Cast list on the title page: always for watched titles and the next-up
 * title; for a later unwatched title it sits under the same spoiler cover as
 * the synopsis (one reveal for both). The director is never covered.
 */
export function isCastVisible(viewer: CastViewer): boolean {
    return !viewer.spoilerFilterOn || viewer.watched || viewer.isHere || viewer.revealed
}

/** How much of the cast a viewer may see: photos, names and roles; names only; or nothing. */
export type CastDetail = 'full' | 'names' | 'hidden'

/**
 * Cast detail on the title page. Roles can give a surprise away (a cameo, who
 * someone turns out to be), so the "Hier ben je" title shows photos and actor
 * names but no roles until it is watched or revealed with "Toon toch". Later
 * unwatched titles keep the whole cast under the synopsis cover.
 */
export function castDetail(viewer: CastViewer): CastDetail {
    if (!viewer.spoilerFilterOn || viewer.watched || viewer.revealed) return 'full'
    return viewer.isHere ? 'names' : 'hidden'
}

/**
 * contains_spoilers for a new review: the author's "Bevat spoilers" switch OR
 * the classifier's estimate. The estimate can only add the flag, never clear
 * the author's choice, and a missing estimate (no classifier) changes nothing.
 */
export function resolveContainsSpoilers(markedByAuthor: boolean, classifierEstimate: boolean | null): boolean {
    return markedByAuthor || classifierEstimate === true
}

export interface LocationTitleViewer {
    watched: ReadonlySet<string>
    spoilerFilterOn: boolean
    /** The "Hier ben je" (next up) title, if any. */
    hereSlug: string | null
    /**
     * The title the location screen was opened from (?from=). The viewer is on
     * its page already, so it is never a spoiler. Pass it only when the location
     * lists that title (isOriginOf), so a crafted link cannot confirm a link.
     */
    fromSlug?: string | null
}

/**
 * Titles of a place the viewer may see by name and poster: the watched ones,
 * the "Hier ben je" title and the origin title. Later titles are only counted
 * ("+N latere titels"). With the spoiler filter off everything is visible.
 */
export function splitLocationTitles<T extends { slug: string }>(titles: readonly T[], viewer: LocationTitleViewer): { visible: T[], hidden: number } {
    if (!viewer.spoilerFilterOn) return { visible: [...titles], hidden: 0 }
    const from = viewer.fromSlug ?? null
    const visible = titles.filter(title =>
        viewer.watched.has(title.slug) || title.slug === viewer.hereSlug || (from !== null && title.slug === from))
    return { visible, hidden: titles.length - visible.length }
}
