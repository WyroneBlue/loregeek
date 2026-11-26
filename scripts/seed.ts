/**
 * Seeds the catalogue from data/*.json into Supabase.
 *
 *   npx tsx scripts/seed.ts            # local stack (default; reads `supabase status`)
 *
 * It refuses any non-local URL. Seeding the remote project needs BOTH:
 *   --remote flag, and
 *   LOREGEEK_CONFIRM_REMOTE=<hostname of SUPABASE_URL>, plus SUPABASE_URL and
 *   SUPABASE_SERVICE_KEY in the environment.
 * Never do that without explicit approval and a backup (build plan, MUST 1).
 *
 * Every file is validated with the Zod schemas in shared/schemas first; slugs
 * are mapped to ids at this boundary and unknown slugs abort the seed.
 */
import { createClient } from '@supabase/supabase-js'
import badgesJson from '../data/badges-seed.json'
import contextSummariesJson from '../data/context-summaries.json'
import locationsJson from '../data/locations.json'
import mcuTitlesJson from '../data/mcu-titles.json'
import multiverseTitlesJson from '../data/multiverse-titles.json'
import retconsJson from '../data/retcons-seed.json'
import ticketProvidersJson from '../data/ticket-providers-seed.json'
import timelineBranchesJson from '../data/timeline-branches.json'
import universesJson from '../data/universes.json'
import { quizQuestions } from '../server/data/quiz'
import {
    badgesSchema,
    contextSummariesSchema,
    locationsSchema,
    mcuTitlesSchema,
    multiverseTitlesSchema,
    retconsSchema,
    ticketProvidersSchema,
    timelineBranchesSchema,
    universesSchema,
} from '../shared/schemas'
import type { Database } from '../types/supabase'
import {
    buildBadgeRows,
    buildBranchRows,
    buildContextSummaryRows,
    buildLocationRows,
    buildQuizRows,
    buildRetconRows,
    buildTicketProviderRows,
    buildTitleLocationRows,
    buildTitleRows,
    buildUniverseRows,
    SEED_QUIZ_ID_LIMIT,
    type SlugMap,
} from './lib/seedMapping'
import { resolveTarget, type SupabaseTarget } from './lib/supabaseTarget'

const data = {
    mcuTitles: mcuTitlesSchema.parse(mcuTitlesJson),
    multiverseTitles: multiverseTitlesSchema.parse(multiverseTitlesJson),
    retcons: retconsSchema.parse(retconsJson),
    contextSummaries: contextSummariesSchema.parse(contextSummariesJson),
    locations: locationsSchema.parse(locationsJson),
    universes: universesSchema.parse(universesJson),
    timelineBranches: timelineBranchesSchema.parse(timelineBranchesJson),
    badges: badgesSchema.parse(badgesJson),
    ticketProviders: ticketProvidersSchema.parse(ticketProvidersJson),
    quizQuestions,
}

function connectTarget(): SupabaseTarget {
    try {
        return resolveTarget({ argv: process.argv.slice(2), env: process.env, allowRemote: true })
    } catch (error) {
        console.error(error instanceof Error ? error.message : error)
        process.exit(1)
    }
}

const target = connectTarget()
const client = createClient<Database>(target.url, target.serviceKey, { auth: { persistSession: false } })

function check(error: { message: string } | null, step: string): void {
    if (error) throw new Error(`${step}: ${error.message}`)
}

async function seedFranchise(): Promise<number> {
    const { data: row, error } = await client
        .from('franchises')
        .upsert({
            code: 'mcu',
            name: 'Marvel Cinematic Universe',
            slug: 'mcu',
            description: 'Het Marvel Cinematic Universe — van Iron Man tot Secret Wars',
            color_primary: '#E53E3E',
            color_accent: '#D69E2E',
            sort_order: 1,
        }, { onConflict: 'code' })
        .select('id')
        .single()
    check(error, 'franchise')
    console.log('Seeded franchise mcu')
    return row!.id
}

async function loadSlugMap(): Promise<SlugMap> {
    const { data: rows, error } = await client.from('titles').select('id, slug')
    check(error, 'load titles')
    return new Map((rows ?? []).map(t => [t.slug, t.id]))
}

async function seedTitles(franchiseId: number): Promise<SlugMap> {
    const titles = [...data.mcuTitles, ...data.multiverseTitles]
    // Pass 1 creates the rows; pass 2 fills retconned_by, which needs ids.
    const first = await client.from('titles').upsert(buildTitleRows(titles, franchiseId), { onConflict: 'slug' })
    check(first.error, 'titles')
    const slugToId = await loadSlugMap()
    const second = await client.from('titles').upsert(buildTitleRows(titles, franchiseId, slugToId), { onConflict: 'slug' })
    check(second.error, 'titles retconned_by')
    console.log(`Seeded ${titles.length} titles (${data.multiverseTitles.length} multiverse)`)
    return slugToId
}

async function seedRetcons(slugToId: SlugMap): Promise<void> {
    const rows = buildRetconRows(data.retcons, slugToId)
    check((await client.from('retcons').delete().gt('id', 0)).error, 'clear retcons')
    check((await client.from('retcons').insert(rows)).error, 'retcons')
    console.log(`Seeded ${rows.length} retcons`)
}

async function seedQuizQuestions(slugToId: SlugMap, franchiseId: number): Promise<void> {
    const rows = buildQuizRows(data.quizQuestions, slugToId, franchiseId)
    const ids = rows.map(r => r.id!)
    // Seed-owned ids are below SEED_QUIZ_ID_LIMIT; drop stale ones, keep admin-created questions.
    const stale = await client.from('quiz_questions').delete().lt('id', SEED_QUIZ_ID_LIMIT).not('id', 'in', `(${ids.join(',')})`)
    check(stale.error, 'clear stale quiz questions')
    check((await client.from('quiz_questions').upsert(rows, { onConflict: 'id' })).error, 'quiz questions')
    console.log(`Seeded ${rows.length} quiz questions`)
}

async function seedContextSummaries(slugToId: SlugMap): Promise<void> {
    const rows = buildContextSummaryRows(data.contextSummaries, slugToId)
    check((await client.from('context_summaries').upsert(rows, { onConflict: 'title_id,status' })).error, 'context summaries')
    console.log(`Seeded ${rows.length} context summaries (${rows.filter(r => r.summary_text === null).length} prerequisite-only)`)
}

async function seedLocations(slugToId: SlugMap): Promise<void> {
    const rows = buildLocationRows(data.locations, slugToId)
    check((await client.from('locations').upsert(rows, { onConflict: 'code' })).error, 'locations')
    const links = buildTitleLocationRows(data.locations, slugToId)
    check((await client.from('title_locations').delete().gt('title_id', 0)).error, 'clear title_locations')
    check((await client.from('title_locations').insert(links)).error, 'title_locations')
    console.log(`Seeded ${rows.length} locations and ${links.length} title-location links`)
}

async function seedUniverses(): Promise<void> {
    const rows = buildUniverseRows(data.universes)
    check((await client.from('universes').upsert(rows, { onConflict: 'code' })).error, 'universes')
    console.log(`Seeded ${rows.length} universes`)
}

async function seedTimelineBranches(slugToId: SlugMap): Promise<void> {
    const rows = buildBranchRows(data.timelineBranches, slugToId)
    check((await client.from('timeline_branches').delete().gt('id', 0)).error, 'clear timeline branches')
    check((await client.from('timeline_branches').insert(rows)).error, 'timeline branches')
    console.log(`Seeded ${rows.length} timeline branches`)
}

async function seedBadges(): Promise<void> {
    const rows = buildBadgeRows(data.badges)
    check((await client.from('badges').upsert(rows, { onConflict: 'code' })).error, 'badges')
    console.log(`Seeded ${rows.length} badges`)
}

async function seedTicketProviders(): Promise<void> {
    const rows = buildTicketProviderRows(data.ticketProviders)
    check((await client.from('ticket_providers').upsert(rows, { onConflict: 'code' })).error, 'ticket providers')
    console.log(`Seeded ${rows.length} ticket providers`)
}

async function main(): Promise<void> {
    console.log(`Seeding ${target.remote ? 'REMOTE' : 'local'} Supabase at ${new URL(target.url).host}`)
    const franchiseId = await seedFranchise()
    const slugToId = await seedTitles(franchiseId)
    await seedRetcons(slugToId)
    await seedQuizQuestions(slugToId, franchiseId)
    await seedContextSummaries(slugToId)
    await seedLocations(slugToId)
    await seedUniverses()
    await seedTimelineBranches(slugToId)
    await seedBadges()
    await seedTicketProviders()
    console.log('Seed complete')
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
})
