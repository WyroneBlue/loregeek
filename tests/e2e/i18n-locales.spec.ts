import { expect, test } from './fixtures'
import { freshDevice, trackErrors } from './supabaseStub'

/**
 * Phase 15: every shipped locale renders /timeline and /settings without raw
 * message keys, and Arabic flips the document to right-to-left.
 */

const LOCALES = ['en', 'nl', 'es', 'pt', 'it', 'tr', 'ar', 'zh', 'ja'] as const
const RAW_KEY = /\b(?:common|nav|components|home|auth|onboarding|timeline|social|profile|title|quiz|explore|search|plan|share|phone|settings|spoiler)\.[a-z][A-Za-z]+(?:\.[A-Za-z]+)*\b/

test.describe('locales render without raw keys', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    for (const code of LOCALES) {
        test(`${code}: /timeline and /settings show no raw message keys`, async ({ page }) => {
            const errors = trackErrors(page)
            await freshDevice(page, { 'loregeek:locale': JSON.stringify(code) })

            for (const path of ['/timeline', '/settings']) {
                await page.goto(path)
                await expect(page.locator('html')).toHaveAttribute('lang', code)
                await expect(page.locator('html')).toHaveAttribute('dir', code === 'ar' ? 'rtl' : 'ltr')
                await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
                await page.waitForTimeout(300)
                const text = await page.locator('body').innerText()
                expect(text.match(RAW_KEY)?.[0], `raw key on ${path} in ${code}`).toBeUndefined()
            }
            expect(errors).toEqual([])
        })
    }
})
