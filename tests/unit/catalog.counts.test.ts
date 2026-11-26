/**
 * Acceptance counts for phase 0 (docs/build-plan.md, section 3).
 * Tests marked "draft content" depend on editorial drafts in docs/content-drafts.md
 * and are green on draft content until the user approves them.
 */
import { describe, expect, it } from 'vitest'
import {
    approxHoursLabel,
    buildPrerequisiteIndex,
    countByPhase,
    directPrerequisites,
    earnedBadgeCodes,
    evaluateBadges,
    findQuizSpoilerLeaks,
    isLocationExtendedVisible,
    isRetconVisible,
    orderIndex,
    prerequisiteChain,
    runtimeTotal,
    titlesForMode,
    titlesInSaga,
    type BadgeContext,
} from '#shared/catalog'
import type { Badge } from '#shared/schemas'
import * as catalog from '~/data/catalog'
import { quizQuestions, spoilerTerms } from '../../server/data/quiz'

const releaseOrder = orderIndex([...catalog.mcuTitles, ...catalog.multiverseTitles], 'release')
const mainStory = titlesForMode(catalog.mcuTitles, 'in_depth')

function badge(code: string): Badge {
    const found = catalog.badges.find(b => b.code === code)
    if (!found) throw new Error(`badge ${code} missing`)
    return found
}

function context(partial: Partial<BadgeContext>): BadgeContext {
    return { watched: new Set(), recapsRead: new Set(), easterEggsFound: new Set(), ...partial }
}

function earned(code: string, ctx: BadgeContext): boolean {
    return earnedBadgeCodes([badge(code)], ctx).includes(code)
}

describe('modes', () => {
    it('Kernfilms / Hoofdverhaal / Alles = 40 / 61 / 68', () => {
        expect(titlesForMode(catalog.mcuTitles, 'simple')).toHaveLength(40)
        expect(mainStory).toHaveLength(61)
        expect(titlesForMode(catalog.mcuTitles, 'extreme')).toHaveLength(68)
    })

    it('Hoofdverhaal per phase is 6 / 7 / 11 / 15 / 13 / 9', () => {
        expect(countByPhase(mainStory)).toEqual({
            'Phase 1': 6, 'Phase 2': 7, 'Phase 3': 11, 'Phase 4': 15, 'Phase 5': 13, 'Phase 6': 9,
        })
    })

    it('Infinity Saga has 24 titles, including Agent Carter', () => {
        const saga = titlesInSaga(catalog.mcuTitles, 'Infinity Saga')
        expect(saga).toHaveLength(24)
        expect(saga.map(t => t.slug)).toContain('agent-carter')
    })
})

describe('multiverse', () => {
    it('27 = Fox 13 + Sony 6 + Raimi 3 + Amazing 2 + Blade 3', () => {
        const counts: Record<string, number> = {}
        for (const t of catalog.multiverseTitles) counts[t.universe_code] = (counts[t.universe_code] ?? 0) + 1
        expect(catalog.multiverseTitles).toHaveLength(27)
        expect(counts).toEqual({ 'fox-verse': 13, 'sony-verse': 6, 'raimi-verse': 3, 'webb-verse': 2, 'blade-verse': 3 })
    })
})

describe('hours', () => {
    it('Alles is "± 363" hours, a lower bound with 5 titles lacking a runtime', () => {
        const total = runtimeTotal(titlesForMode(catalog.mcuTitles, 'extreme'))
        expect(total.missingRuntime).toBe(5)
        expect(total.isLowerBound).toBe(true)
        expect(approxHoursLabel(total)).toBe('± 363')
    })
})

describe('content counts', () => {
    it('badges: 17 = 10 artifacts + 7 milestones, each 200 XP', () => {
        expect(catalog.badges).toHaveLength(17)
        expect(catalog.badges.filter(b => b.category === 'artifact')).toHaveLength(10)
        expect(catalog.badges.filter(b => b.category === 'milestone')).toHaveLength(7)
        expect(catalog.badges.every(b => b.xp === 200)).toBe(true)
    })

    it('recaps: 20 published (the Doomsday stub has no summary)', () => {
        expect(catalog.publishedRecaps).toHaveLength(20)
        expect(catalog.contextSummaries.find(s => s.title_slug === 'avengers-doomsday')?.summary).toBeNull()
    })

    it('locations: 49, each with a safe text', () => {
        expect(catalog.locations).toHaveLength(49)
        expect(catalog.locations.every(l => l.description_safe.length > 0)).toBe(true)
    })

    it('quiz questions: 35', () => {
        expect(quizQuestions).toHaveLength(35)
    })
})

describe('prerequisites', () => {
    const index = buildPrerequisiteIndex(catalog.contextSummaries)

    it('Black Panther chain is 8 titles', () => {
        expect(new Set(prerequisiteChain('black-panther', index))).toEqual(new Set([
            'captain-america-civil-war', 'avengers-age-of-ultron', 'captain-america-the-winter-soldier', 'ant-man',
            'the-avengers', 'iron-man', 'captain-america-the-first-avenger', 'thor',
        ]))
    })

    it('Black Panther chain minus Iron Man is 7, in release order', () => {
        const chain = prerequisiteChain('black-panther', index, { watched: new Set(['iron-man']), order: releaseOrder })
        expect(chain).toEqual([
            'thor', 'captain-america-the-first-avenger', 'the-avengers', 'captain-america-the-winter-soldier',
            'avengers-age-of-ultron', 'ant-man', 'captain-america-civil-war',
        ])
    })

    it('direct prerequisites are the first level only', () => {
        expect(directPrerequisites('black-panther', index)).toEqual(['captain-america-civil-war'])
    })

    it('Doomsday chain is 8 titles (draft content)', () => {
        expect(prerequisiteChain('avengers-doomsday', index)).toHaveLength(8)
    })
})

describe('quiz spoiler terms (draft content)', () => {
    it('no question or option names a term from a later title', () => {
        expect(findQuizSpoilerLeaks(quizQuestions, spoilerTerms, releaseOrder)).toEqual([])
    })

    it('catches the old leaks (FRIDAY/EDITH/KAREN in Iron Man, Mark Ruffalo in The Incredible Hulk)', () => {
        const old = [
            { id: 1, title_slug: 'iron-man', question: 'AI?', options: ['FRIDAY', 'JARVIS', 'EDITH', 'KAREN'] },
            { id: 3, title_slug: 'the-incredible-hulk', question: 'Acteur?', options: ['Mark Ruffalo', 'Edward Norton'] },
        ]
        const leaks = findQuizSpoilerLeaks(old, spoilerTerms, releaseOrder).map(l => l.term).sort()
        expect(leaks).toEqual(['EDITH', 'FRIDAY', 'KAREN', 'Mark Ruffalo'])
    })
})

describe('retcon visibility (draft content)', () => {
    const hulk = catalog.mcuTitles.find(t => t.slug === 'the-incredible-hulk')
    const bnd = catalog.mcuTitles.find(t => t.slug === 'spider-man-brand-new-day')

    it('every title with a retcon note lists the titles it mentions', () => {
        const all = [...catalog.mcuTitles, ...catalog.multiverseTitles]
        expect(all.filter(t => t.retcon_notes !== null && !t.retcon_mention_slugs).map(t => t.slug)).toEqual([])
    })

    it('hides the Hulk note until The Avengers is watched too', () => {
        if (!hulk) throw new Error('hulk missing')
        expect(isRetconVisible(hulk, new Set(['the-incredible-hulk']))).toBe(false)
        expect(isRetconVisible(hulk, new Set(['the-incredible-hulk', 'the-avengers']))).toBe(true)
        expect(isRetconVisible(hulk, new Set(['the-avengers']))).toBe(false)
    })

    it('hides the Brand New Day note until No Way Home is watched, and never names Jean Grey', () => {
        if (!bnd) throw new Error('brand new day missing')
        expect(bnd.retcon_notes).not.toMatch(/Jean Grey|X-Men/)
        expect(isRetconVisible(bnd, new Set(['spider-man-brand-new-day']))).toBe(false)
        expect(isRetconVisible(bnd, new Set(['spider-man-brand-new-day', 'spider-man-no-way-home']))).toBe(true)
    })
})

describe('location visibility (draft content)', () => {
    const vormir = catalog.locations.find(l => l.id === 'vormir')

    it('shows the extended Vormir text only after its spoiler title or with the filter off', () => {
        if (!vormir || !vormir.spoiler_after_slug) throw new Error('vormir missing')
        expect(isLocationExtendedVisible(vormir, { watched: new Set(), spoilerFilterOn: true })).toBe(false)
        expect(isLocationExtendedVisible(vormir, { watched: new Set([vormir.spoiler_after_slug]), spoilerFilterOn: true })).toBe(true)
        expect(isLocationExtendedVisible(vormir, { watched: new Set(), spoilerFilterOn: false })).toBe(true)
    })
})

describe('badge rules', () => {
    const infinitySaga = titlesInSaga(catalog.mcuTitles, 'Infinity Saga').map(t => t.slug)
    const mainSlugs = mainStory.map(t => t.slug)

    it('Infinity Saga needs all 24', () => {
        expect(earned('infinity_saga', context({ watched: new Set(infinitySaga.slice(0, 23)) }))).toBe(false)
        expect(earned('infinity_saga', context({ watched: new Set(infinitySaga) }))).toBe(true)
    })

    it('Multiverse needs titles from 3 universes outside Earth-616', () => {
        const two = new Set(['x-men', 'logan-fox', 'venom-sony'])
        expect(earned('multiverse', context({ watched: two }))).toBe(false)
        expect(earned('multiverse', context({ watched: new Set([...two, 'blade-1998']) }))).toBe(true)
        expect(earned('multiverse', context({ watched: new Set(mainSlugs) }))).toBe(false)
    })

    it('Kenner (lore_master) needs all 20 recaps read', () => {
        const recaps = catalog.publishedRecaps.map(s => s.title_slug)
        expect(earned('lore_master', context({ recapsRead: new Set(recaps.slice(0, 19)) }))).toBe(false)
        expect(earned('lore_master', context({ recapsRead: new Set(recaps) }))).toBe(true)
    })

    it('Hoofdverhaal (completionist) needs all 61; half_way needs 31', () => {
        expect(earned('completionist', context({ watched: new Set(mainSlugs.slice(0, 60)) }))).toBe(false)
        expect(earned('completionist', context({ watched: new Set(mainSlugs) }))).toBe(true)
        expect(earned('half_way', context({ watched: new Set(mainSlugs.slice(0, 30)) }))).toBe(false)
        expect(earned('half_way', context({ watched: new Set(mainSlugs.slice(0, 31)) }))).toBe(true)
    })

    it('Web-Shooters counts the 4 MCU Spider-Man films, not the animated series', () => {
        const rule = badge('web_shooters').rule
        expect(rule.type === 'watch_all' ? rule.slugs : []).toEqual([
            'spider-man-homecoming', 'spider-man-far-from-home', 'spider-man-no-way-home', 'spider-man-brand-new-day',
        ])
    })

    it('first watch, the Watcher and Cap\'s shield', () => {
        const ctx = context({
            watched: new Set(['iron-man', 'the-incredible-hulk', 'iron-man-2', 'thor', 'captain-america-the-first-avenger', 'the-avengers']),
            easterEggsFound: new Set(['the_watcher']),
        })
        const codes = earnedBadgeCodes(catalog.badges, ctx)
        expect(codes).toEqual(expect.arrayContaining(['first_watch', 'watcher_found', 'caps_shield']))
        expect(codes).not.toContain('tesseract')
    })

    it('reports progress per badge', () => {
        const evaluation = evaluateBadges(catalog.badges, context({ watched: new Set(['thor']) }))
        expect(evaluation.find(e => e.badge.code === 'mjolnir')).toMatchObject({ done: 1, total: 4, earned: false })
    })
})
