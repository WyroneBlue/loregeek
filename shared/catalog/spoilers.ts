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
 * the title, or who miss any title that comes after it in their order.
 */
export function shouldCollapseReview(review: SpoilerReview, viewer: ReviewViewer): boolean {
    if (!review.contains_spoilers) return false
    if (!viewer.watched.has(review.title_slug)) return true
    const position = viewer.orderedSlugs.indexOf(review.title_slug)
    if (position === -1) return false
    return viewer.orderedSlugs.slice(position + 1).some(slug => !viewer.watched.has(slug))
}
