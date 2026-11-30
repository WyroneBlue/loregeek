/**
 * "Reis voltooid" (G9cbK / S1ndWV): the user has watched every title of
 * Hoofdverhaal (in_depth, 68 titles), whatever mode they use. Skipped titles
 * do not count: the journey is complete only when all of them are watched.
 *
 * Trigger rule: the screen opens once, right after the tick that completes the
 * journey on this device (a false -> true transition while progress is
 * settled), and only if it was never shown before. A sync or sign-in that
 * brings in a finished journey does not open it; the profile links to it for
 * as long as the journey is complete.
 */
import { titlesForMode, type ModeTitle } from './modes'
import type { WatchStatus } from './progress'

export const JOURNEY_MODE = 'in_depth' as const

export function isJourneyComplete<T extends ModeTitle & { slug: string }>(
    titles: readonly T[],
    statusOf: ReadonlyMap<string, WatchStatus>,
): boolean {
    const main = titlesForMode(titles, JOURNEY_MODE)
    return main.length > 0 && main.every(title => statusOf.get(title.slug) === 'watched')
}

/** True exactly when the journey-complete screen should open now. */
export function shouldOpenJourneyComplete(input: {
    /** Completion before this change; null = no settled baseline yet (boot, sync). */
    wasComplete: boolean | null
    isComplete: boolean
    alreadyShown: boolean
}): boolean {
    return input.wasComplete === false && input.isComplete && !input.alreadyShown
}
