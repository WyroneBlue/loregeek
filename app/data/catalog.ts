/**
 * The single place that imports the bundled data files. Everything else imports
 * these typed, validated arrays instead of the raw JSON.
 *
 * Quiz questions and spoiler terms are deliberately not here: they carry the
 * answers and live in server/data/quiz.ts (server and tests only). Location
 * extended descriptions and recaps are bundled on purpose; the UI only shows
 * them when the spoiler rules allow it.
 */
import {
    badgesSchema,
    contextSummariesSchema,
    keyMomentsSchema,
    locationsSchema,
    mcuTitlesSchema,
    multiverseTitlesSchema,
    retconsSchema,
    ticketProvidersSchema,
    timelineBranchesSchema,
    universesSchema,
    type Badge,
    type ContextSummary,
    type TitleKeyMoments,
    type Location,
    type McuTitle,
    type MultiverseTitle,
    type Retcon,
    type TicketProvider,
    type TimelineBranch,
    type Universe,
} from '#shared/schemas'
import badgesJson from '../../data/badges-seed.json'
import contextSummariesJson from '../../data/context-summaries.json'
import keyMomentsJson from '../../data/key-moments.json'
import locationsJson from '../../data/locations.json'
import mcuTitlesJson from '../../data/mcu-titles.json'
import multiverseTitlesJson from '../../data/multiverse-titles.json'
import retconsJson from '../../data/retcons-seed.json'
import ticketProvidersJson from '../../data/ticket-providers-seed.json'
import timelineBranchesJson from '../../data/timeline-branches.json'
import universesJson from '../../data/universes.json'

/** Earth-616 titles: the 98 titles of "Alles". */
export const mcuTitles: readonly McuTitle[] = mcuTitlesSchema.parse(mcuTitlesJson)
/** Titles outside Earth-616 (Fox, Sony, Raimi, Webb, Blade); never count toward progress. */
export const multiverseTitles: readonly MultiverseTitle[] = multiverseTitlesSchema.parse(multiverseTitlesJson)
export const locations: readonly Location[] = locationsSchema.parse(locationsJson)
/** Includes stubs with `summary: null` that only carry prerequisites. */
export const contextSummaries: readonly ContextSummary[] = contextSummariesSchema.parse(contextSummariesJson)
/** Curated official key-moment clips per title (shared/catalog/clips.ts). */
export const keyMoments: readonly TitleKeyMoments[] = keyMomentsSchema.parse(keyMomentsJson)
export const retcons: readonly Retcon[] = retconsSchema.parse(retconsJson)
export const ticketProviders: readonly TicketProvider[] = ticketProvidersSchema.parse(ticketProvidersJson)
export const universes: readonly Universe[] = universesSchema.parse(universesJson)
export const timelineBranches: readonly TimelineBranch[] = timelineBranchesSchema.parse(timelineBranchesJson)
export const badges: readonly Badge[] = badgesSchema.parse(badgesJson)

/** Recaps that are actually published (excludes prerequisite-only stubs). */
export const publishedRecaps: readonly ContextSummary[] = contextSummaries.filter(s => s.summary !== null)
