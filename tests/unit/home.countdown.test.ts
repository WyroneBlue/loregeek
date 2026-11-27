import { describe, expect, it } from 'vitest'
import { buildPrerequisiteIndex, countdownTo } from '#shared/catalog'
import { contextSummaries, mcuTitles } from '~/data/catalog'

const title = (slug: string) => {
    const found = mcuTitles.find(t => t.slug === slug)
    if (!found) throw new Error(`no title ${slug}`)
    return found
}
const index = buildPrerequisiteIndex(contextSummaries)
const today = new Date(2026, 10, 27)

describe('home countdown: key-art gate (spoiler)', () => {
    it('counts down to Doomsday', () => {
        const countdown = countdownTo(mcuTitles, today, index, new Set(), title('iron-man'))
        expect(countdown?.title.slug).toBe('avengers-doomsday')
        expect(countdown?.days).toBeGreaterThan(0)
    })

    it('hides the upcoming key art for an early viewer (Fase 1)', () => {
        expect(countdownTo(mcuTitles, today, index, new Set(), title('iron-man'))?.showArt).toBe(false)
        expect(countdownTo(mcuTitles, today, index, new Set(), title('the-incredible-hulk'))?.showArt).toBe(false)
    })

    it('shows it once the viewer reached that phase (Fase 6) or finished', () => {
        const phase6 = mcuTitles.find(t => t.phase === 'Phase 6' && t.slug !== 'avengers-doomsday')
        expect(phase6).toBeDefined()
        expect(countdownTo(mcuTitles, today, index, new Set(), phase6!)?.showArt).toBe(true)
        expect(countdownTo(mcuTitles, today, index, new Set(), null)?.showArt).toBe(true)
    })
})
