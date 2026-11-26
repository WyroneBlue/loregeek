import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
    emptyRound,
    indexFromRows,
    parseAnswerResult,
    phaseQuizState,
    phaseQuizSummaries,
    QUIZ_INDEX_COLUMNS,
    QUIZ_QUESTION_COLUMNS,
    questionsFromRows,
    recordAnswer,
    resolveContainsSpoilers,
    retryRound,
    roundQuestions,
    shouldCollapseReview,
    sortTitles,
    type QuizAnswerResult,
} from '#shared/catalog'
import { mcuTitles } from '~/data/catalog'
import { phaseStatusText, unlockNextText } from '~/utils/quizCopy'
import { formatTimeAgoIntl } from '~/utils/format'
import { quizQuestions } from '../../server/data/quiz'
import { reviewerFromProfile } from '../../server/utils/reviews'

const ROOT = resolve(import.meta.dirname, '../..')
const ordered = sortTitles(mcuTitles, 'release')
const index = quizQuestions.map(q => ({ id: q.id, title_slug: q.title_slug }))
const titleOf = (slug: string) => mcuTitles.find(title => title.slug === slug)?.title ?? slug
/** Fake t: "key|json" so tests can see every interpolated value. */
const t = (key: string, values?: Record<string, unknown>) => `${key}|${JSON.stringify(values ?? {})}`

function summary(phase: string, watched: readonly string[]) {
    const found = phaseQuizSummaries(index, ordered, new Set(watched)).find(entry => entry.phase === phase)
    if (!found) throw new Error(`no summary for ${phase}`)
    return found
}

describe('quiz hub: unlocks per watched title', () => {
    it('counts all questions per phase and unlocks only those of watched titles (soeRZ: 3 van 8)', () => {
        const p1 = summary('Phase 1', ['iron-man', 'the-incredible-hulk'])
        expect(p1).toMatchObject({ total: 8, unlocked: 3, nextSlug: 'thor', nextCount: 1 })
        expect(phaseQuizState(p1)).toBe('open')
    })

    it('a phase without watched titles is locked and names its first title with questions', () => {
        const p2 = summary('Phase 2', ['iron-man'])
        expect(p2).toMatchObject({ unlocked: 0, nextSlug: 'iron-man-3' })
        expect(phaseQuizState(p2)).toBe('locked')
        expect(summary('Phase 3', []).nextSlug).toBe('captain-america-civil-war')
    })

    it('a phase without questions is empty (Fase 6: "Nog geen vragen")', () => {
        const p6 = summary('Phase 6', [])
        expect(p6.total).toBe(0)
        expect(phaseQuizState(p6)).toBe('empty')
        expect(phaseStatusText(p6, t, titleOf)).toBe('quiz.noQuestions|{}')
    })

    it('a round holds only unlocked questions of that phase, in title order', () => {
        const round = roundQuestions(index, ordered, 'Phase 1', new Set(['the-incredible-hulk', 'iron-man', 'thor-ragnarok']))
        expect(round.map(q => q.title_slug)).toEqual(['iron-man', 'iron-man', 'the-incredible-hulk'])
        expect(roundQuestions(index, ordered, 'Phase 2', new Set(['iron-man']))).toEqual([])
    })
})

describe('quiz hub: locked copy never names unwatched titles beyond the next one', () => {
    it('names only nextSlug, for every phase and several watch states', () => {
        const states: string[][] = [[], ['iron-man'], ['iron-man', 'the-incredible-hulk', 'thor'], ordered.slice(0, 20).map(title => title.slug)]
        const slugsWithQuestions = new Set(index.map(q => q.title_slug))
        for (const watched of states) {
            for (const entry of phaseQuizSummaries(index, ordered, new Set(watched))) {
                const texts = [phaseStatusText(entry, t, titleOf), unlockNextText(entry, 'Fase', t, titleOf) ?? '']
                const named = [...slugsWithQuestions].filter(slug => !watched.includes(slug) && texts.some(text => text.includes(`"${titleOf(slug)}"`)))
                expect(named.length <= 1, `${entry.phase}: ${named.join(', ')}`).toBe(true)
                if (named.length === 1) expect(named[0]).toBe(entry.nextSlug)
            }
        }
    })

    it('the locked copy is "0 van 6 vrij · Kijk eerst Iron Man 3"', () => {
        expect(phaseStatusText(summary('Phase 2', []), t, titleOf)).toBe('quiz.lockedNext|{"unlocked":0,"total":6,"title":"Iron Man 3"}')
    })
})

describe('quiz round: first-attempt-only XP in the client state', () => {
    const first = (correct: boolean): QuizAnswerResult => ({ correct, correctOption: 1, firstAttempt: true, xpAwarded: correct ? 25 : 0 })
    const retry = (correct: boolean): QuizAnswerResult => ({ correct, correctOption: 1, firstAttempt: false, xpAwarded: 0 })

    it('a correct first attempt adds 25 XP once', () => {
        const round = recordAnswer(emptyRound(), 1, 1, first(true))
        expect(round).toMatchObject({ xp: 25, correct: 1 })
    })

    it('a wrong first attempt and a correct retry add nothing', () => {
        let round = recordAnswer(emptyRound(), 1, 0, first(false))
        expect(round.xp).toBe(0)
        round = recordAnswer(retryRound(), 1, 1, retry(true))
        expect(round).toMatchObject({ xp: 0, correct: 1 })
    })

    it('"Opnieuw" never earns XP, even if the server wrongly reported XP on a non-first attempt', () => {
        const round = recordAnswer(retryRound(), 1, 1, { correct: true, correctOption: 1, firstAttempt: false, xpAwarded: 25 })
        expect(round.xp).toBe(0)
        expect(retryRound()).toEqual({ answers: [], xp: 0, correct: 0 })
    })

    it('counts only XP the server actually wrote (first attempt, XP row already existed)', () => {
        expect(recordAnswer(emptyRound(), 1, 1, { correct: true, correctOption: 1, firstAttempt: true, xpAwarded: 0 }).xp).toBe(0)
    })

    it('parses fn_answer_quiz results defensively', () => {
        expect(parseAnswerResult({ correct: true, correct_option: 2, first_attempt: true, xp_awarded: 25 })).toEqual({ correct: true, correctOption: 2, firstAttempt: true, xpAwarded: 25 })
        expect(parseAnswerResult({ correct: true })).toBeNull()
        expect(parseAnswerResult(null)).toBeNull()
    })
})

describe('quiz columns (build plan 8.6): explicit, never the answer column', () => {
    const migration = readFileSync(join(ROOT, 'supabase/migrations/20261127000000_loregeek_redesign.sql'), 'utf8')
    const granted = migration.match(/grant select \(([^)]+)\) on quiz_questions to anon, authenticated/)?.[1]?.split(',').map(c => c.trim()) ?? []

    it('reads the column grant from the migration', () => {
        expect(granted).toEqual(['id', 'franchise_id', 'title_id', 'question', 'options', 'difficulty'])
    })

    for (const [name, columns] of [['QUIZ_INDEX_COLUMNS', QUIZ_INDEX_COLUMNS], ['QUIZ_QUESTION_COLUMNS', QUIZ_QUESTION_COLUMNS]] as const) {
        it(`${name} only names granted columns (plus the titles embed)`, () => {
            expect(columns).not.toContain('*')
            expect(columns).not.toMatch(/correct/)
            const own = columns.replace(/titles\([^)]*\)/g, '').split(',').map(c => c.trim()).filter(Boolean)
            for (const column of own) expect(granted).toContain(column)
        })
    }

    it('the quiz composable selects only through those constants', () => {
        const source = readFileSync(join(ROOT, 'app/composables/useQuiz.ts'), 'utf8')
        expect(source).not.toMatch(/select\(\s*['"`]\*/)
        expect([...source.matchAll(/from\('quiz_questions'\)\.select\(([^)]+)\)/g)].map(m => m[1])).toEqual(['QUIZ_INDEX_COLUMNS', 'QUIZ_QUESTION_COLUMNS'])
    })

    it('no file in app/ or shared/ mentions the answer column or imports the quiz data', () => {
        const offenders: string[] = []
        const walk = (dir: string) => {
            for (const entry of readdirSync(dir)) {
                const path = join(dir, entry)
                if (statSync(path).isDirectory()) walk(path)
                else if (/\.(vue|ts|json)$/.test(entry)) {
                    const text = readFileSync(path, 'utf8')
                    if (text.includes('correct_index') || /from\s+['"][^'"]*(quiz-questions\.json|server\/data\/quiz)/.test(text)) offenders.push(path)
                }
            }
        }
        walk(join(ROOT, 'app'))
        for (const file of readdirSync(join(ROOT, 'shared/catalog'))) {
            const text = readFileSync(join(ROOT, 'shared/catalog', file), 'utf8')
            if (text.includes('correct_index')) offenders.push(`shared/catalog/${file}`)
        }
        expect(offenders).toEqual([])
    })

    it('maps rows with the titles embed', () => {
        expect(indexFromRows([{ id: 3, title_id: 9, titles: { slug: 'thor' } }, { id: 4, titles: null }])).toEqual([{ id: 3, title_slug: 'thor' }])
        expect(questionsFromRows([{ id: 3, question: 'Q?', options: ['a', 'b'], titles: [{ slug: 'thor' }] }])).toEqual([{ id: 3, title_slug: 'thor', question: 'Q?', options: ['a', 'b'] }])
    })
})

describe('reviews: spoiler collapse rule', () => {
    const orderedSlugs = ['iron-man', 'the-incredible-hulk', 'iron-man-2', 'thor']
    const viewer = (watched: string[]) => ({ watched: new Set(watched), orderedSlugs })
    const spoiler = { title_slug: 'the-incredible-hulk', contains_spoilers: true }

    it('collapses for a viewer who has not watched the title (guest)', () => {
        expect(shouldCollapseReview(spoiler, viewer([]))).toBe(true)
        expect(shouldCollapseReview(spoiler, viewer(['iron-man']))).toBe(true)
    })

    it('collapses for a viewer who misses a later title', () => {
        expect(shouldCollapseReview(spoiler, viewer(['iron-man', 'the-incredible-hulk', 'thor']))).toBe(true)
    })

    it('opens for a viewer who watched the title and everything after it', () => {
        expect(shouldCollapseReview(spoiler, viewer(['the-incredible-hulk', 'iron-man-2', 'thor']))).toBe(false)
    })

    it('never collapses a review without spoilers', () => {
        expect(shouldCollapseReview({ ...spoiler, contains_spoilers: false }, viewer([]))).toBe(false)
    })

    it('ignores the viewer spoiler-filter setting (reviewer decision)', () => {
        for (const spoilerFilterOn of [true, false]) {
            const withFilter = { ...viewer([]), spoilerFilterOn }
            expect(shouldCollapseReview(spoiler, withFilter)).toBe(true)
        }
    })
})

describe('reviews: contains_spoilers = author switch OR classifier estimate', () => {
    it.each([
        [false, null, false],
        [false, false, false],
        [false, true, true],
        [true, null, true],
        [true, false, true],
        [true, true, true],
    ] as const)('author %s, estimate %s -> %s', (author, estimate, expected) => {
        expect(resolveContainsSpoilers(author, estimate)).toBe(expected)
    })

    it('the classifier is asked for status + estimate in one call, and spoilers never reject', () => {
        const source = readFileSync(join(ROOT, 'server/utils/moderation.ts'), 'utf8')
        // Hardening 2: no separate estimate call; clean reviews go through classifyWithAI too.
        expect(source).not.toContain('estimateSpoilersWithAI')
        expect(source).toContain('return classify(body, locale, context)')
        expect(source).toMatch(/contains_spoilers: \{ type: 'boolean' \}/)
        expect(source).toContain('Spoilers are never a reason to reject or flag.')
    })
})

describe('reviews: reviewer fields', () => {
    it('keeps only display_name, username and avatar_url', () => {
        expect(reviewerFromProfile({ display_name: 'Noor', username: 'noor', avatar_url: '/a.jpg', city: 'Utrecht', is_admin: true, id: 'x' }))
            .toEqual({ display_name: 'Noor', username: 'noor', avatar_url: '/a.jpg' })
        expect(reviewerFromProfile(null)).toEqual({ display_name: null, username: null, avatar_url: null })
    })
})

describe('time ago', () => {
    it('uses the largest whole unit', () => {
        const now = new Date('2026-11-26T12:00:00Z')
        expect(formatTimeAgoIntl(new Date('2026-11-12T12:00:00Z'), 'nl', now)).toBe('2 weken geleden')
        expect(formatTimeAgoIntl(new Date('2026-10-20T12:00:00Z'), 'en', now)).toBe('1 month ago')
    })
})
