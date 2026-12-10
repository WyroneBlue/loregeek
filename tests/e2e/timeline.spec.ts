import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * /timeline as a guest (Supabase is stubbed, so there is no session).
 * Progress is seeded through localStorage, exactly like a returning guest.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR

type Seed = Record<string, 'watched' | 'queued' | 'skipped'>

const THREE_WATCHED: Seed = { 'iron-man': 'watched', 'the-incredible-hulk': 'watched', 'iron-man-2': 'watched' }

async function seed(page: Page, entries: Seed, extra: Record<string, string> = {}) {
    await page.addInitScript(({ entries, extra }) => {
        // Only on the first load of this test, so reloads keep what the app wrote.
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const at = '2026-11-26T00:00:00.000Z'
        const data = Object.fromEntries(Object.entries(entries).map(([slug, status]) => [slug, { status, at }]))
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries: data, ticks: 0 }))
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value)
    }, { entries, extra })
}

async function openTimeline(page: Page) {
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    await page.goto('/timeline')
    await expect(page.getByTestId('timeline-list')).toBeVisible()
    return errors
}

/** Lets 150 ms colour transitions finish before a screenshot. */
const settle = (page: Page) => page.waitForTimeout(300)

const row = (page: Page, slug: string) => page.locator(`[data-testid="title-row"][data-slug="${slug}"]`)
const circle = (page: Page, slug: string) => row(page, slug).locator('button[aria-pressed]')

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('tick Thor: counter 3 -> 4, toast, undo back to 3', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        const errors = await openTimeline(page)
        const count = page.getByTestId('watched-count')
        await expect(count).toHaveText('3')
        await expect(row(page, 'thor').getByTestId('here-marker')).toBeVisible()

        await circle(page, 'thor').click()
        await expect(count).toHaveText('4')
        await expect(row(page, 'thor')).toHaveAttribute('data-status', 'watched')
        await expect(row(page, 'captain-america-the-first-avenger').getByTestId('here-marker')).toBeVisible()
        const toast = page.locator('[role="status"][aria-live="polite"]')
        await expect(toast.getByText(/Thor/)).toBeVisible()

        await toast.getByRole('button', { name: 'Undo' }).click()
        await expect(count).toHaveText('3')
        await expect(row(page, 'thor')).toHaveAttribute('data-status', 'open')
        expect(await page.evaluate(() => localStorage.getItem('loregeek:progress'))).not.toContain('"thor"')
        expect(errors).toEqual([])
    })

    test('progress survives a reload (local-first, loregeek:* keys)', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await openTimeline(page)
        await circle(page, 'thor').click()
        await expect(page.getByTestId('watched-count')).toHaveText('4')
        await page.reload()
        await expect(page.getByTestId('watched-count')).toHaveText('4')
        const keys = await page.evaluate(() => Object.keys(localStorage))
        expect(keys.filter(key => key.startsWith('ck:') || key === 'experience_mode')).toEqual([])
    })

    test('skipping a title on its page shrinks the denominator (73 -> 72)', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await openTimeline(page)
        await expect(page.getByTestId('watched-total')).toHaveText('of 73 watched')
        await row(page, 'thor').getByRole('link').click()
        await expect(page).toHaveURL(/\/title\/thor$/)
        await page.getByRole('button', { name: 'Skip' }).click()
        await page.locator('[data-nav="bottom"]').getByRole('link', { name: 'Timeline' }).click()
        await expect(page.getByTestId('watched-total')).toHaveText('of 72 watched')
        await expect(page.getByTestId('watched-count')).toHaveText('3')
        await expect(row(page, 'thor')).toHaveAttribute('data-status', 'skipped')
        await expect(row(page, 'thor')).toContainText('Skipped')
        // The marker moves past the skipped title.
        await expect(row(page, 'captain-america-the-first-avenger').getByTestId('here-marker')).toBeVisible()
    })

    test('filters to an empty result, then "Clear filters" brings the list back', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await openTimeline(page)
        await page.getByTestId('filter-open').click()
        const sheet = page.getByTestId('filter-sheet')
        await expect(sheet).toBeVisible()
        await sheet.getByRole('button', { name: /^Series/ }).click()
        await sheet.getByRole('button', { name: 'Queue' }).click()
        await expect(page.getByTestId('filter-apply')).toHaveText('No titles')
        await page.getByTestId('filter-apply').click()

        await expect(page.getByTestId('timeline-empty')).toBeVisible()
        // The empty state names the active filter (review decision after phase 2).
        await expect(page.getByTestId('timeline-empty')).toContainText('You have no series in your queue')
        await expect(page.getByTestId('filter-open')).toHaveText(/Filter · 2/)
        await page.getByTestId('timeline-empty').getByRole('button', { name: 'Clear filters' }).click()
        await expect(page.getByTestId('timeline-list')).toBeVisible()
        await expect(page.getByTestId('filter-open')).toHaveText('Filter')
    })

    test('character filter in the sheet: Loki from the here title, applied with the count', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await openTimeline(page)
        await page.getByTestId('filter-open').click()
        const sheet = page.getByTestId('filter-sheet')
        await sheet.getByRole('combobox', { name: 'Add a character' }).fill('Loki')
        await page.getByRole('option', { name: 'Loki' }).click()
        await expect(sheet.getByTestId('filter-characters-chip')).toHaveText('Loki')
        await expect(sheet.getByTestId('filter-people-strict')).toBeVisible()
        await expect(page.getByTestId('filter-apply')).toHaveText('Show 1 title')
        await page.getByTestId('filter-apply').click()
        await expect(row(page, 'thor')).toBeVisible()
        await expect(row(page, 'iron-man')).toHaveCount(0)
        await expect(page.getByTestId('timeline-people-hidden')).toBeVisible()
        // The closed sheet keeps its own chip in the DOM: use the active-filter list on the page.
        await page.getByRole('list', { name: 'Active filters' }).getByRole('button', { name: 'Remove filter Loki' }).click()
        await expect(row(page, 'iron-man')).toBeVisible()
    })

    test('"Later aangepast" row tag only when both titles of a retcon are watched', async ({ page }) => {
        await seed(page, { 'spider-man-homecoming': 'watched' })
        await openTimeline(page)
        // Homecoming has no own note; its link to No Way Home needs both watched.
        await expect(row(page, 'spider-man-homecoming').getByTestId('row-retcon')).toHaveCount(0)
        await circle(page, 'spider-man-no-way-home').click()
        await expect(row(page, 'spider-man-homecoming').getByTestId('row-retcon')).toHaveText('Changed later')
        await expect(row(page, 'spider-man-no-way-home').getByTestId('row-retcon')).toHaveText('Changed later')
    })

    test('active filter chips can be removed one by one', async ({ page }) => {
        await seed(page, {})
        await openTimeline(page)
        await page.getByTestId('filter-open').click()
        await page.getByTestId('filter-sheet').getByRole('button', { name: /^Series/ }).click()
        await expect(page.getByTestId('filter-apply')).toHaveText('Show 25 titles')
        await page.getByTestId('filter-apply').click()
        await expect(row(page, 'iron-man')).toHaveCount(0)
        await expect(row(page, 'loki')).toBeVisible()
        await page.getByRole('button', { name: 'Remove filter Series' }).click()
        await expect(row(page, 'iron-man')).toBeVisible()
    })

    test('switches between release and chronological order', async ({ page }) => {
        await seed(page, {})
        await openTimeline(page)
        const firstRow = page.getByTestId('title-row').first()
        await expect(firstRow).toHaveAttribute('data-slug', 'iron-man')
        await page.getByTestId('order-control').getByRole('radio', { name: 'Chronological' }).click()
        await expect(firstRow).toHaveAttribute('data-slug', 'captain-america-the-first-avenger')
        await expect(page.getByText('In story order. The year is when it takes place.')).toBeVisible()
        await expect(firstRow.getByTestId('here-marker')).toContainText('after the last one you watched')
        expect(await page.evaluate(() => localStorage.getItem('loregeek:order'))).toBe('"story"')
        await page.getByTestId('order-control').getByRole('radio', { name: 'Release' }).click()
        await expect(firstRow).toHaveAttribute('data-slug', 'iron-man')
    })

    test('mode switch in the sheet changes the counts (73 -> 43 -> 98)', async ({ page }) => {
        await seed(page, {})
        await openTimeline(page)
        await expect(page.getByTestId('watched-total')).toHaveText('of 73 watched')
        for (const [label, total] of [['Core films', '43'], ['Everything', '98']] as const) {
            await page.getByTestId('filter-open').click()
            await page.getByTestId('filter-sheet').getByRole('radio', { name: label }).click()
            await page.getByTestId('filter-apply').click()
            await expect(page.getByTestId('watched-total')).toHaveText(`of ${total} watched`)
        }
        expect(await page.evaluate(() => localStorage.getItem('loregeek:mode'))).toBe('"extreme"')
    })

    test('mobile shows the filter sheet, not the rail', async ({ page }) => {
        await seed(page, {})
        await openTimeline(page)
        await expect(page.getByTestId('filter-rail')).toBeHidden()
        await page.getByTestId('filter-open').click()
        const dialog = page.locator('dialog[open]')
        await expect(dialog).toBeVisible()
        expect(await dialog.evaluate(el => el.matches(':modal'))).toBe(true)
        await page.keyboard.press('Escape')
        await expect(page.locator('dialog[open]')).toHaveCount(0)
    })

    test('guest info bar: dismissible, back after 5 ticks', async ({ page }) => {
        await seed(page, {})
        await openTimeline(page)
        const bar = page.getByTestId('guest-bar')
        await expect(bar).toContainText('Your progress is only saved on this device.')
        await bar.getByRole('button', { name: 'Dismiss' }).click()
        await expect(bar).toHaveCount(0)
        for (const slug of ['iron-man', 'the-incredible-hulk', 'iron-man-2', 'thor', 'captain-america-the-first-avenger']) {
            await circle(page, slug).click()
        }
        await expect(page.getByTestId('guest-bar')).toBeVisible()
    })

    test('offline banner appears when the browser goes offline', async ({ page, context }) => {
        await seed(page, {})
        await openTimeline(page)
        await expect(page.getByTestId('offline-banner')).toHaveCount(0)
        await context.setOffline(true)
        await expect(page.getByTestId('offline-banner')).toContainText('You\'re offline')
        await context.setOffline(false)
        await expect(page.getByTestId('offline-banner')).toHaveCount(0)
    })

    test('no legacy decorative layers on /timeline', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await openTimeline(page)
        const legacy = '.glass-card, .glass-card-accent, .spoiler-blur, .phase-glow, .animate-pulse-glow, .cinematic-text, .timeline-card-item, .phase-header-section, canvas, [class*="particle"], [class*="portal"], [class*="bifrost"], [class*="backdrop-blur"]'
        await expect(page.locator(legacy)).toHaveCount(0)
        const blurred = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((el) => {
            const style = getComputedStyle(el)
            return style.backdropFilter !== 'none' || style.filter.includes('blur')
        }).length)
        expect(blurred).toBe(0)
    })

    test('timeline controls and rows are at least 44x44', async ({ page }) => {
        await seed(page, { thor: 'queued' })
        await openTimeline(page)
        const elements = page.locator('[data-testid="timeline"] :is(a[href], button, [role="radio"])')
        const tooSmall: string[] = []
        const count = await elements.count()
        for (let i = 0; i < Math.min(count, 40); i++) {
            const el = elements.nth(i)
            if (!(await el.isVisible())) continue
            const box = await el.boundingBox()
            if (box && (box.width < 43.5 || box.height < 43.5)) tooSmall.push(`${await el.evaluate(n => n.outerHTML.slice(0, 60))} ${Math.round(box.width)}x${Math.round(box.height)}`)
        }
        expect(tooSmall).toEqual([])
    })
})

test.describe('desktop 1280', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('desktop shows the filter rail; filters apply at once', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await openTimeline(page)
        const rail = page.getByTestId('filter-rail')
        await expect(rail).toBeVisible()
        await expect(page.getByTestId('filter-open')).toBeHidden()
        await expect(rail.getByTestId('timeline-progress-rail')).toContainText('3 of 73 watched')
        await rail.getByRole('button', { name: /^Series/ }).click()
        await expect(row(page, 'iron-man')).toHaveCount(0)
        await expect(row(page, 'loki')).toBeVisible()
        await expect(rail.getByRole('button', { name: /^Phase 1/ })).toHaveAttribute('aria-current', 'location')
    })

    test('character filter: only names you may see, later matches hidden without a count', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        const errors = await openTimeline(page)
        const rail = page.getByTestId('filter-rail')
        const picker = rail.getByRole('combobox', { name: 'Add a character' })

        // Thanos only appears in later titles: not offered while the spoiler filter is on.
        await picker.fill('Thanos')
        await expect(page.getByTestId('filter-characters-picker-list')).toContainText('No name found')
        await picker.fill('Tony')
        await page.getByRole('option', { name: /^Tony Stark/ }).click()

        await expect(rail.getByTestId('filter-characters-chip')).toHaveCount(1)
        await expect(row(page, 'iron-man')).toBeVisible()
        await expect(row(page, 'iron-man-2')).toBeVisible()
        await expect(row(page, 'the-avengers')).toHaveCount(0)
        await expect(row(page, 'loki')).toHaveCount(0)
        await expect(page.getByTestId('timeline-people-hidden')).toHaveText('Later titles stay hidden until you get there.')
        await expect(page.getByTestId('timeline-people-hidden')).not.toContainText(/\d/)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/timeline-character-filter-1280.png` })

        await rail.getByTestId('filter-characters-chip').click()
        await expect(row(page, 'the-avengers')).toBeVisible()
        await expect(page.getByTestId('timeline-people-hidden')).toHaveCount(0)
        expect(errors).toEqual([])
    })
})

test.describe('title pages', () => {
    /** From the English synopsis of Thor (data/mcu-titles.json). */
    const SYNOPSIS_PHRASE = 'recklessly reignites an ancient war'

    test.use({ viewport: { width: 390, height: 844 } })

    test('old slug /title/logan redirects to /title/logan-fox', async ({ page }) => {
        await page.goto('/title/logan')
        await expect(page).toHaveURL(/\/title\/logan-fox$/)
    })

    test('covered spoiler content is not in the DOM until revealed', async ({ page }) => {
        await seed(page, {})
        await page.goto('/title/thor')
        const cover = page.getByTestId('synopsis-cover').getByRole('button', { name: 'Show anyway' })
        await expect(cover).toBeVisible()
        await expect(page.getByTestId('synopsis')).toHaveCount(0)
        // A phrase only the synopsis has: location chips (e.g. "Asgard") are not spoilers and stay visible.
        expect(await page.content()).not.toContain(SYNOPSIS_PHRASE)
        await cover.click()
        await expect(page.getByTestId('synopsis')).toBeVisible()

        // The timeline never renders synopses at all.
        await page.goto('/timeline')
        await expect(page.getByTestId('timeline-list')).toBeVisible()
        expect(await page.content()).not.toContain(SYNOPSIS_PHRASE)
    })
})

test.describe('screenshots', () => {
    test.skip(!SCRATCHPAD, 'set E2E_SCREENSHOT_DIR to write the comparison screenshots')

    for (const vp of [
        { width: 390, height: 1196 },
        { width: 768, height: 962 },
        { width: 1280, height: 1294 },
    ]) {
        test(`timeline ${vp.width}`, async ({ page }) => {
            await page.setViewportSize(vp)
            await seed(page, { ...THREE_WATCHED, 'iron-man-3': 'queued' }, { 'lorely:settings': JSON.stringify({ language: 'nl' }) })
            await openTimeline(page)
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase2-timeline-${vp.width}.png` })
        })
    }

    test('timeline states 390 (sheet, empty, chronological, toast)', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await seed(page, { ...THREE_WATCHED, 'iron-man-3': 'queued' }, { 'lorely:settings': JSON.stringify({ language: 'nl' }), 'loregeek:guest-bar': JSON.stringify({ dismissedAtTick: 0 }) })
        await openTimeline(page)
        await circle(page, 'thor').click()
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase2-state-toast-390.png` })
        await page.getByTestId('filter-open').click()
        await page.getByTestId('filter-sheet').getByRole('button', { name: 'Nog niet gezien' }).click()
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase2-state-sheet-390.png` })
        await page.getByTestId('filter-sheet').getByRole('button', { name: /^Series/ }).click()
        await page.getByTestId('filter-sheet').getByRole('button', { name: 'Nog niet gezien' }).click()
        await page.getByTestId('filter-sheet').getByRole('button', { name: 'Wachtrij' }).click()
        await page.getByTestId('filter-apply').click()
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase2-state-empty-390.png` })
        await page.getByTestId('timeline-empty').getByRole('button').click()
        await page.getByTestId('order-control').getByRole('radio', { name: 'Chronologisch' }).click()
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase2-state-chronological-390.png` })
    })
})
