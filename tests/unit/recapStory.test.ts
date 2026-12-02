import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
    assembleStory,
    buildRecapStoryPrompt,
    MAX_REMINDERS,
    planRecapStory,
    prerequisiteChain,
    storyFingerprint,
    type StoryFacts,
    type StoryInput,
    type StoryTitle,
} from '../../shared/catalog'
import { aiRecapsAvailable, parseEnabled } from '../../server/utils/recapAi'
import { buildStoryInput, type SummaryRow, type TitleRow } from '../../server/utils/recapStory'

const ROOT = resolve(import.meta.dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

interface CatalogTitle { slug: string, title: string, release_date: string, chronology_index: number | null, mcu_relevance_score: number | null }
interface CatalogSummary { title_slug: string, prerequisite_slugs: string[], summary: string | null, key_events: string[], key_characters: string[] }

const titles = JSON.parse(read('data/mcu-titles.json')) as CatalogTitle[]
const summaries = JSON.parse(read('data/context-summaries.json')) as CatalogSummary[]

/** Story input from the bundled catalogue, as the route builds it from the database. */
function catalogInput(target: string, watched: Iterable<string>): StoryInput {
    const storyTitles = new Map<string, StoryTitle>(titles.map(t => [t.slug, {
        slug: t.slug,
        title: t.title,
        releaseDate: t.release_date,
        chronologyIndex: t.chronology_index,
        relevance: t.mcu_relevance_score,
    }]))
    const facts = new Map<string, StoryFacts>(summaries.flatMap(s => (s.summary
        ? [[s.title_slug, { summary: s.summary, keyEvents: s.key_events, keyCharacters: s.key_characters }] as const]
        : [])))
    const index = new Map(summaries.map(s => [s.title_slug, s.prerequisite_slugs]))
    return { target, index, titles: storyTitles, facts, watched: new Set(watched) }
}

const IW = 'avengers-infinity-war'
const iwChain = prerequisiteChain(IW, new Map(summaries.map(s => [s.title_slug, s.prerequisite_slugs])))

describe('planRecapStory: the Infinity War example', () => {
    // Seen: The Avengers and Civil War (stated) plus the rest of the chain (assumed); unseen: Age of Ultron and Black Panther.
    const unseen = new Set(['avengers-age-of-ultron', 'black-panther'])
    const plan = planRecapStory(catalogInput(IW, iwChain.filter(slug => !unseen.has(slug))))

    it('alternates seen and missed in release order, like the user described', () => {
        expect(plan.segments.map(s => [s.kind, s.items.map(i => i.slug)])).toEqual([
            ['seen', ['the-avengers', 'captain-america-the-winter-soldier', 'guardians-of-the-galaxy']],
            ['missed', ['avengers-age-of-ultron']],
            ['seen', ['captain-america-civil-war', 'doctor-strange', 'thor-ragnarok']],
            ['missed', ['black-panther']],
        ])
    })

    it('covers the unseen direct prerequisites in full and the seen ones as reminders', () => {
        const depth = Object.fromEntries(plan.segments.flatMap(s => s.items).map(i => [i.slug, i.depth]))
        expect(depth['avengers-age-of-ultron']).toBe('full')
        expect(depth['black-panther']).toBe('full')
        expect(depth['the-avengers']).toBe('reminder')
        expect(plan.missed).toEqual(['avengers-age-of-ultron', 'black-panther'])
    })

    it('leaves out seen titles that do not connect to the story', () => {
        const slugs = plan.segments.flatMap(s => s.items).map(i => i.slug)
        for (const slug of ['iron-man', 'thor', 'captain-america-the-first-avenger', 'thor-the-dark-world', 'ant-man']) {
            expect(slugs).not.toContain(slug)
        }
        expect(plan.notCovered).toEqual([])
    })

    it('never puts the target or a later title into the prompt', () => {
        const { system, prompt } = buildRecapStoryPrompt(plan, 'Avengers: Infinity War', 'Dutch')
        const iw = summaries.find(s => s.title_slug === IW)!
        expect(prompt).not.toContain(iw.summary!)
        for (const event of iw.key_events) expect(prompt).not.toContain(event)
        const endgame = summaries.find(s => s.title_slug === 'avengers-endgame')!
        expect(prompt).not.toContain(endgame.summary!)
        expect(system).toContain('Use ONLY the facts given')
        expect(system).toContain('Dutch')
        expect(prompt).toContain(`exactly ${plan.segments.length} strings`)
    })
})

describe('planRecapStory: other gaps', () => {
    it('nothing seen: every unseen title with text, direct ones full, deeper ones brief, gaps in "not covered"', () => {
        const plan = planRecapStory(catalogInput(IW, []))
        expect(plan.segments.every(s => s.kind === 'missed')).toBe(true)
        const items = plan.segments.flatMap(s => s.items)
        expect(items.find(i => i.slug === 'the-avengers')?.depth).toBe('brief')
        expect(items.filter(i => i.depth === 'full').length).toBeLessThanOrEqual(4)
        expect(plan.notCovered).toEqual(expect.arrayContaining(['iron-man', 'ant-man']))
        expect(plan.missed).toHaveLength(iwChain.length)
    })

    it('everything seen: a short refresher of the direct prerequisites, nothing missed', () => {
        const plan = planRecapStory(catalogInput(IW, iwChain))
        expect(plan.missed).toEqual([])
        expect(plan.segments).toHaveLength(1)
        expect(plan.segments[0]!.kind).toBe('seen')
        expect(plan.segments[0]!.items.length).toBeLessThanOrEqual(MAX_REMINDERS)
        expect(plan.segments[0]!.items.every(i => i.depth === 'reminder')).toBe(true)
    })

    it('a title without any prerequisites gives an empty plan', () => {
        const plan = planRecapStory(catalogInput('iron-man', []))
        expect(plan.segments).toEqual([])
    })

    it('the fingerprint changes when curated text changes', () => {
        const input = catalogInput(IW, [])
        const before = storyFingerprint(planRecapStory(input))
        const facts = new Map(input.facts)
        facts.set('black-panther', { ...facts.get('black-panther')!, summary: 'Edited.' })
        expect(storyFingerprint(planRecapStory({ ...input, facts }))).not.toBe(before)
    })
})

describe('assembleStory', () => {
    const plan = planRecapStory(catalogInput(IW, ['the-avengers']))

    it('pairs each paragraph with its segment', () => {
        const story = assembleStory(plan, plan.segments.map((_, i) => ` Paragraph ${i} `))!
        expect(story.segments[0]).toEqual({ kind: plan.segments[0]!.kind, slugs: plan.segments[0]!.items.map(i => i.slug), text: 'Paragraph 0' })
        expect(story.missed).toEqual(plan.missed)
    })

    it('rejects a wrong number of paragraphs or empty ones', () => {
        expect(assembleStory(plan, ['only one'])).toBeNull()
        expect(assembleStory(plan, plan.segments.map(() => ' '))).toBeNull()
        expect(assembleStory(plan, 'not an array')).toBeNull()
    })
})

describe('buildStoryInput (database rows)', () => {
    const rows: TitleRow[] = [
        { id: 1, slug: 'a', title: 'A', release_date: '2010-01-01', chronology_index: 1, mcu_relevance_score: 5 },
        { id: 2, slug: 'b', title: 'B', release_date: '2011-01-01', chronology_index: 2, mcu_relevance_score: 5 },
        { id: 3, slug: 'c', title: 'C', release_date: '2012-01-01', chronology_index: 3, mcu_relevance_score: 5 },
    ]
    const summaryRows: SummaryRow[] = [
        { title_id: 3, prerequisite_title_ids: [1, 2], summary_text: 'C text', key_events: ['c'], key_characters: [] },
        { title_id: 2, prerequisite_title_ids: [], summary_text: 'B text', key_events: ['b'], key_characters: null },
        { title_id: 1, prerequisite_title_ids: [], summary_text: null, key_events: null, key_characters: null },
    ]

    it('treats skipped as unseen and only watched as seen', () => {
        const input = buildStoryInput(rows[2]!, rows, summaryRows, [{ title_id: 1, status: 'watched' }, { title_id: 2, status: 'skipped' }])
        expect([...input.watched]).toEqual(['a'])
        const plan = planRecapStory(input)
        expect(plan.missed).toEqual(['b'])
        expect(plan.segments.map(s => s.kind)).toEqual(['missed'])
        expect(plan.notCovered).toEqual(['a'])
    })

    it('keeps prerequisite-only stubs in the chain but never uses them as facts', () => {
        const input = buildStoryInput(rows[2]!, rows, summaryRows, [])
        expect(input.index.get('c')).toEqual(['a', 'b'])
        expect(input.facts.has('a')).toBe(false)
        expect(input.facts.get('b')?.keyCharacters).toEqual([])
    })
})

describe('aiRecapsAvailable', () => {
    it('needs a key and the switch not off', () => {
        expect(aiRecapsAvailable({ anthropicApiKey: 'sk-test', aiRecapsEnabled: true })).toBe(true)
        expect(aiRecapsAvailable({ anthropicApiKey: 'sk-test', aiRecapsEnabled: 'false' })).toBe(false)
        expect(aiRecapsAvailable({ anthropicApiKey: '', aiRecapsEnabled: true })).toBe(false)
        expect(aiRecapsAvailable({ anthropicApiKey: undefined })).toBe(false)
    })

    it('parses the switch from env strings', () => {
        for (const off of [false, 'false', '0', 'off', 'no', 0]) expect(parseEnabled(off), String(off)).toBe(false)
        for (const on of [true, 'true', '1', 'yes', undefined]) expect(parseEnabled(on), String(on)).toBe(true)
    })
})
