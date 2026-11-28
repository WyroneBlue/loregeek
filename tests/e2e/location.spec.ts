import type { Page } from '@playwright/test'
import { locationAlias } from '../../shared/catalog/locations'
import { expect, test } from './fixtures'

/**
 * Locations from the title page, phase 2 (docs/plan-locations.md; design
 * B2Kjx / T8jWMT, name lock k49s3l / RTLCm, rules uTVdg): the location
 * screen with Back, the switcher, the origin title, the name lock with its
 * neutral URL and tab title, the canonical key, the not-found state and the
 * no-WebGL page. Nothing here depends on rendered pixels; the scene checks
 * only run when the headless browser really has WebGL.
 */

const VOID_ALIAS = locationAlias('the-void')
const NAME_LEAK = /void|citadel/i

async function seed(page: Page, watched: string[] = ['iron-man'], extra: Record<string, string> = {}) {
    await page.addInitScript(({ watched, extra }) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const at = '2026-11-26T00:00:00.000Z'
        const entries = Object.fromEntries(watched.map(slug => [slug, { status: 'watched', at }]))
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries, ticks: 0 }))
        localStorage.setItem('loregeek:locale', '"nl"')
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value)
    }, { watched, extra })
}

/** Makes every WebGL context request fail, as on a device without 3D. */
async function disableWebgl(page: Page) {
    await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string, ...rest: unknown[]) {
            if (/webgl/i.test(id)) return null
            return (original as (...args: unknown[]) => unknown).call(this, id, ...rest)
        } as typeof original
    })
}

async function hasWebgl(page: Page): Promise<boolean> {
    return page.evaluate(() => {
        const canvas = document.createElement('canvas')
        return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
    })
}

/** The rendered page without scripts: what a viewer (or a screen reader) can find. */
async function visibleMarkup(page: Page): Promise<string> {
    return page.evaluate(() => {
        const copy = document.body.cloneNode(true) as HTMLElement
        copy.querySelectorAll('script, style, template').forEach(node => node.remove())
        return copy.innerHTML
    })
}

test.use({ viewport: { width: 390, height: 844 } })

test.describe('location screen', () => {
    test('a deep link without ?from= goes back to the timeline', async ({ page }) => {
        await seed(page)
        await page.goto('/location/asgard')
        await expect(page.getByTestId('location-panel')).toBeVisible()
        await expect(page.getByRole('heading', { level: 1, name: 'Asgard' })).toBeVisible()
        await expect(page).toHaveTitle(/Asgard/)
        await expect(page.getByTestId('location-switcher')).toHaveCount(0)
        const back = page.getByRole('button', { name: 'Terug naar tijdlijn' })
        await expect(back).toBeVisible()
        await back.click()
        await expect(page).toHaveURL(/\/timeline$/)
        // The location screen belongs to the timeline tab.
        await page.goto('/location/asgard')
        await expect(page.getByTestId('location-panel')).toBeVisible()
        await expect(page.locator('nav a[href="/timeline"][aria-current="page"]').filter({ visible: true })).toHaveCount(1)
    })

    test('lists the origin title while unwatched, and Back and Esc lead to it', async ({ page }) => {
        await seed(page)
        await page.goto('/location/asgard?from=thor')
        const panel = page.getByTestId('location-panel')
        await expect(panel).toBeVisible()
        const origin = panel.locator('a[href="/title/thor"]')
        await expect(origin).toHaveAttribute('data-origin', 'true')
        await expect(origin).toHaveAttribute('aria-label', 'Thor, je kwam hiervandaan')
        // Seven titles at Asgard: the origin is shown, the other six are only counted.
        await expect(panel.getByTestId('location-later')).toHaveText('+6 latere titels')
        await expect(page.getByRole('button', { name: 'Terug naar Thor' })).toBeVisible()

        // The other places of Thor; switching keeps ?from= and replaces the entry.
        const switcher = page.getByTestId('location-switcher').filter({ visible: true })
        await expect(switcher.getByTestId('location-chip')).toHaveCount(3)
        await expect(switcher.locator('[aria-current="page"]')).toContainText('Asgard')
        await switcher.getByRole('link', { name: 'Jotunheim' }).click()
        await expect(page).toHaveURL(/\/location\/jotunheim\?from=thor$/)
        await expect(page.getByRole('heading', { level: 1, name: 'Jotunheim' })).toBeVisible()

        await page.keyboard.press('Escape')
        await expect(page).toHaveURL(/\/title\/thor$/)
    })

    test('a ?from= title the place does not list does not count', async ({ page }) => {
        await seed(page)
        await page.goto('/location/asgard?from=iron-man')
        await expect(page.getByTestId('location-panel')).toBeVisible()
        await expect(page.getByRole('button', { name: 'Terug naar tijdlijn' })).toBeVisible()
        await expect(page.getByTestId('location-panel').locator('[data-origin]')).toHaveCount(0)
    })

    test('desktop: Back and the switcher list sit in the start panel (WebGL only)', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 })
        await seed(page)
        await page.goto('/location/asgard?from=thor')
        await expect(page.getByTestId('location-panel')).toBeVisible()
        test.skip(!(await hasWebgl(page)), 'no WebGL in this headless browser')
        const aside = page.getByTestId('location-aside')
        await expect(aside).toBeVisible()
        await expect(aside.getByRole('button', { name: 'Terug naar Thor' })).toBeVisible()
        await expect(aside.getByText('Locaties in Thor')).toBeVisible()
        await expect(aside.getByTestId('location-switcher-item')).toHaveCount(3)
        await expect(aside.locator('[aria-current="page"]')).toContainText('Asgard')
        await expect(page.getByTestId('location-screen')).toHaveAttribute('data-scene-world', 'world', { timeout: 15_000 })
    })
})

test.describe('name lock', () => {
    test('no name in the URL, the tab title or the DOM for a locked viewer', async ({ page }) => {
        await seed(page)
        await page.goto(`/location/${VOID_ALIAS}?from=loki`)
        const panel = page.getByTestId('location-panel')
        await expect(panel).toBeVisible()
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Verborgen plek 1')
        await expect(panel.getByTestId('location-locked-text')).toHaveText('Een plek die je later leert kennen. Meer na een titel in Fase 4.')
        await expect(panel.getByTestId('location-safe')).toHaveCount(0)
        await expect(page).toHaveTitle(/Verborgen plek 1/)

        const url = new URL(page.url())
        expect(url.pathname).toBe(`/location/${VOID_ALIAS}`)
        expect(url.pathname).not.toMatch(NAME_LEAK)
        expect(await page.title()).not.toMatch(NAME_LEAK)
        expect(await visibleMarkup(page)).not.toMatch(NAME_LEAK)

        // The other locked place of Loki is numbered and linked by its alias too.
        const switcher = page.getByTestId('location-switcher').filter({ visible: true })
        await expect(switcher.getByRole('link', { name: 'Verborgen plek 2' })).toHaveAttribute('href', `/location/${locationAlias('citadel-end-of-time')}?from=loki`)
        await expect(page.getByTestId('location-page')).toHaveAttribute('data-name-locked', 'true')

        if (await hasWebgl(page)) {
            await expect(page.getByTestId('location-screen')).toHaveAttribute('data-scene-world', 'mist', { timeout: 15_000 })
        }
    })

    test('"Toch tonen" reveals the name and the text while the URL and tab title stay neutral', async ({ page }) => {
        await seed(page)
        await page.goto(`/location/${VOID_ALIAS}?from=loki`)
        const panel = page.getByTestId('location-panel')
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Verborgen plek 1')
        await panel.getByTestId('location-reveal').click()
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Void')
        await expect(panel.getByTestId('location-safe')).toBeVisible()
        await expect(panel.getByTestId('location-extended')).toBeVisible()
        await expect(panel.getByTestId('location-locked-text')).toHaveCount(0)

        expect(new URL(page.url()).pathname).toBe(`/location/${VOID_ALIAS}`)
        await expect(page).toHaveTitle(/Verborgen plek 1/)
        expect(await page.title()).not.toMatch(NAME_LEAK)
        if (await hasWebgl(page)) {
            await expect(page.getByTestId('location-screen')).toHaveAttribute('data-scene-world', 'world', { timeout: 15_000 })
        }
    })

    test('a real id is replaced by the alias while the name is locked', async ({ page }) => {
        await seed(page)
        await page.goto('/location/the-void?from=loki')
        await expect(page).toHaveURL(new RegExp(`/location/${VOID_ALIAS}\\?from=loki$`))
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Verborgen plek 1')
        expect(await page.title()).not.toMatch(NAME_LEAK)
        // The replace leaves no entry with the name behind.
        expect(await page.evaluate(() => window.history.length)).toBeLessThanOrEqual(2)
    })

    test('an alias is replaced by the id once the name is not locked', async ({ page }) => {
        // The spoiler title is watched.
        await seed(page, ['iron-man', 'loki'])
        await page.goto(`/location/${VOID_ALIAS}?from=loki`)
        await expect(page).toHaveURL(/\/location\/the-void\?from=loki$/)
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Void')
        await expect(page).toHaveTitle(/The Void/)
    })

    test('an alias is replaced by the id with the spoiler filter off', async ({ page }) => {
        await seed(page, ['iron-man'], { 'loregeek:spoiler-filter': 'false' })
        await page.goto(`/location/${VOID_ALIAS}`)
        await expect(page).toHaveURL(/\/location\/the-void$/)
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Void')
    })
})

test.describe('unknown place', () => {
    test('shows the not-found state with one way out to the origin title', async ({ page }) => {
        await seed(page)
        await page.goto('/location/atlantis?from=thor')
        const empty = page.getByTestId('location-not-found')
        await expect(empty).toBeVisible()
        await expect(page.getByRole('heading', { level: 1, name: 'Plek niet gevonden' })).toBeVisible()
        await expect(empty.getByRole('link')).toHaveCount(1)
        await expect(empty.getByRole('button')).toHaveCount(0)
        const out = empty.getByRole('link', { name: 'Terug naar Thor' })
        await expect(out).toHaveAttribute('href', '/title/thor')
        await expect(page).toHaveTitle(/Plek niet gevonden/)
    })

    test('without a valid ?from= the way out is the timeline', async ({ page }) => {
        await seed(page)
        await page.goto('/location/hidden-zzzz?from=no-such-title')
        const empty = page.getByTestId('location-not-found')
        await expect(empty).toBeVisible()
        await expect(empty.getByRole('link', { name: 'Terug naar tijdlijn' })).toHaveAttribute('href', '/timeline')
    })
})

test.describe('no WebGL', () => {
    test('the panel becomes the page, with a still look', async ({ page }) => {
        await seed(page)
        await disableWebgl(page)
        await page.goto('/location/asgard?from=thor')
        const fallback = page.getByTestId('location-fallback')
        await expect(fallback).toBeVisible()
        await expect(fallback.getByTestId('location-panel')).toBeVisible()
        await expect(fallback.getByTestId('location-still')).toHaveAttribute('data-still', 'world')
        await expect(page.getByRole('heading', { level: 1, name: 'Asgard' })).toBeVisible()
        await expect(page.getByTestId('location-screen')).toHaveCount(0)
        await expect(page.locator('canvas')).toHaveCount(0)
        await expect(page.getByTestId('three-unavailable')).toHaveCount(0)
        // No close button anywhere on the location screen.
        await expect(page.getByRole('button', { name: 'Sluiten' })).toHaveCount(0)
        await expect(fallback.getByTestId('location-switcher').getByTestId('location-chip')).toHaveCount(3)

        await page.getByRole('button', { name: 'Terug naar Thor' }).click()
        await expect(page).toHaveURL(/\/title\/thor$/)
    })

    test('a locked place shows the neutral still and no name', async ({ page }) => {
        await seed(page)
        await disableWebgl(page)
        await page.goto(`/location/${VOID_ALIAS}?from=loki`)
        await expect(page.getByTestId('location-still')).toHaveAttribute('data-still', 'mist')
        expect(await visibleMarkup(page)).not.toMatch(NAME_LEAK)
        await page.getByTestId('location-reveal').click()
        await expect(page.getByTestId('location-still')).toHaveAttribute('data-still', 'world')
    })
})

/**
 * Phase 3, the Earth variant (design yKIOC / y7Mlt / AMhEe, rules uTVdg 6, 9
 * and 10): the globe on the pin, the rows panel, "Hele aarde", pin switches
 * as a replace, the masked pin of a locked place and the localized Earth.
 */
const NY = '/location/new-york-sanctum?from=the-avengers'
const NEW_ASGARD_LEAK = /new[ -]asgard/i

test.describe('Earth variant', () => {
    test('Earth place shows rows and Hele aarde, no close button', async ({ page }) => {
        await seed(page)
        await page.goto(NY)
        const panel = page.getByTestId('location-panel').filter({ visible: true })
        await expect(panel).toHaveAttribute('data-variant', 'rows')
        await expect(page.getByRole('heading', { level: 1, name: 'New York City' })).toBeVisible()
        await expect(panel.getByRole('button', { name: 'Hele aarde' })).toBeVisible()
        // The origin title is a row, even unwatched (rule 10).
        await expect(panel.locator('a[href="/title/the-avengers"]')).toContainText('je kwam hiervandaan')
        await expect(page.getByRole('button', { name: 'Sluiten' })).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Terug naar The Avengers' }).filter({ visible: true })).toHaveCount(1)
        if (await hasWebgl(page)) {
            const screen = page.getByTestId('location-screen')
            await expect(screen).toHaveAttribute('data-scene', 'earth')
            await expect(screen).toHaveAttribute('data-pin', 'selected')
            // The globe settings stay reachable (and with them the FPS hint).
            await page.getByTestId('view3d-settings-open').click()
            await expect(page.getByTestId('view3d-settings-sheet').filter({ visible: true }).first()).toBeVisible()
        }
    })

    test('pin switch replaces the URL and Back still returns to the title', async ({ page }) => {
        await seed(page)
        await page.goto(NY)
        await expect(page.getByTestId('location-panel')).toBeVisible()
        test.skip(!(await hasWebgl(page)), 'no WebGL in this headless browser')
        await expect(page.locator('canvas')).toHaveCount(1, { timeout: 15_000 })
        // Marks the globe, to see that a pin switch keeps it mounted.
        await page.locator('canvas').evaluate((canvas) => {
            canvas.setAttribute('data-e2e-globe', 'kept')
        })
        const entries = await page.evaluate(() => window.history.length)

        // The canvas is pointer-only; the place list is the keyboard way to every pin.
        const london = page.getByTestId('location-earth-places').getByRole('button', { name: 'London' })
        await london.focus()
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(/\/location\/london\?from=the-avengers$/)
        await expect(page.getByRole('heading', { level: 1, name: 'London' })).toBeVisible()
        await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
        await expect(page.locator('canvas[data-e2e-globe="kept"]')).toHaveCount(1)
        expect(await page.evaluate(() => window.history.length)).toBe(entries)

        // London does not list The Avengers, but Back still leads to it.
        await page.getByRole('button', { name: 'Terug naar The Avengers' }).filter({ visible: true }).click()
        await expect(page).toHaveURL(/\/title\/the-avengers$/)
    })

    test('Hele aarde goes to /location/earth and shows the Earth panel', async ({ page }) => {
        await seed(page)
        await page.goto(NY)
        await page.getByTestId('location-panel').filter({ visible: true }).getByRole('button', { name: 'Hele aarde' }).click()
        await expect(page).toHaveURL(/\/location\/earth\?from=the-avengers$/)
        const panel = page.getByTestId('location-panel').filter({ visible: true })
        await expect(page.getByRole('heading', { level: 1, name: 'Aarde' })).toBeVisible()
        await expect(panel).toHaveAttribute('data-variant', 'rows')
        await expect(page.getByRole('button', { name: 'Hele aarde' })).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Sluiten' })).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Terug naar The Avengers' }).filter({ visible: true })).toHaveCount(1)
        if (await hasWebgl(page)) {
            await expect(page.getByTestId('location-screen')).toHaveAttribute('data-pin', 'none')
        }
    })

    test('locked pin has no label and the name is not in the DOM', async ({ page }) => {
        // New Asgard is locked until Avengers: Endgame is watched.
        await seed(page)
        await page.goto(NY)
        await expect(page.getByTestId('location-panel')).toBeVisible()
        test.skip(!(await hasWebgl(page)), 'no WebGL in this headless browser')
        await expect(page.getByTestId('location-screen')).toHaveAttribute('data-unlabelled-pins', '1')
        const list = page.getByTestId('location-earth-places')
        await expect(list.getByRole('button', { name: 'Verborgen plek' })).toHaveCount(1)
        expect(await visibleMarkup(page)).not.toMatch(NEW_ASGARD_LEAK)

        // Opening the locked pin: the alias in the URL, the neutral heading and tab title.
        await list.getByRole('button', { name: 'Verborgen plek' }).focus()
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(new RegExp(`/location/${locationAlias('new-asgard')}\\?from=the-avengers$`))
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Verborgen plek')
        await expect(page).toHaveTitle(/Verborgen plek/)
        expect(await page.title()).not.toMatch(NEW_ASGARD_LEAK)
        expect(await visibleMarkup(page)).not.toMatch(NEW_ASGARD_LEAK)
    })

    test('Earth label is localized (nl: Aarde)', async ({ page }) => {
        await seed(page)
        await page.goto('/location/earth?from=thor')
        await expect(page.getByRole('heading', { level: 1, name: 'Aarde' })).toBeVisible()
        await expect(page).toHaveTitle(/Aarde/)
        const switcher = page.getByTestId('location-switcher').filter({ visible: true })
        await expect(switcher.locator('[aria-current="page"]')).toHaveText('Aarde')
        expect(await page.getByTestId('location-panel').filter({ visible: true }).innerText()).not.toMatch(/\bEarth\b/)
    })

    test('Earth label follows the language (en: Earth)', async ({ page }) => {
        await seed(page, ['iron-man'], { 'loregeek:locale': '"en"' })
        await page.goto('/location/asgard?from=thor')
        const switcher = page.getByTestId('location-switcher').filter({ visible: true })
        await expect(switcher.getByRole('link', { name: 'Earth' })).toBeVisible()
        await switcher.getByRole('link', { name: 'Earth' }).click()
        await expect(page.getByRole('heading', { level: 1, name: 'Earth' })).toBeVisible()
    })

    test('tablet panel is a full-width sheet', async ({ page }) => {
        await page.setViewportSize({ width: 768, height: 1024 })
        await seed(page)
        for (const path of ['/location/asgard?from=thor', NY]) {
            await page.goto(path)
            const panel = page.getByTestId('location-panel').filter({ visible: true })
            await expect(panel).toBeVisible()
            test.skip(!(await hasWebgl(page)), 'no WebGL in this headless browser')
            const box = await panel.boundingBox()
            expect(box?.x).toBe(0)
            expect(box?.width).toBe(768)
            expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(1024)
        }
    })
})

/**
 * Locations phase 4: the Locations block on the title page (design DsG3b /
 * w6tAG / u9ipde, states fxqS9). At most two rows of chips, "+N meer" that
 * expands in place, the name lock on the chips, and Back from the location
 * screen putting focus back on the chip that was opened.
 */
test.describe('Locations block on the title page', () => {
    /** True when node a comes before node b in the document. */
    async function isBefore(page: Page, a: string, b: string): Promise<boolean> {
        return page.evaluate(([first, second]) => {
            const x = document.querySelector(first!)
            const y = document.querySelector(second!)
            if (!x || !y) throw new Error(`missing ${x ? second : first}`)
            return Boolean(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING)
        }, [a, b])
    }

    const BLOCK = '[data-testid="title-locations"]'
    const SUMMARY = 'section[aria-labelledby="synopsis-heading"]'

    test('a malformed reviews response shows the reviews error state, not a crash', async ({ page }) => {
        const errors: string[] = []
        page.on('pageerror', error => errors.push(error.message))
        // A static host or CDN answering with the SPA fallback HTML.
        await page.route(url => url.pathname === '/api/reviews', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!DOCTYPE html><html><body></body></html>' }))
        await seed(page)
        await page.goto('/title/thor')
        await expect(page.getByTestId('reviews-error')).toBeVisible()
        await expect(page.getByTestId('title-locations')).toBeVisible()
        expect(errors.filter(message => message.includes('filter'))).toEqual([])
    })

    test('block after Summary on mobile, side column on desktop', async ({ page }) => {
        // No /api stub: without an API the reviews block shows its error state instead of crashing.
        await seed(page)
        await page.goto('/title/thor')
        const block = page.getByTestId('title-locations')
        await expect(block).toBeVisible()
        await expect(block.getByRole('heading', { level: 2, name: 'Locaties' })).toBeVisible()
        await expect(block).toHaveCount(1)
        expect(await isBefore(page, SUMMARY, BLOCK)).toBe(true)
        // Thor is not watched yet: the reviews come after the summary, and after the block.
        await expect(page.getByTestId('title-reviews')).toBeAttached()
        expect(await isBefore(page, BLOCK, '[data-testid="title-reviews"]')).toBe(true)
        expect(await block.evaluate(node => node.closest('aside') === null)).toBe(true)

        await page.setViewportSize({ width: 768, height: 1024 })
        await expect(block).toHaveCount(1)
        expect(await isBefore(page, SUMMARY, BLOCK)).toBe(true)
        expect(await block.evaluate(node => node.closest('aside') === null)).toBe(true)

        await page.setViewportSize({ width: 1280, height: 900 })
        // In the aside, under the title facts (one block: the main-column one is gone).
        await expect(page.locator(`aside ${BLOCK}`)).toBeVisible()
        await expect(page.getByTestId('title-locations')).toHaveCount(1)
        expect(await isBefore(page, 'aside [data-testid="title-facts"]', BLOCK)).toBe(true)
    })

    test('no block without locations', async ({ page }) => {
        await seed(page)
        await page.goto('/title/i-am-groot')
        await expect(page.getByTestId('title-heading')).toBeVisible()
        await expect(page.getByTestId('title-locations')).toHaveCount(0)
        await expect(page.getByRole('heading', { name: 'Locaties' })).toHaveCount(0)
        await page.setViewportSize({ width: 1280, height: 900 })
        await expect(page.getByTestId('title-heading')).toBeVisible()
        await expect(page.getByTestId('title-locations')).toHaveCount(0)
    })

    test('Earth chip only without a specific Earth place', async ({ page }) => {
        await seed(page)
        await page.goto('/title/thor')
        const thor = page.getByTestId('title-locations-list')
        await expect(thor.getByRole('link')).toHaveText(['Aarde', 'Asgard', 'Jotunheim'])
        const earth = thor.getByRole('link', { name: 'Open locatie Aarde' })
        await expect(earth).toHaveAttribute('href', '/location/earth?from=thor')
        await expect(thor.getByRole('link', { name: 'Open locatie Asgard' })).toHaveAttribute('href', '/location/asgard?from=thor')

        // Iron Man 3: Earth and Malibu in the data, so only Malibu, with a muted "Aarde".
        await page.goto('/title/iron-man-3')
        const im3 = page.getByTestId('title-locations-list')
        await expect(im3.getByRole('link')).toHaveCount(1)
        const malibu = im3.getByRole('link', { name: 'Open locatie Malibu' })
        await expect(malibu).toHaveAttribute('href', '/location/malibu?from=iron-man-3')
        await expect(malibu).toContainText('Malibu')
        await expect(malibu.locator('.text-fg-muted')).toHaveText('Aarde')
        await expect(im3.getByRole('link', { name: 'Open locatie Aarde' })).toHaveCount(0)
    })

    test('+N more expands in place and Show less collapses', async ({ page }) => {
        await seed(page)
        await page.goto('/title/avengers-infinity-war')
        const list = page.getByTestId('title-locations-list')
        const toggle = page.getByTestId('title-locations-toggle')
        await expect(toggle).toBeVisible()
        const shown = await list.getByRole('link').count()
        expect(shown).toBeGreaterThan(0)
        expect(shown).toBeLessThan(10)
        await expect(toggle).toHaveText(`+${10 - shown} meer`)
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        await expect(toggle).toHaveAttribute('aria-controls', 'title-locations-list')

        // Two rows at most: the more chip closes row 2.
        const first = await list.getByRole('link').first().boundingBox()
        const more = await toggle.boundingBox()
        expect(Math.round((more?.y ?? 0) - (first?.y ?? 0))).toBe(44)

        const url = page.url()
        await toggle.click()
        await expect(list.getByRole('link')).toHaveCount(10)
        await expect(toggle).toHaveText('Toon minder')
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        await expect(toggle).toBeFocused()
        expect(page.url()).toBe(url)
        // "Toon minder" is the last chip.
        expect(await list.evaluate(node => node.lastElementChild?.querySelector('[data-testid="title-locations-toggle"]') !== null)).toBe(true)

        await toggle.click()
        await expect(list.getByRole('link')).toHaveCount(shown)
        await expect(toggle).toHaveText(`+${10 - shown} meer`)
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')

        // Tablet: all 10 fit in two rows, so no "+N meer" (the rule is rows, not chips).
        await page.setViewportSize({ width: 768, height: 1024 })
        await expect(list.getByRole('link')).toHaveCount(10)
        await expect(toggle).toHaveCount(0)
    })

    test('Loki shows Verborgen plek 1 and 2 and no locked name in the DOM', async ({ page }) => {
        await seed(page)
        await page.goto('/title/loki')
        const list = page.getByTestId('title-locations-list')
        await expect(list.getByRole('link')).toHaveText(['Aarde', 'Asgard', 'Verborgen plek 1', 'Verborgen plek 2', 'Time Variance Authority'])
        const hidden1 = list.getByRole('link', { name: 'Open locatie Verborgen plek 1' })
        const hidden2 = list.getByRole('link', { name: 'Open locatie Verborgen plek 2' })
        await expect(hidden1).toHaveAttribute('data-kind', 'locked')
        await expect(hidden1).toHaveAttribute('href', `/location/${VOID_ALIAS}?from=loki`)
        await expect(hidden2).toHaveAttribute('href', `/location/${locationAlias('citadel-end-of-time')}?from=loki`)
        await expect(hidden1).toHaveAttribute('id', `location-chip-${VOID_ALIAS}`)
        expect(await page.getByTestId('title-locations').evaluate(node => node.outerHTML)).not.toMatch(NAME_LEAK)
        expect(await visibleMarkup(page)).not.toMatch(NAME_LEAK)
    })

    test('Back returns focus to the chip and restores scroll', async ({ page }) => {
        await seed(page)
        await page.goto('/title/thor')
        const chip = page.getByTestId('title-locations-list').getByRole('link', { name: 'Open locatie Asgard' })
        await expect(chip).toHaveAttribute('id', 'location-chip-asgard')
        await chip.scrollIntoViewIfNeeded()
        await page.evaluate(() => window.scrollBy(0, 40))
        const scroll = await page.evaluate(() => Math.round(window.scrollY))
        expect(scroll).toBeGreaterThan(0)

        // History back (the location screen's Back button when the title is the previous entry).
        await chip.click()
        await expect(page).toHaveURL(/\/location\/asgard\?from=thor$/)
        await page.getByTestId('location-back').filter({ visible: true }).click()
        await expect(page).toHaveURL(/\/title\/thor$/)
        await expect(page.locator('#location-chip-asgard')).toBeFocused()
        await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(scroll)
        // The router does not scroll to the top afterwards.
        await page.waitForTimeout(600)
        expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(scroll)
        await expect(page.locator('#location-chip-asgard')).toBeFocused()

        // Push (the location screen opened in a fresh entry, so Back pushes the title).
        await page.locator('#location-chip-asgard').click()
        await expect(page).toHaveURL(/\/location\/asgard\?from=thor$/)
        await page.goto('/location/asgard?from=thor')
        await expect(page.getByTestId('location-panel')).toBeVisible()
        await page.getByTestId('location-back').filter({ visible: true }).click()
        await expect(page).toHaveURL(/\/title\/thor$/)
        await expect(page.locator('#location-chip-asgard')).toBeFocused()
        await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(scroll)
        await page.waitForTimeout(600)
        expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(scroll)

        // A fresh visit (not from the location screen) does not restore anything.
        await page.goto('/timeline')
        await page.goto('/title/thor')
        await expect(page.getByTestId('title-locations')).toBeVisible()
        await expect(page.locator('#location-chip-asgard')).not.toBeFocused()
    })
})
