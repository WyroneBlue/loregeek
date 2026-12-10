import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { z } from 'zod'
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
} from '#shared/schemas'
import { quizQuestionsSchema, spoilerTermsSchema } from '#shared/schemas/quizQuestion'
import * as catalog from '~/data/catalog'
import { quizQuestions, spoilerTerms } from '../../server/data/quiz'

const dataDir = fileURLToPath(new URL('../../data/', import.meta.url))
const readJson = (file: string): unknown => JSON.parse(readFileSync(dataDir + file, 'utf8'))

const FILES: Record<string, z.ZodType> = {
    'mcu-titles.json': mcuTitlesSchema,
    'multiverse-titles.json': multiverseTitlesSchema,
    'locations.json': locationsSchema,
    'context-summaries.json': contextSummariesSchema,
    'key-moments.json': keyMomentsSchema,
    'quiz-questions.json': quizQuestionsSchema,
    'retcons-seed.json': retconsSchema,
    'ticket-providers-seed.json': ticketProvidersSchema,
    'universes.json': universesSchema,
    'timeline-branches.json': timelineBranchesSchema,
    'badges-seed.json': badgesSchema,
    'spoiler-terms.json': spoilerTermsSchema,
}

const OLD_SLUGS = [
    'x-men-fox', 'x2-x-men-united-fox', 'x-men-the-last-stand-fox', 'x-men-origins-wolverine-fox',
    'x-men-first-class-fox', 'the-wolverine-fox', 'x-men-days-of-future-past', 'deadpool',
    'x-men-apocalypse-fox', 'logan', 'deadpool-2', 'dark-phoenix-fox', 'the-new-mutants-fox',
    'venom', 'venom-let-there-be-carnage', 'morbius', 'madame-web', 'venom-the-last-dance',
]

describe('data files', () => {
    it('has a schema for every file in data/', () => {
        const files = readdirSync(dataDir).filter(f => f.endsWith('.json')).sort()
        expect(files).toEqual(Object.keys(FILES).sort())
    })

    for (const [file, schema] of Object.entries(FILES)) {
        it(`${file} parses`, () => {
            const result = schema.safeParse(readJson(file))
            expect(result.success ? [] : result.error.issues).toEqual([])
        })
    }
})

describe('referential integrity', () => {
    const allSlugs = new Set([...catalog.mcuTitles, ...catalog.multiverseTitles].map(t => t.slug))

    it('has unique slugs across both title files', () => {
        expect(allSlugs.size).toBe(catalog.mcuTitles.length + catalog.multiverseTitles.length)
    })

    it('has no duplicate tmdb ids across both title files (seasons of one series share an id)', () => {
        const ids = [...catalog.mcuTitles, ...catalog.multiverseTitles].map(t => `${t.tmdb_id}:${t.season_number ?? 1}`)
        expect(new Set(ids).size).toBe(ids.length)
    })

    it('only references existing slugs', () => {
        const referenced: Array<[string, string]> = []
        const add = (source: string, slugs: readonly (string | null)[]) => {
            for (const slug of slugs) if (slug !== null) referenced.push([source, slug])
        }
        for (const t of [...catalog.mcuTitles, ...catalog.multiverseTitles]) add(`retcon ${t.slug}`, t.retcon_mention_slugs ?? [])
        for (const l of catalog.locations) add(`location ${l.id}`, [...l.title_slugs, l.spoiler_after_slug])
        for (const u of catalog.universes) add(`universe ${u.code}`, u.title_slugs)
        for (const b of catalog.timelineBranches) add(`branch ${b.id}`, [b.source_title_slug])
        for (const s of catalog.contextSummaries) add(`summary ${s.title_slug}`, [s.title_slug, ...s.prerequisite_slugs])
        for (const k of catalog.keyMoments) add(`moments ${k.title_slug}`, [k.title_slug])
        for (const q of quizQuestions) add(`quiz ${q.id}`, [q.title_slug])
        for (const r of catalog.retcons) add('retcon seed', [r.source_slug, r.affected_slug])
        for (const [term, slug] of Object.entries(spoilerTerms)) add(`term ${term}`, [slug])
        for (const badge of catalog.badges) {
            const rule = badge.rule
            if ('slugs' in rule) add(`badge ${badge.code}`, rule.slugs)
            if (rule.type === 'universe_count') add(`badge ${badge.code}`, Object.values(rule.universes).flat())
        }
        expect(referenced.filter(([, slug]) => !allSlugs.has(slug))).toEqual([])
    })

    it('no longer uses any of the 18 renamed slugs', () => {
        const raw = Object.keys(FILES).map(file => readFileSync(dataDir + file, 'utf8')).join('\n')
        expect(OLD_SLUGS.filter(slug => raw.includes(`"${slug}"`))).toEqual([])
    })

    it('keeps quiz phases in line with their titles', () => {
        const phaseOf = new Map(catalog.mcuTitles.map(t => [t.slug, t.phase]))
        expect(quizQuestions.filter(q => phaseOf.get(q.title_slug) !== q.phase).map(q => q.id)).toEqual([])
    })

    it('gives badges and recaps unique keys', () => {
        expect(new Set(catalog.badges.map(b => b.code)).size).toBe(catalog.badges.length)
        expect(new Set(catalog.badges.map(b => b.sort_order)).size).toBe(catalog.badges.length)
        expect(new Set(catalog.contextSummaries.map(s => s.title_slug)).size).toBe(catalog.contextSummaries.length)
        expect(new Set(quizQuestions.map(q => q.id)).size).toBe(quizQuestions.length)
    })
})
