import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * The 3D timeline's target buttons (Hier ben je, missed, upcoming), the shared
 * tooltip of icon buttons and the credit scenes on the title page.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const MCU_TITLES = JSON.parse(readFileSync(resolve('data/mcu-titles.json'), 'utf8')) as Array<{ slug: string, release_status: string }>
const RELEASED = MCU_TITLES.filter(title => title.release_status === 'released').map(title => title.slug)

async function seed(page: Page, watched: string[]) {
    await page.addInitScript((watched) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const entries = Object.fromEntries(watched.map(slug => [slug, { status: 'watched', at: '2026-11-26T00:00:00.000Z' }]))
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries, ticks: 0 }))
        localStorage.setItem('loregeek:locale', '"nl"')
        localStorage.setItem('loregeek:timeline-view', '"3d"')
        localStorage.setItem('loregeek:journey-complete-shown', 'true')
    }, watched)
}

async function openTimeline(page: Page) {
    await page.goto('/explore')
    const webgl = await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))
    test.skip(!webgl, 'no WebGL in this headless browser')
    await page.goto('/timeline')
    await expect(page.getByTestId('timeline-3d')).toBeVisible()
}

test.describe('desktop 1280', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('at Hier ben je the button says so, and the missed button walks through the missed titles', async ({ page }) => {
        await seed(page, ['iron-man', 'thor'])
        await openTimeline(page)
        const heading = page.getByTestId('selected-title-desktop').getByRole('heading', { level: 2 })
        await expect(heading).toHaveText('Captain America: The First Avenger')
        const here = page.getByTestId('scene-camera').getByTestId('camera-recentre')
        await expect(here).toHaveAttribute('aria-disabled', 'true')
        await here.hover({ force: true })
        await expect(page.getByTestId('tooltip')).toHaveText('Je bent al bij Hier ben je')

        const missed = page.getByTestId('jump-missed-desktop')
        await missed.hover()
        await expect(page.getByTestId('tooltip')).toHaveText('Volgende gemiste titel (2)')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/jump-missed-1280.png` })
        await missed.click()
        await expect(page.getByTestId('tooltip')).toHaveCount(0)
        await expect(heading).toHaveText('The Incredible Hulk')
        await missed.click()
        await expect(heading).toHaveText('Iron Man 2')
        await missed.click()
        await expect(heading).toHaveText('The Incredible Hulk')
        await here.click()
        await expect(heading).toHaveText('Captain America: The First Avenger')
        // Missed titles never stand in the way: the end is one click away.
        await page.getByTestId('jump-upcoming-desktop').click()
        await expect(heading).toHaveText('Avengers: Doomsday')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/jump-three-1280.png` })
    })

    test('without missed titles there is no missed button, but upcoming stays', async ({ page }) => {
        await seed(page, ['iron-man'])
        await openTimeline(page)
        await expect(page.getByTestId('scene-camera').getByTestId('camera-recentre')).toBeVisible()
        await expect(page.getByTestId('jump-upcoming-desktop')).toBeVisible()
        await expect(page.getByTestId('jump-missed-desktop')).toHaveCount(0)
    })

    test('with everything watched, the upcoming button takes the place of Hier ben je', async ({ page }) => {
        await seed(page, RELEASED)
        await openTimeline(page)
        const rail = page.getByTestId('scene-camera')
        await expect(rail.getByTestId('camera-recentre')).toHaveCount(0)
        await expect(page.getByTestId('jump-missed-desktop')).toHaveCount(0)
        const upcoming = page.getByTestId('jump-upcoming-desktop')
        const heading = page.getByTestId('selected-title-desktop').getByRole('heading', { level: 2 })
        await upcoming.click()
        await expect(heading).toHaveText('Avengers: Doomsday')
        await upcoming.click()
        await expect(heading).toHaveText('Your Friendly Neighborhood Spider-Man Season 2')
        for (const name of ['Avengers: Secret Wars', 'X-Men', 'Ghost Rider', 'Black Panther III']) {
            await upcoming.click()
            await expect(heading).toHaveText(name)
        }
        await page.mouse.move(400, 400)
        await upcoming.hover()
        await expect(page.getByTestId('tooltip')).toContainText('Volgende aankomende titel')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/jump-upcoming-1280.png` })
    })
})

test.describe('phase names under the scrubber', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('the last two fit and never overlap, in every language', async ({ page }) => {
        test.setTimeout(120_000)
        // Widths only mean something in the real font (the fixture blocks fonts).
        await page.route('**/*.woff2', route => route.continue())
        await seed(page, RELEASED)
        await openTimeline(page)
        for (const locale of ['nl', 'en', 'es', 'pt', 'it', 'tr', 'ar', 'zh', 'ja']) {
            await page.evaluate(value => localStorage.setItem('loregeek:locale', JSON.stringify(value)), locale)
            await page.goto('/timeline')
            const names = page.getByTestId('scrubber-phases').getByRole('button')
            await expect(names.last()).toBeVisible()
            const count = await names.count()
            for (const selected of [count - 2, count - 1]) {
                await names.nth(selected).click()
                await expect(names.nth(selected)).toHaveAttribute('aria-current', 'true')
                const result = await page.getByTestId('scrubber-phases').evaluate(async (row) => {
                    await document.fonts.ready
                    const [before, last] = [...row.querySelectorAll('button')].slice(-2) as [HTMLElement, HTMLElement]
                    const [a, b] = [before.getBoundingClientRect(), last.getBoundingClientRect()]
                    return {
                        font: [...document.fonts].some(face => face.family.includes('Inter') && face.status === 'loaded'),
                        cut: [before, last].filter(el => el.scrollWidth > el.clientWidth).map(el => el.textContent?.trim()),
                        apart: a.right <= b.left || b.right <= a.left,
                    }
                })
                expect(result, `${locale}, name ${selected + 1} selected`).toEqual({ font: true, cut: [], apart: true })
            }
            if (SCRATCHPAD && ['nl', 'en', 'ar'].includes(locale)) await page.screenshot({ path: `${SCRATCHPAD}/scrubber-${locale}.png` })
        }
    })
})

test.describe('everything watched except some older titles', () => {
    const watched = RELEASED.filter(slug => slug !== 'eternals' && slug !== 'thor')

    for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
        test(`upcoming and missed stand next to each other, so there is a way back to the end (${viewport.width})`, async ({ page }) => {
            const desktop = viewport.width === 1280
            await page.setViewportSize(viewport)
            await seed(page, watched)
            await openTimeline(page)
            const name = desktop
                ? page.getByTestId('selected-title-desktop').getByRole('heading', { level: 2 })
                : page.getByTestId('selected-title-name')
            const upcoming = page.getByTestId(desktop ? 'jump-upcoming-desktop' : 'jump-upcoming')
            const missed = page.getByTestId(desktop ? 'jump-missed-desktop' : 'jump-missed')
            await expect(upcoming).toBeVisible()
            await expect(missed).toBeVisible()
            await missed.click()
            await expect(name).toHaveText(/^(Thor|Eternals)$/)
            await upcoming.click()
            await expect(name).toHaveText('Avengers: Doomsday')
            if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/jump-both-${viewport.width}.png` })
        })
    }
})

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('the missed button is in the panel and goes to the missed title', async ({ page }) => {
        await seed(page, ['iron-man', 'thor'])
        await openTimeline(page)
        await expect(page.getByTestId('jump-missed')).toHaveText('Gemist (2)')
        await expect(page.getByTestId('jump-upcoming')).toBeVisible()
        // All controls fit on two rows.
        const tops = await page.getByTestId('scene-panel').getByRole('group', { name: 'Camera' }).getByRole('button')
            .evaluateAll(buttons => buttons.map(button => Math.round(button.getBoundingClientRect().top)))
        expect(new Set(tops).size).toBeLessThanOrEqual(2)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/jump-missed-390.png` })
        await page.getByTestId('jump-missed').click()
        await expect(page.getByTestId('selected-title-name')).toHaveText('The Incredible Hulk')
    })
})

test.describe('title page', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('an upcoming series names its service, a film the cinema, both with the year', async ({ page }) => {
        await seed(page, ['iron-man'])
        await page.clock.setFixedTime(new Date('2026-11-30T12:00:00'))
        const panel = page.getByTestId('upcoming-panel')
        await page.goto('/title/your-friendly-neighborhood-spider-man-season-2')
        await expect(panel).toContainText('Op Disney+ vanaf 13 januari 2027')
        await page.goto('/title/ghost-rider')
        await expect(panel).toContainText('In de bioscoop op 28 juli 2028')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/ghost-rider-1280.png` })
    })

    test('the timeline list ends with the titles after Phase 6', async ({ page }) => {
        await seed(page, ['iron-man'])
        await page.addInitScript(() => localStorage.setItem('loregeek:timeline-view', '"list"'))
        await page.goto('/timeline')
        const row = page.locator('[data-testid="title-row"][data-slug="black-panther-3"]')
        await row.scrollIntoViewIfNeeded()
        await expect(row).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Na fase 6' })).toBeVisible()
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/after-phase-6-1280.png` })
    })

    test('shows how many credit scenes there are, until the setting is off', async ({ page }) => {
        await seed(page, ['iron-man'])
        const facts = page.getByTestId('title-facts').last()
        await page.goto('/title/the-avengers')
        await expect(facts).toContainText('Aftitelingsscènes2 scènes')
        await page.goto('/title/avengers-endgame')
        await expect(facts).toContainText('Geen, wel een extraatje aan het eind')
        await page.goto('/title/wandavision')
        await expect(facts).toContainText('4 scènes · afleveringen 7, 8 en 9')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/credit-scenes-1280.png` })
        await page.goto('/title/avengers-doomsday')
        await expect(facts).toBeVisible()
        await expect(facts).not.toContainText('Aftitelingsscènes')

        await page.goto('/settings')
        await page.getByTestId('toggle-credit-scenes').click()
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/credit-setting-1280.png` })
        await page.goto('/title/the-avengers')
        await expect(facts).toBeVisible()
        await expect(facts).not.toContainText('Aftitelingsscènes')
    })

    test('a tooltip shows on keyboard focus and lies over an open dialog', async ({ page }) => {
        await seed(page, ['iron-man'])
        await page.goto('/title/the-avengers')
        await page.getByTestId('open-trailer').locator('visible=true').first().click()
        const close = page.locator('dialog[open]').getByTestId('dialog-close')
        await expect(close).toBeVisible()
        await close.hover()
        const tooltip = page.getByTestId('tooltip')
        await expect(tooltip).toHaveText('Sluiten')
        expect(await tooltip.evaluate(el => el.matches(':popover-open'))).toBe(true)
        await page.mouse.move(5, 5)
        await expect(tooltip).toHaveCount(0)
        await page.keyboard.press('Tab')
        await page.keyboard.press('Shift+Tab')
        await close.focus()
        await expect(tooltip).toHaveText('Sluiten')
    })
})
