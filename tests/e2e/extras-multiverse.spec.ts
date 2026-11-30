import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Phase 11: hidden extras (/explore/extras, the discovery moments) and the
 * multiverse pages. Supabase is stubbed by the shared fixture (guest runs);
 * none of these checks depends on rendered 3D pixels.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const ROOT = resolve(import.meta.dirname, '../..')
const branches = JSON.parse(readFileSync(resolve(ROOT, 'data/timeline-branches.json'), 'utf8')) as Array<{ event_name: string, source_title_slug: string }>
const mcuTitles = JSON.parse(readFileSync(resolve(ROOT, 'data/mcu-titles.json'), 'utf8')) as Array<{ slug: string, title: string }>

const AT = '2026-11-25T10:00:00.000Z'
const FIVE_STONES = Object.fromEntries(['mind_stone', 'reality_stone', 'power_stone', 'time_stone', 'soul_stone'].map(code => [code, { foundAt: AT, count: 1 }]))

async function seed(page: Page, options: { extras?: Record<string, unknown>, watched?: string[], extra?: Record<string, string> } = {}) {
    await page.addInitScript(({ extras, watched, extra }) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const entries: Record<string, unknown> = {}
        for (const slug of watched) entries[slug] = { status: 'watched', at: '2026-11-26T00:00:00.000Z' }
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries, ticks: 0 }))
        localStorage.setItem('loregeek:locale', '"nl"')
        if (Object.keys(extras).length > 0) localStorage.setItem('loregeek:extras', JSON.stringify({ v: 1, found: extras }))
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value)
    }, { extras: options.extras ?? {}, watched: options.watched ?? ['iron-man'], extra: options.extra ?? {} })
}

const settle = (page: Page) => page.waitForTimeout(300)

/**
 * An E2E build hides nothing on its own; `?hunt=code:area[:slot]` (honoured in
 * E2E builds) puts that collectible in that area for the visit.
 */
const EXPLORE_WITH_SPACE_STONE = '/explore?hunt=space_stone:explore'

test.describe('Easter eggs', () => {
    test('found items carry their name and date, hidden ones only a "?", never where they are', async ({ page }) => {
        await seed(page, { extras: { space_stone: { foundAt: AT, count: 1 }, the_watcher: { foundAt: AT, count: 1 }, stan_lee: { foundAt: AT, count: 3 } } })
        await page.goto('/explore/extras')
        await expect(page.getByRole('heading', { level: 1, name: 'Easter eggs' })).toBeVisible()
        // One group per set, with its own count.
        const set = page.getByTestId('extras-set-infinity_stones')
        await expect(set.getByRole('heading', { level: 2, name: 'Infinity Stones' })).toBeVisible()
        await expect(page.getByTestId('extras-count-infinity_stones')).toHaveText('1 van 6')
        await expect(set.locator('[data-testid^="extras-item-"]')).toHaveCount(6)

        const space = page.getByTestId('extras-item-space_stone')
        await expect(space).toHaveAttribute('data-found', 'true')
        await expect(space).toContainText('Space Stone')
        await expect(space).toContainText('Gevonden 25 nov')

        // Still hidden: a "?" and "Nog niet gevonden", no name and no place.
        for (const code of ['mind_stone', 'reality_stone', 'power_stone', 'time_stone', 'soul_stone']) {
            const hidden = page.getByTestId(`extras-item-${code}`)
            await expect(hidden).toHaveAttribute('data-found', 'false')
            await expect(hidden).toContainText('?')
            await expect(hidden).toContainText('Nog niet gevonden')
            await expect(hidden).not.toContainText('Stone')
        }
        for (const hint of ['Bij Ontdek', 'Ergens in de 3D-tijdlijn', 'Tussen de werelden', 'Rond een planeet', 'Op aarde', 'Waar je het minst kijkt']) {
            await expect(page.getByTestId('extras-page')).not.toContainText(hint)
        }

        await expect(page.getByTestId('extras-row-the_watcher')).toContainText('Gevonden in de 3D-tijdlijn · badge + 200 XP')
        await expect(page.getByTestId('extras-row-stan_lee')).toContainText('Kwam 3× langs')
        // The Snap stays a surprise until it happened.
        await expect(page.getByTestId('extras-row-snap')).toHaveCount(0)
        await expect(page.getByTestId('extras-footnote')).toContainText('mag je één keer knippen')
    })

    test('nothing is named before it is found', async ({ page }) => {
        await seed(page)
        await page.goto('/explore/extras')
        await expect(page.getByTestId('extras-set-infinity_stones').getByRole('heading', { level: 2 })).toHaveText('Nog geheim')
        for (const code of ['the_watcher', 'stan_lee']) await expect(page.getByTestId(`extras-row-${code}`)).toContainText('Nog niet gevonden')
        await expect(page.getByTestId('extras-footnote')).not.toContainText('knippen')
        await expect(page.getByTestId('extras-page')).not.toContainText(/Infinity|Stone|stenen|Watcher|Stan Lee|3D/)

        await page.goto('/settings')
        const row = page.getByTestId('toggle-hidden-extras').locator('xpath=ancestor-or-self::*[contains(., "Easter eggs")][1]')
        await expect(row).toContainText('Easter eggs')
        await expect(row).not.toContainText(/Infinity|Watcher|Stan Lee/)
    })

    test('nothing found: every item is a "?", counts read 0 van 6', async ({ page }) => {
        await seed(page)
        await page.goto('/explore/extras')
        await expect(page.getByTestId('extras-count-infinity_stones')).toHaveText('0 van 6')
        await expect(page.locator('[data-found="true"]')).toHaveCount(0)
        await page.goto('/explore')
        await expect(page.getByTestId('hub-extras')).toContainText('0 van 6')
    })

    test('a discovery shows the found moment and is stored on the device', async ({ page }) => {
        await seed(page)
        await page.goto(EXPLORE_WITH_SPACE_STONE)
        // A real button of at least 44px at the slot of the page; its name never says what it is.
        const spot = page.getByTestId('collectible-space_stone')
        await expect(spot).toBeVisible()
        await expect(spot).toHaveAccessibleName('Iets verstopts')
        await expect(page.locator('html')).toHaveAttribute('data-hunt', 'space_stone@explore:page_end')
        const box = (await spot.boundingBox())!
        expect(box.width).toBeGreaterThanOrEqual(44)
        expect(box.height).toBeGreaterThanOrEqual(44)
        // It sits after everything else: nothing of the hub lies below it.
        const hub = (await page.getByTestId('hub-extras').boundingBox())!
        expect(box.y).toBeGreaterThanOrEqual(hub.y + hub.height - 1)
        // Keyboard: focus and Enter find it.
        await spot.focus()
        await page.keyboard.press('Enter')
        await expect(page.getByText('Je vond de Space Stone · 1 van 6')).toBeVisible()
        await expect(page.getByTestId('collectible-space_stone')).toHaveCount(0)
        await expect(page.locator('html')).not.toHaveAttribute('data-hunt', /space_stone/)
        const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:extras') ?? '{}'))
        expect(stored.found.space_stone.count).toBe(1)
        await page.goto('/explore/extras')
        await expect(page.getByTestId('extras-count-infinity_stones')).toHaveText('1 van 6')
        await expect(page.getByTestId('extras-item-space_stone')).toHaveAttribute('data-found', 'true')
    })

    test('an empty slot takes no room: the hub is as tall with and without a hidden item above the fold', async ({ page }) => {
        await seed(page)
        await page.goto('/explore')
        await expect(page.getByTestId('explore-hub')).toBeVisible()
        await expect(page.locator('[data-testid^="collectible-"]')).toHaveCount(0)
        const before = (await page.getByTestId('hub-extras').boundingBox())!
        await page.goto(EXPLORE_WITH_SPACE_STONE)
        await expect(page.getByTestId('collectible-space_stone')).toBeVisible()
        const after = (await page.getByTestId('hub-extras').boundingBox())!
        expect(after.y).toBe(before.y)
        expect(after.height).toBe(before.height)
    })

    test('the same item can be put on another page, at a slot of that page', async ({ page }) => {
        await seed(page)
        await page.goto('/privacy?hunt=soul_stone:legal:page_end')
        await expect(page.getByTestId('collectible-soul_stone')).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('data-hunt', 'soul_stone@legal:page_end')
        // Asked for another area than this page's: nothing shows here.
        await page.goto('/privacy?hunt=soul_stone:explore')
        await expect(page.getByTestId('legal-privacy')).toBeVisible()
        await settle(page)
        await expect(page.locator('[data-testid^="collectible-"]')).toHaveCount(0)
    })

    test('"Easter eggs" off: nothing to find', async ({ page }) => {
        await seed(page, { extra: { 'loregeek:hidden-extras': 'false' } })
        await page.goto(EXPLORE_WITH_SPACE_STONE)
        await expect(page.getByTestId('explore-hub')).toBeVisible()
        await settle(page)
        await expect(page.getByTestId('collectible-space_stone')).toHaveCount(0)
        await page.goto('/explore/extras')
        await expect(page.getByTestId('extras-off')).toBeVisible()
    })

    test('the Snap under "Minder beweging" shows only the message', async ({ page }) => {
        await seed(page, { extras: FIVE_STONES, extra: { 'loregeek:reduced-motion': 'true' } })
        await page.goto(EXPLORE_WITH_SPACE_STONE)
        await page.getByTestId('collectible-space_stone').click()
        const card = page.getByTestId('snap-moment')
        await expect(card).toBeVisible()
        await expect(page.getByTestId('snap-text')).toContainText('Je knipte met je vingers')
        await expect(page.getByTestId('snap-reduced-note')).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.dataset.snap)).toBeUndefined()
        // Snap is stored as its own extra.
        const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:extras') ?? '{}'))
        expect(stored.found.snap.count).toBe(1)
        expect(stored.found.space_stone.count).toBe(1)
    })

    test('the Snap with motion thins the list for a few seconds', async ({ page }) => {
        await seed(page, { extras: FIVE_STONES, extra: { 'loregeek:reduced-motion': 'false' } })
        await page.goto(EXPLORE_WITH_SPACE_STONE)
        await page.getByTestId('collectible-space_stone').click()
        await expect(page.getByTestId('snap-moment')).toBeVisible()
        await expect(page.getByTestId('snap-reduced-note')).toHaveCount(0)
        expect(await page.evaluate(() => document.documentElement.dataset.snap)).toBe('active')
    })

    test('Stan Lee drops by with a toast and his visit is counted', async ({ page }) => {
        await page.addInitScript(() => { Math.random = () => 0 })
        await seed(page)
        await page.goto('/explore')
        await expect(page.getByText('Excelsior! Stan Lee kwam even langs.')).toBeVisible({ timeout: 8000 })
        const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:extras') ?? '{}'))
        expect(stored.found.stan_lee.count).toBe(1)
    })
})

test.describe('Multiverse', () => {
    test('five universes with their counts', async ({ page }) => {
        await seed(page)
        await page.goto('/explore/multiverse')
        await expect(page.getByRole('heading', { level: 1, name: 'Multiverse' })).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Universums · 5' })).toBeVisible()
        const expected: Array<[string, string]> = [
            ['fox-verse', '13 films · 2000–2020'],
            ['sony-verse', '6 films · 2018–2024'],
            ['raimi-verse', '3 films · 2002–2007'],
            ['webb-verse', '2 films · 2012–2014'],
            ['blade-verse', '3 films · 1998–2004'],
        ]
        for (const [code, meta] of expected) await expect(page.getByTestId(`universe-${code}`).getByTestId('universe-meta')).toHaveText(meta)
    })

    test('locked branches name no title anywhere in the DOM', async ({ page }) => {
        await seed(page)
        await page.goto('/explore/multiverse')
        const section = page.getByTestId('branches')
        await expect(section).toContainText('Vertakkingen · 9')
        await expect(section).toContainText('0 van 9 vrijgespeeld')
        await expect(page.getByTestId('branch-locked')).toHaveCount(3)
        await expect(page.getByTestId('branch-locked').first()).toHaveText('Vrij na een titel in Fase 3')
        await expect(page.getByTestId('branch-unlocked')).toHaveCount(0)
        await expect(page.getByTestId('branches-rest')).toContainText(/En nog 6, in Fase 4 en 5|\+ 6 andere, in Fase 4 en 5/)

        const html = await page.content()
        // Event names and the names of the titles the branches come from, except "Blade" (also a universe on this page).
        const names = [
            ...branches.map(branch => branch.event_name),
            ...branches.map(branch => mcuTitles.find(title => title.slug === branch.source_title_slug)?.title).filter((name): name is string => Boolean(name)),
        ]
        expect(names.length).toBeGreaterThan(8)
        for (const name of names) expect(html, `"${name}" leaks into the DOM`).not.toContain(name)
        expect(html).not.toContain('Avengers: Endgame')
    })

    test('watching a source title unlocks its branch by name', async ({ page }) => {
        await seed(page, { watched: ['iron-man', 'avengers-endgame'] })
        await page.goto('/explore/multiverse')
        await expect(page.getByTestId('branches')).toContainText('1 van 9 vrijgespeeld')
        const unlocked = page.getByTestId('branch-unlocked')
        await expect(unlocked).toHaveCount(1)
        await expect(unlocked).toContainText('Endgame Time Heist')
        await expect(unlocked).toContainText('Ontstaat in Avengers: Endgame')
        await expect(page.getByTestId('branch-locked')).toHaveCount(3)
    })

    test('universe detail: counts, watch status and no effect on main progress', async ({ page }) => {
        await seed(page)
        await page.goto('/explore/multiverse/fox-verse')
        await expect(page.getByRole('heading', { level: 1, name: 'Fox X-Men' })).toBeVisible()
        await expect(page.getByTestId('universe-detail-meta')).toHaveText('13 films · 2000–2020 · telt niet mee in je voortgang')
        await expect(page.getByTestId('universe-title')).toHaveCount(4)
        await page.getByTestId('universe-show-all').click()
        await expect(page.getByTestId('universe-title')).toHaveCount(13)
        await page.getByTestId('universe-title').first().getByRole('button').click()
        await expect(page.getByTestId('universe-title').first().getByRole('button')).toHaveAttribute('aria-pressed', 'true')
        // Main progress counts only Earth-616 titles: still just Iron Man.
        await page.goto('/timeline')
        await expect(page.getByTestId('timeline-list')).toBeVisible()
        await expect(page.getByTestId('watched-count').first()).toHaveText('1')
        await expect(page.getByTestId('watched-total').first()).toContainText('van 68')
        const counts: Array<[string, number]> = [['sony-verse', 6], ['raimi-verse', 3], ['webb-verse', 2], ['blade-verse', 3]]
        for (const [code, n] of counts) {
            await page.goto(`/explore/multiverse/${code}`)
            if (n > 4) await page.getByTestId('universe-show-all').click()
            await expect(page.getByTestId('universe-title')).toHaveCount(n)
        }
    })

    test('unknown universe shows an empty state', async ({ page }) => {
        await seed(page)
        await page.goto('/explore/multiverse/nope')
        await expect(page.getByTestId('universe-missing')).toBeVisible()
    })
})

test.describe('location lock names no title (location screen, with or without WebGL)', () => {
    for (const [name, size] of [['mobile', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 900 }]] as const) {
        test(`Alfheim at ${name}: phase only, no title name in the panel`, async ({ page }) => {
            await page.setViewportSize(size)
            await seed(page)
            // Werelden is gone: the place opens as its location screen (no ?from=, so no origin title).
            await page.goto('/location/alfheim')
            const panel = page.getByTestId('location-panel').filter({ visible: true })
            await expect(panel).toBeVisible()
            await expect(panel.getByTestId('location-hidden-text')).toHaveText('Meer info komt vrij na een titel in Fase 1')
            // Alfheim unlocks after Thor (Phase 1): neither the title nor "Verborgen tot" copy appears.
            const html = await panel.evaluate(el => el.outerHTML)
            expect(html).not.toContain('Thor')
        })

        test(`Asgard at ${name}: later titles are a count, not names or posters`, async ({ page }) => {
            await page.setViewportSize(size)
            await seed(page)
            await page.goto('/location/asgard')
            const panel = page.getByTestId('location-panel').filter({ visible: true })
            await expect(panel).toBeVisible()
            await expect(panel).toContainText('7 titels')
            await expect(panel.getByTestId('location-later')).toHaveText('+7 latere titels')
            await expect(panel.getByRole('link')).toHaveCount(0)
            const html = await panel.evaluate(el => el.outerHTML)
            for (const name of ['Avengers: Endgame', 'Thor: Love and Thunder', 'Thor: Ragnarok']) expect(html).not.toContain(name)
        })
    }
})

test.describe('screenshots', () => {
    test.skip(!SCRATCHPAD, 'set E2E_SCREENSHOT_DIR to write the comparison screenshots')

    for (const width of [390, 1280]) {
        test(`extras, multiverse and moments at ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            await seed(page, { extras: { space_stone: { foundAt: AT, count: 1 }, the_watcher: { foundAt: AT, count: 1 }, stan_lee: { foundAt: AT, count: 1 } } })
            await page.goto('/explore/extras')
            await expect(page.getByTestId('extras-page')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase11-extras-${width}.png`, fullPage: true })

            await page.goto('/explore/multiverse')
            await expect(page.getByTestId('multiverse-page')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase11-multiverse-${width}.png`, fullPage: true })

            await page.goto('/explore/multiverse/fox-verse')
            await expect(page.getByTestId('universe-page')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase11-universe-${width}.png`, fullPage: true })
        })

        test(`discovery moments at ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            await seed(page, { extras: FIVE_STONES, extra: { 'loregeek:reduced-motion': 'true' } })
            await page.goto('/timeline')
            await expect(page.getByTestId('timeline-list')).toBeVisible()
            await page.goto(EXPLORE_WITH_SPACE_STONE)
            await page.getByTestId('collectible-space_stone').click()
            await expect(page.getByTestId('snap-moment')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase11-snap-${width}.png` })

            // Stone toast on a fresh device.
            await page.evaluate(() => { localStorage.removeItem('loregeek:extras') })
            await page.reload()
            await page.getByTestId('collectible-space_stone').click()
            await expect(page.getByText('Je vond de Space Stone · 1 van 6')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase11-stone-${width}.png` })
        })
    }
})
