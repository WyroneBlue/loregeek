/**
 * Pure mapping from the validated data files to database rows. Slugs are the
 * identity in the data; ids only exist at the database boundary, so every
 * function that needs an id takes a slug -> id map and throws on unknown slugs.
 */
import type {
    Badge,
    ContextSummary,
    Location,
    McuTitle,
    MultiverseTitle,
    Retcon,
    TicketProvider,
    TimelineBranch,
    Universe,
} from '../../shared/schemas'
import type { QuizQuestion } from '../../shared/schemas/quizQuestion'
import type { Json, TablesInsert } from '../../types/supabase'

export type SlugMap = ReadonlyMap<string, number>

/** Quiz question ids below this value belong to the seed; admin-created ones are higher. */
export const SEED_QUIZ_ID_LIMIT = 1000

export function idFor(slug: string, slugToId: SlugMap, context: string): number {
    const id = slugToId.get(slug)
    if (id === undefined) throw new Error(`Unknown title slug "${slug}" (${context})`)
    return id
}

export function idsFor(slugs: readonly string[], slugToId: SlugMap, context: string): number[] {
    return slugs.map(slug => idFor(slug, slugToId, context))
}

type AnyTitle = McuTitle | MultiverseTitle

function isMultiverse(title: AnyTitle): title is MultiverseTitle {
    return 'universe_code' in title
}

/**
 * Title rows for both data files. Every title belongs to the mcu environment;
 * multiverse titles keep their universe_code. retconned_by needs ids, so it is
 * only filled when a slug map is given (second pass).
 */
export function buildTitleRows(
    titles: readonly AnyTitle[],
    franchiseId: number,
    slugToId?: SlugMap,
): TablesInsert<'titles'>[] {
    return titles.map(title => ({
        franchise_id: franchiseId,
        tmdb_id: title.tmdb_id,
        type: title.type,
        title: title.title,
        slug: title.slug,
        series_key: title.series_key ?? null,
        season_number: title.season_number ?? null,
        release_date: title.release_date,
        release_status: title.release_status,
        chronology_index: title.chronology_index,
        story_order: title.story_order,
        story_year: title.story_year,
        phase: title.phase,
        saga: title.saga,
        universe_code: isMultiverse(title) ? title.universe_code : null,
        poster_url: title.poster_url ?? null,
        backdrop_url: title.backdrop_url ?? null,
        trailer_url: title.trailer_url ?? null,
        overview: title.overview,
        localized: title.localized ?? null,
        runtime_minutes: title.runtime_minutes,
        streaming_platform: title.streaming_platform,
        canon_level: title.canon_level,
        mcu_relevance_score: title.mcu_relevance_score,
        retcon_notes: title.retcon_notes,
        retconned_by: slugToId && title.retcon_mention_slugs
            ? idsFor(title.retcon_mention_slugs, slugToId, `retcon_mention_slugs of ${title.slug}`)
            : null,
    }))
}

export function buildRetconRows(retcons: readonly Retcon[], slugToId: SlugMap): TablesInsert<'retcons'>[] {
    return retcons.map(r => ({
        source_title_id: idFor(r.source_slug, slugToId, 'retcon source'),
        affected_title_id: idFor(r.affected_slug, slugToId, 'retcon affected'),
        description: r.description,
        retcon_type: r.retcon_type,
    }))
}

/** Questions keep their data-file id, so re-seeding never orphans quiz_answers. */
export function buildQuizRows(
    questions: readonly QuizQuestion[],
    slugToId: SlugMap,
    franchiseId: number,
): TablesInsert<'quiz_questions'>[] {
    return questions.map((q) => {
        if (q.id >= SEED_QUIZ_ID_LIMIT) throw new Error(`Quiz question id ${q.id} must stay below ${SEED_QUIZ_ID_LIMIT}`)
        return {
            id: q.id,
            franchise_id: franchiseId,
            title_id: idFor(q.title_slug, slugToId, `quiz ${q.id}`),
            question: q.question,
            options: q.options as unknown as NonNullable<Json>,
            correct_index: q.correct_index,
            difficulty: q.difficulty,
        }
    })
}

/** Published recaps; a stub with summary null only carries prerequisites. */
export function buildContextSummaryRows(
    summaries: readonly ContextSummary[],
    slugToId: SlugMap,
): TablesInsert<'context_summaries'>[] {
    return summaries.map(s => ({
        title_id: idFor(s.title_slug, slugToId, 'context summary'),
        prerequisite_title_ids: idsFor(s.prerequisite_slugs, slugToId, `prerequisites of ${s.title_slug}`),
        summary_text: s.summary,
        key_characters: [...s.key_characters],
        key_events: [...s.key_events],
        spoiler_level: 'safe',
        status: 'published',
    }))
}

export function buildLocationRows(locations: readonly Location[], slugToId: SlugMap): TablesInsert<'locations'>[] {
    return locations.map(loc => ({
        code: loc.id,
        name: loc.name,
        type: loc.type,
        universe_code: loc.universe_code,
        description_safe: loc.description_safe,
        description: loc.description,
        spoiler_after_title_id: loc.spoiler_after_slug === null
            ? null
            : idFor(loc.spoiler_after_slug, slugToId, `spoiler_after_slug of ${loc.id}`),
        color: loc.color,
        position_x: loc.position_3d[0],
        position_y: loc.position_3d[1],
        position_z: loc.position_3d[2],
        radius: loc.radius,
        parent_code: loc.parent_code,
        lat: loc.lat ?? null,
        lng: loc.lng ?? null,
    }))
}

/** The first title of a location is its primary one. */
export function buildTitleLocationRows(
    locations: readonly Location[],
    slugToId: SlugMap,
): TablesInsert<'title_locations'>[] {
    return locations.flatMap(loc => loc.title_slugs.map((slug, index) => ({
        title_id: idFor(slug, slugToId, `title_slugs of ${loc.id}`),
        location_code: loc.id,
        is_primary: index === 0,
    })))
}

export function buildUniverseRows(universes: readonly Universe[]): TablesInsert<'universes'>[] {
    return universes.map(u => ({
        code: u.code,
        name: u.name,
        designation: u.designation,
        description: u.description,
        color: u.color,
        is_sacred: u.is_sacred,
        branch_from_code: u.branch_from,
    }))
}

export function buildBranchRows(branches: readonly TimelineBranch[], slugToId: SlugMap): TablesInsert<'timeline_branches'>[] {
    return branches.map(b => ({
        event_name: b.event_name,
        source_title_id: idFor(b.source_title_slug, slugToId, `branch ${b.id}`),
        chronology_point: b.chronology_point,
        branch_universe_code: b.branch_universe_code,
        description: b.description,
        is_nexus_event: b.is_nexus_event,
        is_pruned: b.is_pruned,
        color: b.color,
    }))
}

export function buildBadgeRows(badges: readonly Badge[]): TablesInsert<'badges'>[] {
    return badges.map(b => ({
        code: b.code,
        name: b.name,
        description: b.description,
        icon: b.icon,
        category: b.category,
        rule: b.rule as unknown as NonNullable<Json>,
        sort_order: b.sort_order,
        xp: b.xp,
    }))
}

export function buildTicketProviderRows(providers: readonly TicketProvider[]): TablesInsert<'ticket_providers'>[] {
    return providers.map(p => ({
        code: p.code,
        name: p.name,
        base_url: p.base_url,
        country_codes: [...p.country_codes],
        is_active: true,
    }))
}
