import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Phase 3: home, title page, recap, trailer and tickets, as a guest.
 * Supabase is stubbed by the fixture; TMDB goes through our /api/tmdb/*
 * routes, which are stubbed here per test. The clock is fixed to
 * 26 November 2026 so the countdown is deterministic.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const TODAY = new Date('2026-11-26T12:00:00')

type Seed = Record<string, 'watched' | 'queued' | 'skipped'>

const THREE_WATCHED: Seed = { 'iron-man': 'watched', 'the-incredible-hulk': 'watched', 'iron-man-2': 'watched' }
const NL = { 'lorely:settings': JSON.stringify({ language: 'nl' }) }

const LEGACY_DECORATION = '.glass-card, .glass-card-accent, .spoiler-blur, .phase-glow, .animate-pulse-glow, .cinematic-text, .gradient-fade-bottom, .gradient-fade-top, .animate-float-up, canvas, [class*="particle"], [class*="portal"], [class*="bifrost"], [class*="backdrop-blur"], [class*="white/"], [class*="purple-"]'

async function seed(page: Page, entries: Seed, extra: Record<string, string> = {}, now: Date = TODAY) {
    await page.clock.setFixedTime(now)
    await page.addInitScript(({ entries, extra }) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const at = '2026-11-24T10:00:00.000Z'
        const data = Object.fromEntries(Object.entries(entries).map(([slug, status]) => [slug, { status, at }]))
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries: data, ticks: 0 }))
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value)
    }, { entries, extra })
}

/** Stubs our TMDB routes (credits always; videos with a mixed list including clips and featurettes). */
async function stubTmdb(page: Page) {
    await page.route('**/api/tmdb/*/credits**', route => route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ directors: ['Kenneth Branagh'], cast: ['Chris Hemsworth', 'Natalie Portman', 'Tom Hiddleston', 'Anthony Hopkins', 'Idris Elba'], episodeCount: null }),
    }))
    await page.route('**/api/tmdb/*/videos**', route => route.fulfill({
        contentType: 'application/json',
        // Deliberately unfiltered: the client guard must drop clips and featurettes too.
        body: JSON.stringify({
            videos: [
                { key: 'clip0000001', name: 'Clip: Hammer time', site: 'YouTube', type: 'Clip', official: true },
                { key: 'trailer0001', name: 'Official Trailer', site: 'YouTube', type: 'Trailer', official: true },
                { key: 'featurette1', name: 'Featurette: Making Asgard', site: 'YouTube', type: 'Featurette', official: true },
                { key: 'teaser00001', name: 'Teaser', site: 'YouTube', type: 'Teaser', official: true },
                { key: 'trailer0002', name: 'Trailer 2', site: 'YouTube', type: 'Trailer', official: true },
                { key: 'behind00001', name: 'Behind the Scenes', site: 'YouTube', type: 'Behind the Scenes', official: true },
            ],
        }),
    }))
}

function trackErrors(page: Page) {
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    return errors
}

const settle = (page: Page) => page.waitForTimeout(300)
const openDialog = (page: Page) => page.locator('dialog[open]')
const visible = (page: Page, testId: string) => page.locator(`[data-testid="${testId}"]:visible`)

async function expectNoLegacyDecoration(page: Page) {
    await expect(page.locator(LEGACY_DECORATION)).toHaveCount(0)
    const blurred = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((el) => {
        const style = getComputedStyle(el)
        return style.backdropFilter !== 'none' || style.filter.includes('blur')
    }).length)
    expect(blurred).toBe(0)
}

async function expectTargets44(page: Page, scope: string) {
    const elements = page.locator(`${scope} :is(a[href], button, [role="radio"], select)`)
    const tooSmall: string[] = []
    const count = await elements.count()
    for (let i = 0; i < Math.min(count, 60); i++) {
        const el = elements.nth(i)
        if (!(await el.isVisible())) continue
        const box = await el.boundingBox()
        if (box && (box.width < 43.5 || box.height < 43.5)) tooSmall.push(`${await el.evaluate(n => n.outerHTML.slice(0, 80))} ${Math.round(box.width)}x${Math.round(box.height)}`)
    }
    expect(tooSmall).toEqual([])
}

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('home -> Thor title page; a title with prerequisites opens "Previously" as a sheet (per title without AI)', async ({ page }) => {
        const errors = trackErrors(page)
        await seed(page, THREE_WATCHED)
        await stubTmdb(page)
        await page.goto('/')
        await expect(page.getByTestId('next-up-title')).toHaveText('Thor')
        await expect(page.getByTestId('next-up')).toContainText('Up next · Phase 1, title 4 of 7')
        await expect(page.getByTestId('countdown')).toHaveAttribute('data-days', '22')
        await expect(page.getByTestId('countdown-readiness')).toHaveText('8 titles to go before Doomsday')
        await expect(page.getByTestId('phase-summary')).toHaveText('3 of 7 watched · 3 of 73 total')

        await page.getByTestId('next-up-details').click()
        await expect(page).toHaveURL(/\/title\/thor$/)
        await expect(page.getByTestId('title-heading')).toHaveText('Thor')
        await expect(page.getByTestId('title-cast')).toContainText('Chris Hemsworth')
        // Thor builds on nothing, so it has no "Previously" row.
        await expect(page.getByTestId('open-recap')).toHaveCount(0)

        // The Avengers builds on Iron Man, Captain America and Thor. Without AI (the static build has no
        // /api/summary/status) the row describes the per-title recaps and the sheet has no tabs.
        await page.goto('/title/the-avengers')
        await expect(page.getByTestId('open-recap')).toContainText(/Per title · \d+ recaps? · \d+ min/)
        await page.getByTestId('open-recap').click()
        const sheet = openDialog(page)
        await expect(sheet).toBeVisible()
        expect(await sheet.evaluate(el => el.matches(':modal'))).toBe(true)
        await expect(sheet).toHaveAttribute('data-tab', 'per_title')
        await expect(sheet.getByTestId('recap-tabs')).toHaveCount(0)
        await expect(sheet.getByTestId('recap-items')).toHaveAttribute('data-filter', 'all')
        await expect(sheet.getByTestId('recap-items').getByRole('heading')).toHaveText(['Iron Man', 'Thor', 'Captain America: The First Avenger'])

        // Mobile: a bottom sheet across the full width.
        const box = await sheet.boundingBox()
        expect(box?.width).toBeCloseTo(390, 0)
        expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(844)

        // The filter is the user's call; closing and reopening starts on everything again.
        await sheet.getByRole('button', { name: /Missed only · 2/ }).click()
        await expect(sheet.getByTestId('recap-items')).toHaveAttribute('data-filter', 'missed')
        await expect(sheet.getByTestId('recap-items').getByRole('heading')).toHaveText(['Thor', 'Captain America: The First Avenger'])
        await sheet.getByRole('button', { name: 'Done' }).click()
        await expect(openDialog(page)).toHaveCount(0)
        await page.getByTestId('open-recap').click()
        await expect(openDialog(page).getByTestId('recap-items')).toHaveAttribute('data-filter', 'all')
        expect(errors).toEqual([])
    })

    test('Doomsday: upcoming state, no recap row; the deep-linked recap shows an empty state, never a blank sheet', async ({ page }) => {
        await seed(page, {})
        await page.goto('/title/avengers-doomsday')
        await expect(page.getByTestId('upcoming-panel')).toContainText('In cinemas on December 18')
        await expect(page.getByTestId('upcoming-panel')).toContainText('In 22 days')
        await expect(page.getByTestId('readiness')).toContainText('These 8 titles help most to follow Doomsday')
        await expect(page.getByTestId('mark-watched')).toHaveCount(0)
        // The TMDB enrichment filled Doomsday's overview, so the summary now sits behind
        // the spoiler cover (every earlier title is unwatched) instead of the "no summary yet" line.
        await expect(page.getByTestId('synopsis-cover')).toContainText(/You haven't watched \d+ earlier titles yet\./)
        await expect(page.getByTestId('synopsis')).toHaveCount(0)

        // d3TY0: none of Doomsday's prerequisites has a published recap yet, so no "Previously" row.
        await expect(page.getByTestId('open-recap')).toHaveCount(0)

        // Phase 6: "Make a watch plan · 9 titles" (8 prerequisites + Doomsday) leads to the plan.
        await expect(page.getByTestId('readiness-plan')).toHaveText('Make a watch plan · 9 titles')
        await page.getByTestId('readiness-plan').click()
        await expect(page).toHaveURL(/\/plan\/new\?target=avengers-doomsday$/)
        await expect(page.getByTestId('plan-item')).toHaveCount(8)
        await expect(page.getByTestId('plan-goal')).toHaveAttribute('data-slug', 'avengers-doomsday')

        // The empty state stays reachable through the deep link.
        await page.goto('/title/avengers-doomsday?recap=1')
        const sheet = openDialog(page)
        await expect(sheet).toHaveAttribute('data-tab', 'per_title')
        await expect(sheet.getByTestId('recap-items').getByRole('listitem')).toHaveCount(8)
        await expect(sheet.getByText('No recap for this title yet.').first()).toBeVisible()
    })

    test('synopsis is not in the DOM until revealed, and can be hidden again', async ({ page }) => {
        await seed(page, {})
        await page.goto('/title/iron-man-2')
        await expect(page.getByTestId('synopsis-cover')).toContainText('You haven\'t watched 2 earlier titles yet.')
        await expect(page.getByTestId('synopsis')).toHaveCount(0)
        expect(await page.content()).not.toContain('Tony Stark')
        await page.getByTestId('synopsis-cover').getByRole('button', { name: 'Show anyway' }).click()
        await expect(page.getByTestId('synopsis')).toBeVisible()
        await page.getByRole('button', { name: 'Hide summary' }).click()
        await expect(page.getByTestId('synopsis')).toHaveCount(0)
    })

    test('cast: not in the DOM for a later unwatched title until the synopsis is revealed; director stays', async ({ page }) => {
        await seed(page, {})
        await stubTmdb(page)
        await page.goto('/title/avengers-endgame')
        // Credits have loaded once the director shows.
        await expect(visible(page, 'title-facts')).toContainText('Kenneth Branagh')
        await expect(page.getByTestId('synopsis-cover')).toBeVisible()
        await expect(page.getByTestId('title-cast')).toHaveCount(0)
        expect(await page.content()).not.toContain('Chris Hemsworth')
        // One reveal opens synopsis and cast together.
        await page.getByTestId('synopsis-cover').getByRole('button', { name: 'Show anyway' }).click()
        await expect(page.getByTestId('synopsis')).toBeVisible()
        await expect(page.getByTestId('title-cast')).toContainText('Chris Hemsworth')
    })

    test('cast: visible on the next-up ("You are here") title even with the filter on', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await stubTmdb(page)
        await page.goto('/title/thor')
        await expect(page.getByTestId('synopsis-cover')).toBeVisible()
        await expect(page.getByTestId('title-cast')).toContainText('Chris Hemsworth')
    })

    test('retcon block: absent until the title and the mentioned titles are watched', async ({ page }) => {
        await seed(page, {})
        await page.goto('/title/the-incredible-hulk')
        await expect(page.getByTestId('title-actions')).toBeVisible()
        await expect(page.getByTestId('retcon-note')).toHaveCount(0)
        expect(await page.content()).not.toContain('Mark Ruffalo')

        await page.getByTestId('mark-watched').click()
        await expect(page.getByTestId('title-actions')).toHaveAttribute('data-state', 'watched')
        await expect(page.getByTestId('retcon-note')).toHaveCount(0)

        await page.goto('/title/the-avengers')
        await page.getByTestId('mark-watched').click()
        await expect(page.getByTestId('title-actions')).toHaveAttribute('data-state', 'watched')
        await page.goto('/title/the-incredible-hulk')
        await expect(page.getByTestId('retcon-note')).toBeVisible()
        await expect(page.getByTestId('retcon-note')).toContainText('Changed later')
    })

    test('watched state: date, undo and "Next"', async ({ page }) => {
        await seed(page, { ...THREE_WATCHED, thor: 'watched' })
        await page.goto('/title/thor')
        const actions = page.getByTestId('title-actions')
        await expect(actions).toHaveAttribute('data-state', 'watched')
        await expect(actions).toContainText('On November 24')
        await expect(page.getByTestId('next-title')).toHaveText('Next: Captain America: The First Avenger')
        await expect(page.getByTestId('open-recap')).toHaveCount(0)
        await page.getByTestId('unwatch').click()
        await expect(actions).toHaveAttribute('data-state', 'open')
    })

    test('trailer sheet lists only trailers and teasers from the TMDB response', async ({ page }) => {
        await seed(page, {})
        await stubTmdb(page)
        await page.goto('/title/thor')
        await visible(page, 'open-trailer').click()
        const sheet = page.getByTestId('trailer-sheet')
        await expect(sheet).toBeVisible()
        await expect(sheet.getByRole('heading', { level: 2 })).toHaveText('Thor · Trailer')
        await expect(sheet).toContainText('Official trailer · via YouTube')
        const others = sheet.getByTestId('trailer-list').getByRole('button')
        await expect(others).toHaveText(['Trailer 2', 'Teaser'])
        for (const type of await others.evaluateAll(els => els.map(el => el.getAttribute('data-type')))) {
            expect(['Trailer', 'Teaser']).toContain(type)
        }
        const text = await sheet.textContent()
        expect(text).not.toContain('Clip')
        expect(text).not.toContain('Featurette')
        expect(text).not.toContain('Behind the Scenes')

        await sheet.getByTestId('trailer-play').click()
        await expect(sheet.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/trailer0001\?/)
        await page.keyboard.press('Escape')
        await expect(openDialog(page)).toHaveCount(0)
    })

    test('tickets sheet opens with cinema chains per country', async ({ page }) => {
        await seed(page, {})
        await page.goto('/title/avengers-doomsday')
        await page.getByTestId('open-tickets').click()
        const sheet = page.getByTestId('tickets-sheet')
        await expect(sheet).toBeVisible()
        await expect(sheet.getByRole('heading', { name: 'Tickets for Doomsday' })).toBeVisible()
        const country = sheet.getByTestId('tickets-country').getByRole('combobox')
        await country.click()
        await page.getByTestId('tickets-country-list').getByRole('option', { name: 'Netherlands' }).click()
        await expect(country).toHaveValue('Netherlands')
        const links = sheet.getByTestId('tickets-list').getByRole('link')
        await expect(links.first()).toBeVisible()
        await expect(sheet.getByTestId('tickets-list')).toContainText('Pathé')
        for (const link of await links.all()) {
            await expect(link).toHaveAttribute('target', '_blank')
            await expect(link).toHaveAttribute('rel', /noopener/)
            await expect(link).toHaveAttribute('href', /^https:\/\//)
        }
        await expect(sheet).toContainText('doesn\'t sell tickets itself')
    })

    test('series: season tabs, each season marked on its own', async ({ page }) => {
        await seed(page, {})
        await page.goto('/title/loki')
        const tabs = page.getByTestId('season-tabs')
        await expect(tabs.getByRole('link')).toHaveText(['Season 1', 'Season 2'])
        await expect(tabs.getByRole('link', { name: 'Season 1' })).toHaveAttribute('aria-current', 'page')
        await expect(page.getByTestId('mark-watched')).toHaveText('Mark season 1 as watched')
        await tabs.getByRole('link', { name: 'Season 2' }).click()
        await expect(page).toHaveURL(/\/title\/loki-season-2$/)
        await expect(page.getByTestId('mark-watched')).toHaveText('Mark season 2 as watched')
    })

    test('home: mark as watched moves "Up next" and offers undo', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await page.goto('/')
        await page.getByTestId('next-up-watched').click()
        await expect(page.getByTestId('next-up-title')).toHaveText('Captain America: The First Avenger')
        await page.locator('[role="status"][aria-live="polite"]').getByRole('button', { name: 'Undo' }).click()
        await expect(page.getByTestId('next-up-title')).toHaveText('Thor')
    })

    test('home signed out: info bar, no notifications bell', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await page.goto('/')
        await expect(page.getByTestId('guest-bar')).toContainText('Your progress is only saved on this device.')
        await expect(page.getByTestId('home').getByRole('link', { name: 'Notifications' })).toHaveCount(0)
    })

    test('no legacy decorative classes on / and /title/*; controls are at least 44x44', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await stubTmdb(page)
        await page.goto('/')
        await expect(page.getByTestId('next-up')).toBeVisible()
        await expectNoLegacyDecoration(page)
        await expectTargets44(page, '[data-testid="home"]')
        for (const slug of ['thor', 'avengers-doomsday', 'loki']) {
            await page.goto(`/title/${slug}`)
            await expect(page.getByTestId('title-heading')).toBeVisible()
            await expectNoLegacyDecoration(page)
            await expectTargets44(page, '[data-testid="title-page"]')
        }
    })
})

test.describe('desktop 1280', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('recap is a centred dialog on desktop', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await stubTmdb(page)
        await page.goto('/title/the-avengers')
        await expect(page.getByTestId('title-heading')).toBeVisible()
        await page.getByTestId('open-recap').click()
        const dialog = openDialog(page)
        await expect(dialog.getByTestId('recap-items')).toBeVisible()
        await expect(dialog).toHaveAttribute('data-variant', 'dialog')
        const box = await dialog.boundingBox()
        expect(box?.width).toBeCloseTo(560, 0)
        expect(Math.abs((box?.x ?? 0) + (box?.width ?? 0) / 2 - 640)).toBeLessThan(2)
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan(900)
    })

    test('release day: typographic hero (no key art before Phase 6) and tickets as the primary action', async ({ page }) => {
        await seed(page, THREE_WATCHED, {}, new Date('2026-12-18T12:00:00'))
        await page.goto('/')
        const hero = page.getByTestId('next-up')
        await expect(hero).toHaveAttribute('data-variant', 'release')
        await expect(hero).toContainText('In cinemas today')
        await expect(page.getByTestId('next-up-title')).toHaveText('Avengers: Doomsday')
        await expect(page.getByTestId('next-up-art')).toHaveAttribute('data-key-art', 'title-card')
        await expect(hero.locator('img')).toHaveCount(0)
        await expect(page.getByTestId('countdown')).toHaveCount(0)
        await expect(hero.getByRole('link', { name: 'Continue with Thor' })).toBeVisible()
        await page.getByTestId('release-tickets').click()
        await expect(page.getByTestId('tickets-sheet')).toBeVisible()
        await expect(page.getByTestId('tickets-sheet')).toHaveAttribute('data-variant', 'dialog')
    })

    test('desktop home: phase strip and countdown card, nav over the hero', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await page.goto('/')
        await expect(page.getByTestId('phase-progress')).toBeVisible()
        await expect(page.getByTestId('countdown')).toContainText('Next in cinemas')
        await expect(page.locator('[data-nav="desktop"]')).toHaveAttribute('data-overlay', 'true')
    })
})

test.describe('screenshots', () => {
    test.skip(!SCRATCHPAD, 'set E2E_SCREENSHOT_DIR to write the comparison screenshots')

    for (const vp of [
        { width: 390, height: 1100 },
        { width: 768, height: 1080 },
        { width: 1280, height: 1000 },
    ]) {
        test(`home and Thor ${vp.width}`, async ({ page }) => {
            await page.setViewportSize(vp)
            await seed(page, THREE_WATCHED, NL)
            await stubTmdb(page)
            await page.goto('/')
            await expect(page.getByTestId('next-up')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase3-home-${vp.width}.png`, fullPage: true })
            await page.goto('/title/thor')
            await expect(page.getByTestId('title-heading')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase3-thor-${vp.width}.png`, fullPage: true })
        })
    }

    test('recap, Doomsday, trailer and tickets 390', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await seed(page, THREE_WATCHED, NL)
        await stubTmdb(page)
        await page.goto('/title/the-avengers')
        await page.getByTestId('open-recap').click()
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase3-recap-390.png` })
        await page.keyboard.press('Escape')
        await visible(page, 'open-trailer').click()
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase3-trailer-390.png` })
        await page.keyboard.press('Escape')
        await page.goto('/title/avengers-doomsday')
        await expect(page.getByTestId('upcoming-panel')).toBeVisible()
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase3-doomsday-390.png`, fullPage: true })
        await page.getByTestId('open-tickets').click()
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase3-tickets-390.png` })
    })

    test('recap dialog and Doomsday 1280', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 })
        await seed(page, THREE_WATCHED, NL)
        await stubTmdb(page)
        await page.goto('/title/the-avengers')
        await page.getByTestId('open-recap').click()
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase3-recap-1280.png` })
        await page.goto('/title/avengers-doomsday')
        await expect(page.getByTestId('upcoming-panel')).toBeVisible()
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase3-doomsday-1280.png`, fullPage: true })
    })
})
