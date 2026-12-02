import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Phase 6: watch plan ("Kijkplan") and "Direct instappen", as a guest.
 * Supabase is stubbed by the fixture. The clock is fixed to Thursday
 * 26 November 2026, so 7 titles + the goal at 3 a week on Mon/Wed/Fri end on
 * Monday 14 December.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const TODAY = new Date('2026-11-26T12:00:00')

async function seed(page: Page, entries: Record<string, 'watched'>) {
    await page.clock.setFixedTime(TODAY)
    await page.addInitScript((entries) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const at = '2026-11-24T10:00:00.000Z'
        const data = Object.fromEntries(Object.entries(entries).map(([slug, status]) => [slug, { status, at }]))
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries: data, ticks: 0 }))
    }, entries)
    await page.route('**/api/tmdb/**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ directors: [], cast: [], episodeCount: null, videos: [] }) }))
}

function trackErrors(page: Page) {
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    return errors
}

const openDialog = (page: Page) => page.locator('dialog[open]')
const shot = (page: Page, name: string) => (SCRATCHPAD ? page.screenshot({ path: `${SCRATCHPAD}/phase6-${name}.png`, fullPage: true }) : Promise.resolve())

/** Not a primary button: no accent background on the "Direct instappen" control. */
async function expectNotPrimary(page: Page, testId: string) {
    const control = page.getByTestId(testId)
    await expect(control).toBeVisible()
    expect(await control.getAttribute('data-variant')).not.toBe('primary')
    const background = await control.evaluate(el => getComputedStyle(el).backgroundColor)
    expect(['rgba(0, 0, 0, 0)', 'transparent']).toContain(background)
}

for (const width of [390, 1280]) {
    test.describe(`width ${width}`, () => {
        test.use({ viewport: { width, height: width === 390 ? 844 : 900 } })

        test('jump-in sheet -> plan with 7 titles + goal -> home shows the plan', async ({ page }) => {
            const errors = trackErrors(page)
            await seed(page, { 'iron-man': 'watched' })
            await page.goto('/title/black-panther')

            await expect(page.getByTestId('open-jump-in')).toContainText('Start at Black Panther')
            await page.getByTestId('open-jump-in').click()
            const sheet = openDialog(page)
            await expect(sheet).toHaveAttribute('data-step', 'choose')
            await expect(sheet).toContainText('Start here?')
            await expect(sheet).toContainText('Black Panther builds on 7 titles you haven\'t watched yet.')
            await expect(sheet.getByTestId('jump-in-plan')).toHaveText('Make a watch plan · 8 titles')
            await expect(sheet.getByTestId('jump-in-plan')).toHaveAttribute('data-variant', 'primary')
            // "Direct instappen" is a text link, never a primary button.
            await expectNotPrimary(page, 'jump-in-direct')
            await expect(sheet.locator('[data-variant="primary"]')).toHaveCount(1)
            await shot(page, `jump-in-${width}`)

            await sheet.getByTestId('jump-in-plan').click()
            await expect(page).toHaveURL(/\/plan\/new\?target=black-panther$/)
            await expect(page.getByTestId('plan-item')).toHaveCount(7)
            await expect(page.getByTestId('plan-item').first()).toHaveAttribute('data-slug', 'thor')
            await expect(page.getByTestId('plan-goal')).toHaveAttribute('data-slug', 'black-panther')
            await expect(page.locator('[data-slug="iron-man"]')).toHaveCount(0)
            await expect(page.getByRole('radio', { name: 'Everything it needs · 7' })).toHaveAttribute('aria-checked', 'true')
            await expect(page.getByRole('radio', { name: 'Only the direct ones · 1' })).toBeVisible()
            await expect(page.getByTestId('plan-pace')).toHaveText('3 a week')
            await expect(page.getByTestId('plan-finish-date')).toHaveText('Done on Mon, December 14')
            await expect(page.getByTestId('plan-reminder-summary')).toHaveText('Mon, Wed, and Fri at 20:00')
            await expect(page.locator('main [data-variant="primary"]')).toHaveCount(1)
            await expectNotPrimary(page, 'plan-direct')
            await shot(page, `plan-${width}`)

            // Scope "direct" is the first level only.
            await page.getByRole('radio', { name: 'Only the direct ones · 1' }).click()
            await expect(page.getByTestId('plan-item')).toHaveCount(1)
            await page.getByRole('radio', { name: 'Everything it needs · 7' }).click()
            await expect(page.getByTestId('plan-item')).toHaveCount(7)

            await page.getByTestId('plan-start').click()
            await expect(page).toHaveURL(/\/$/)
            await expect(page.getByTestId('next-up-title')).toHaveText('Thor')
            await expect(page.getByTestId('next-up')).toContainText('Up next · Watch plan Black Panther, 1 of 8')
            await expect(page.getByTestId('plan-card')).toContainText('Watch plan · Black Panther')
            await expect(page.getByTestId('plan-finish')).toHaveText('Black Panther on Mon, December 14')
            await expect(page.getByTestId('plan-week-day')).toHaveCount(7)
            // Thursday 26 November: Friday is the one planned day left this week.
            await expect(page.locator('[data-testid="plan-week-day"][data-state="planned"]')).toHaveCount(1)
            await expect(page.getByTestId('plan-week-day').nth(4)).toHaveAttribute('data-state', 'planned')
            await expect(page.getByTestId('countdown-readiness')).toHaveText('8 titles to go before Doomsday')
            const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('loregeek:plan') ?? 'null'))
            expect(stored.plan).toMatchObject({ targetSlug: 'black-panther', scope: 'all', perWeek: 3, reminderDays: [1, 3, 5], reminderTime: '20:00', status: 'active' })
            await page.waitForTimeout(4500) // let the toast go before the screenshot
            await shot(page, `home-plan-${width}`)

            // The hero follows the plan: marking Thor moves it to the next plan title.
            await page.getByTestId('next-up-watched').click()
            await expect(page.getByTestId('next-up-title')).toHaveText('Captain America: The First Avenger')
            await expect(page.getByTestId('next-up')).toContainText('2 of 8')
            expect(errors).toEqual([])
        })

        test('"Direct instappen": confirm, Hier ben je moves, earlier titles stay open, "Previously" opens after the jump, undo', async ({ page }) => {
            const errors = trackErrors(page)
            await seed(page, { 'iron-man': 'watched' })
            await page.goto('/title/black-panther')
            // The chain has recap texts, so the row is there before the jump too (per title without AI).
            await expect(page.getByTestId('title-heading')).toHaveText('Black Panther')
            await expect(page.getByTestId('open-recap')).toContainText(/Per title · \d+ recaps/)

            await page.getByTestId('open-jump-in').click()
            await openDialog(page).getByTestId('jump-in-direct').click()

            const sheet = openDialog(page)
            await expect(sheet).toHaveAttribute('data-step', 'confirm')
            await expect(sheet).toContainText('Jump straight in?')
            await expect(sheet).toContainText('“You are here” moves to Black Panther')
            await expect(sheet).toContainText('The 7 titles stay open in your list; they don\'t count as skipped')
            await expect(sheet).toContainText('Then you\'ll see the recaps of what you missed')
            await expect(sheet.getByTestId('jump-in-confirm-plan')).toHaveAttribute('data-variant', 'primary')
            await expect(sheet.getByTestId('jump-in-confirm')).toHaveAttribute('data-variant', 'ghost')
            await shot(page, `direct-${width}`)

            await sheet.getByTestId('jump-in-confirm').click()
            expect(await page.evaluate(() => localStorage.getItem('loregeek:jump-in-target'))).toBe('"black-panther"')

            // "Previously" opens by itself on the target: without AI the per-title list, everything in it.
            const recap = page.getByTestId('recap-sheet')
            await expect(recap).toBeVisible()
            await expect(recap).toHaveAttribute('data-tab', 'per_title')
            await expect(recap.getByTestId('recap-items').getByRole('listitem')).toHaveCount(8)
            await expect(recap.getByRole('button', { name: /Missed only · 7/ })).toBeVisible()
            await expect(recap).toContainText('Also includes titles you haven\'t watched yet.')
            // The "Undo" toast waits until the sheet closes (behind a modal it could not be clicked).
            await expect(page.getByRole('status', { name: 'Notifications' })).not.toContainText('You start at Black Panther')
            await recap.getByRole('button', { name: 'Done' }).click()
            await expect(openDialog(page)).toHaveCount(0)
            await expect(page.getByRole('status', { name: 'Notifications' })).toContainText('You start at Black Panther')

            // Timeline: "Hier ben je" is Black Panther, earlier titles stay open (not skipped).
            await page.goto('/timeline')
            const here = page.locator('[data-testid="title-row"]:has([data-testid="here-marker"])')
            await expect(here).toHaveAttribute('data-slug', 'black-panther')
            await expect(page.locator('[data-testid="title-row"][data-slug="thor"]')).toHaveAttribute('data-status', 'open')
            await expect(page.locator('[data-testid="title-row"][data-status="skipped"]')).toHaveCount(0)
            expect(errors).toEqual([])
        })
    })
}

test.describe('undo', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('undo after jumping in puts "Hier ben je" back', async ({ page }) => {
        await seed(page, { 'iron-man': 'watched' })
        await page.goto('/title/black-panther')
        await page.getByTestId('open-jump-in').click()
        await openDialog(page).getByTestId('jump-in-direct').click()
        await openDialog(page).getByTestId('jump-in-confirm').click()
        // "Previously" opens first; the "Undo" toast appears once it is closed.
        await page.getByTestId('recap-sheet').getByRole('button', { name: 'Done' }).click()
        await page.getByRole('status', { name: 'Notifications' }).getByRole('button', { name: 'Undo' }).click()
        await expect.poll(() => page.evaluate(() => localStorage.getItem('loregeek:jump-in-target'))).toBeNull()
        await page.goto('/timeline')
        await expect(page.locator('[data-testid="title-row"]:has([data-testid="here-marker"])')).toHaveAttribute('data-slug', 'the-incredible-hulk')
    })
})
