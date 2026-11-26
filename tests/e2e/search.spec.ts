import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/** Phase 7: search as a guest. Mobile screen, desktop dropdown, no-result state. */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const NL = { 'lorely:settings': JSON.stringify({ language: 'nl' }) }
const PROGRESS = { 'iron-man': 'watched', 'iron-man-3': 'queued' } as const

async function seed(page: Page) {
    await page.addInitScript(({ extra, progress }) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const at = '2026-11-26T00:00:00.000Z'
        const entries = Object.fromEntries(Object.entries(progress).map(([slug, status]) => [slug, { status, at }]))
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries, ticks: 0 }))
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value)
    }, { extra: NL, progress: PROGRESS })
}

const settle = (page: Page) => page.waitForTimeout(300)

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('typing shows results with status; tapping opens the title page', async ({ page }) => {
        await seed(page)
        await page.goto('/search')
        const field = page.getByRole('searchbox')
        await expect(field).toBeFocused()
        await field.fill('iron')
        const rows = page.getByTestId('search-result')
        await expect(rows).toHaveCount(4)
        await expect(rows.nth(0)).toContainText('Iron Man')
        await expect(rows.nth(0)).toContainText('2008 · Film · Fase 1')
        await expect(rows.nth(0)).toContainText('Gezien')
        await expect(rows.nth(2)).toContainText('In wachtrij')
        await expect(page.getByRole('heading', { name: 'Titels · 4' })).toBeVisible()
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase7-results-390.png` })
        await rows.nth(1).click()
        await expect(page).toHaveURL(/\/title\/iron-man-2$/)
    })

    test('no result: did-you-mean, mode hint and switching to Alles', async ({ page }) => {
        await seed(page)
        await page.goto('/search?q=wolverne')
        await expect(page.getByTestId('search-empty')).toBeVisible()
        await expect(page.getByTestId('search-suggestion')).toContainText("Bedoelde je 'Deadpool & Wolverine'?")
        await expect(page.getByTestId('search-multiverse')).toContainText('Ook in Multiverse')
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase7-noresult-390.png` })

        // A title that only exists in Alles gets the mode hint with a switch.
        await page.getByRole('searchbox').fill('Jessica Jones')
        const hint = page.getByTestId('search-mode-hint')
        await expect(hint).toContainText('Ook in Alles')
        await hint.getByRole('button', { name: 'Schakel naar Alles' }).click()
        await expect(page.getByTestId('search-result').first()).toContainText('Jessica Jones')
    })
})

test.describe('desktop 1280', () => {
    test.use({ viewport: { width: 1280, height: 800 } })

    test('dropdown: arrows, Enter opens, Esc closes', async ({ page }) => {
        await seed(page)
        await page.goto('/timeline')
        const combo = page.getByRole('combobox')
        await combo.click()
        await combo.fill('iron')
        const dropdown = page.getByTestId('search-dropdown')
        await expect(dropdown).toBeVisible()
        await expect(page.getByRole('option')).toHaveCount(4)
        await expect(combo).toHaveAttribute('aria-expanded', 'true')
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase7-dropdown-1280.png` })

        await page.keyboard.press('Escape')
        await expect(dropdown).toBeHidden()
        await page.keyboard.press('ArrowDown')
        await expect(dropdown).toBeVisible()
        await page.keyboard.press('ArrowDown')
        await expect(page.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true')
        await page.keyboard.press('ArrowUp')
        await expect(page.getByRole('option').nth(0)).toHaveAttribute('aria-selected', 'true')
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(/\/title\/iron-man-2$/)
    })

    test('"see all results" goes to /search?q=', async ({ page }) => {
        await seed(page)
        await page.goto('/timeline')
        const combo = page.getByRole('combobox')
        await combo.fill('iron')
        await page.getByTestId('search-see-all').click()
        await expect(page).toHaveURL(/\/search\?q=iron$/)
        await expect(page.getByTestId('search-result')).toHaveCount(4)
    })

    test('no result in the dropdown offers all results', async ({ page }) => {
        await seed(page)
        await page.goto('/timeline')
        await page.getByRole('combobox').fill('zzzzqq')
        await expect(page.getByTestId('search-dropdown')).toContainText('Niets gevonden')
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(/\/search\?q=zzzzqq$/)
        await expect(page.getByTestId('search-empty')).toBeVisible()
    })
})
