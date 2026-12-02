import { describe, expect, it } from 'vitest'
import {
    allPhasesSummary,
    freshUnlockedCount,
    MIXED_ROUND_SIZE,
    mixedRoundQuestions,
    phaseQuizSummaries,
    quizTotals,
    seededShuffle,
    sortTitles,
} from '#shared/catalog'
import { mcuTitles } from '~/data/catalog'
import { quizQuestions } from '../../server/data/quiz'

const ordered = sortTitles(mcuTitles, 'release')
const index = quizQuestions.map(q => ({ id: q.id, title_slug: q.title_slug }))
const slugsWithQuestions = [...new Set(index.map(q => q.title_slug))]
const watchedAll = new Set(slugsWithQuestions)

describe('seededShuffle', () => {
    it('gives the same order for the same seed and keeps every item', () => {
        const items = Array.from({ length: 20 }, (_, i) => i)
        expect(seededShuffle(items, 42)).toEqual(seededShuffle(items, 42))
        expect([...seededShuffle(items, 42)].sort((a, b) => a - b)).toEqual(items)
        expect(seededShuffle(items, 42)).not.toEqual(seededShuffle(items, 43))
    })

    it('does not change its input', () => {
        const items = [1, 2, 3, 4]
        seededShuffle(items, 7)
        expect(items).toEqual([1, 2, 3, 4])
    })
})

describe('mixedRoundQuestions', () => {
    it('only offers questions about watched titles', () => {
        const watched = new Set(slugsWithQuestions.slice(0, 2))
        const round = mixedRoundQuestions(index, ordered, watched, new Set(), 1)
        expect(round.length).toBeGreaterThan(0)
        expect(round.every(q => watched.has(q.title_slug))).toBe(true)
    })

    it('is empty when nothing is watched', () => {
        expect(mixedRoundQuestions(index, ordered, new Set(), new Set(), 1)).toEqual([])
    })

    it('caps the round at ten questions', () => {
        expect(index.length).toBeGreaterThan(MIXED_ROUND_SIZE)
        expect(mixedRoundQuestions(index, ordered, watchedAll, new Set(), 1)).toHaveLength(MIXED_ROUND_SIZE)
    })

    it('mixes questions from more than one phase', () => {
        const round = mixedRoundQuestions(index, ordered, watchedAll, new Set(), 3)
        const phases = new Set(round.map(q => ordered.find(t => t.slug === q.title_slug)?.phase))
        expect(phases.size).toBeGreaterThan(1)
    })

    it('puts questions that were never answered first', () => {
        const answered = new Set(index.slice(0, index.length - 3).map(q => q.id))
        const round = mixedRoundQuestions(index, ordered, watchedAll, answered, 5)
        expect(round.slice(0, 3).every(q => !answered.has(q.id))).toBe(true)
        expect(round.slice(3).every(q => answered.has(q.id))).toBe(true)
    })

    it('gives the same set for the same seed', () => {
        const a = mixedRoundQuestions(index, ordered, watchedAll, new Set(), 99).map(q => q.id)
        const b = mixedRoundQuestions(index, ordered, watchedAll, new Set(), 99).map(q => q.id)
        expect(a).toEqual(b)
    })
})

describe('allPhasesSummary', () => {
    it('adds up the phases and names at most one title', () => {
        const watched = new Set(slugsWithQuestions.slice(0, 1))
        const summaries = phaseQuizSummaries(index, ordered, watched)
        const all = allPhasesSummary(summaries)
        expect(all.total).toBe(summaries.reduce((sum, s) => sum + s.total, 0))
        expect(all.unlocked).toBe(summaries.reduce((sum, s) => sum + s.unlocked, 0))
        expect(all.nextSlug).toBe(summaries.find(s => s.nextSlug)?.nextSlug ?? null)
    })

    it('names no title once everything is watched', () => {
        expect(allPhasesSummary(phaseQuizSummaries(index, ordered, watchedAll)).nextSlug).toBeNull()
    })
})

describe('freshUnlockedCount', () => {
    it('counts unlocked questions that were never answered', () => {
        const answered = new Set(index.slice(0, 5).map(q => q.id))
        expect(freshUnlockedCount(index, ordered, watchedAll, answered)).toBe(index.length - 5)
    })
})

describe('quizTotals', () => {
    it('has no score before the first answer', () => {
        expect(quizTotals([])).toEqual({ answered: 0, correct: 0, score: null })
    })

    it('counts first attempts and rounds the score', () => {
        const rows = [{ first_correct: true }, { first_correct: true }, { first_correct: false }]
        expect(quizTotals(rows)).toEqual({ answered: 3, correct: 2, score: 67 })
    })
})
