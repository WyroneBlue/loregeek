import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Phase 13: the native bridges (home-screen widget). Android is simulated
 * with window.__LOREGEEK_NATIVE_STUB__ (honoured only by E2E builds): the web
 * plugin implementations record what they are sent. SpoilerGuard is only a
 * link to its website (tests/e2e/spoilerguard-link.spec.ts).
 * The clock is fixed to 26 November 2026 (Doomsday comes out 18 December).
 */

const TODAY = new Date('2026-11-26T12:00:00')

async function setup(page: Page, storage: Record<string, string> = {}) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.setFixedTime(TODAY)
    await page.addInitScript((storage) => {
        window.__LOREGEEK_NATIVE_STUB__ = { platform: 'android', calls: [] }
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        localStorage.setItem('loregeek:locale', JSON.stringify('nl'))
        localStorage.setItem('loregeek:onboarding', JSON.stringify({ step: 5, completed: true }))
        for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value)
    }, storage)
}

test.describe('android (stubbed plugins)', () => {
    test('the widget gets a spoiler-safe payload', async ({ page }) => {
        await setup(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: { 'iron-man': { status: 'watched', at: '2026-11-24T10:00:00.000Z' } }, ticks: 0 }) })
        await page.goto('/')
        await expect.poll(() => page.evaluate(() => window.__LOREGEEK_NATIVE_STUB__?.widget?.next?.slug ?? null), { timeout: 6000 }).toBe('the-incredible-hulk')
        const widget = await page.evaluate(() => window.__LOREGEEK_NATIVE_STUB__?.widget)
        expect(widget?.labels.next).toBe('Kijk hierna')
        expect(widget?.release).toMatchObject({ slug: 'avengers-doomsday', date: '2026-12-18' })
        expect(JSON.stringify(widget)).not.toMatch(/overview|characters|backdrop/)
    })
})
