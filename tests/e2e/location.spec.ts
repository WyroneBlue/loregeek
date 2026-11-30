import type { Page } from '@playwright/test'
import { join } from 'node:path'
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

/**
 * The names behind the name lock, as whole names. Matched in the full DOM, so
 * the "Void" scene theme of the 3D settings (not a place) is allowed.
 */
const LOCKED_NAMES = /\b(The Void|Citadel at the End of Time|New Asgard|Ego)\b/

/** The whole document as it stands, nothing removed. */
async function fullMarkup(page: Page): Promise<string> {
    return page.evaluate(() => document.documentElement.outerHTML)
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

        // The other places of Thor; switching keeps ?from= and replaces the entry. On the 3D
        // screen the island walks them (phase 5b), on the no-WebGL page the chips.
        if (await hasWebgl(page)) {
            const island = page.getByTestId('location-island').filter({ visible: true })
            await expect(island.getByTestId('location-prev')).toHaveAccessibleName('Vorige: Aarde')
            await island.getByTestId('location-next').click()
        }
        else {
            const switcher = page.getByTestId('location-switcher').filter({ visible: true })
            await expect(switcher.getByTestId('location-chip')).toHaveCount(3)
            await expect(switcher.locator('[aria-current="page"]')).toContainText('Asgard')
            await switcher.getByRole('link', { name: 'Jotunheim' }).click()
        }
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

        // The other locked place of Loki is numbered and linked by its alias too (the places sheet on the 3D screen).
        if (await hasWebgl(page)) await page.getByTestId('location-places-open').click()
        const switcher = page.getByTestId('location-switcher').filter({ visible: true })
        await expect(switcher.getByRole('link', { name: 'Verborgen plek 2' })).toHaveAttribute('href', `/location/${locationAlias('citadel-end-of-time')}?from=loki`)
        expect(await visibleMarkup(page)).not.toMatch(NAME_LEAK)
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

/**
 * Phase 5b: the chrome of the 3D timeline (variant A, Rwxnh / zUSUN / n6XCJ3)
 * on the location screens. Desktop: Back in the top-start toolbar, the
 * Locaties panel, Weergave and Focus top end, the camera rail bottom end and
 * the island with previous/next at the bottom centre. Phones: the island
 * above the place panel and the places as a sheet. Scene state comes from
 * data attributes (data-camera-zoom, data-spin, data-focus-mode).
 */
test.describe('location chrome (3D timeline variant A)', () => {
    const DESKTOP = { width: 1280, height: 900 }

    async function openScreen(page: Page, path: string, viewport = DESKTOP) {
        await page.setViewportSize(viewport)
        await seed(page)
        await page.goto(path)
        await expect(page.getByTestId('location-panel')).toBeVisible()
        test.skip(!(await hasWebgl(page)), 'no WebGL in this headless browser')
        await expect(page.locator('canvas')).toHaveCount(1, { timeout: 15_000 })
    }

    test('toolbar Back returns to the title', async ({ page }) => {
        await openScreen(page, '/location/asgard?from=thor')
        const toolbar = page.getByTestId('location-toolbar-start')
        await expect(toolbar).toBeVisible()
        const back = toolbar.getByTestId('location-back')
        await expect(back).toHaveText('Terug naar Thor')
        await back.click()
        await expect(page).toHaveURL(/\/title\/thor$/)
    })

    test('left panel lists the title\'s places and collapses', async ({ page }) => {
        await openScreen(page, '/location/asgard?from=thor')
        const aside = page.getByTestId('location-aside')
        await expect(aside.getByRole('heading', { level: 2, name: 'Locaties in Thor' })).toBeVisible()
        const rows = aside.getByTestId('location-switcher-item')
        await expect(rows).toHaveCount(3)
        await expect(rows.nth(1)).toContainText('Asgard')
        await expect(rows.nth(1)).toContainText('Rijk')
        await expect(aside.locator('[aria-current="page"]')).toContainText('Asgard')

        const toggle = page.getByTestId('location-places-toggle')
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        await expect(toggle).toHaveAccessibleName('Locaties verbergen')
        await toggle.click()
        await expect(aside).toHaveCount(0)
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        await expect(toggle).toHaveText('Locaties')
        // The free zone grows to the start edge.
        await expect.poll(async () => Number((await page.locator('[data-scene-insets]').getAttribute('data-scene-insets'))?.split(',')[3] ?? -1)).toBe(0)
        await toggle.click()
        await expect(page.getByTestId('location-aside')).toBeVisible()

        // A row switches place with a replace that keeps ?from=.
        await page.getByTestId('location-aside').getByRole('link', { name: /Jotunheim/ }).click()
        await expect(page).toHaveURL(/\/location\/jotunheim\?from=thor$/)

        // The place panel on the end side folds to its head and back.
        const fold = page.getByTestId('location-panel-toggle')
        await expect(fold).toHaveAccessibleName('Info verbergen')
        await fold.click()
        await expect(page.getByTestId('location-panel-body')).toBeHidden()
        await expect(page.getByRole('heading', { level: 1, name: 'Jotunheim' })).toBeVisible()
        await expect(fold).toHaveAttribute('aria-expanded', 'false')
        await fold.click()
        await expect(page.getByTestId('location-panel-body')).toBeVisible()
    })

    test('Focus mode hides panels and island (F key)', async ({ page }) => {
        await openScreen(page, '/location/asgard?from=thor')
        const screen = page.getByTestId('location-screen')
        await page.keyboard.press('f')
        await expect(screen).toHaveAttribute('data-focus-mode', 'on')
        await expect(page.getByTestId('focus-mode-exit')).toBeFocused()
        for (const id of ['location-aside', 'location-island', 'location-panel', 'location-toolbar-start', 'location-toolbar-end', 'location-camera']) {
            await expect(page.getByTestId(id).filter({ visible: true }), id).toHaveCount(0)
        }
        // Esc leaves focus mode first; it does not go back.
        await page.keyboard.press('Escape')
        await expect(screen).not.toHaveAttribute('data-focus-mode', 'on')
        await expect(page).toHaveURL(/\/location\/asgard\?from=thor$/)
        await expect(page.getByTestId('location-island').filter({ visible: true })).toHaveCount(1)
        // The toolbar button and the way out do the same.
        await page.getByTestId('focus-mode-desktop').click()
        await expect(screen).toHaveAttribute('data-focus-mode', 'on')
        await page.getByTestId('focus-mode-exit').click()
        await expect(screen).not.toHaveAttribute('data-focus-mode', 'on')
        await expect(page.getByTestId('location-panel')).toBeVisible()
    })

    test('camera rail zoom and reset work (reset on Earth = Whole Earth)', async ({ page }) => {
        await openScreen(page, '/location/asgard?from=thor')
        const screen = page.getByTestId('location-screen')
        await expect(screen).toHaveAttribute('data-scene-world', 'world', { timeout: 15_000 })
        const rail = page.getByTestId('location-camera')
        await rail.getByTestId('camera-zoom-in').click()
        await expect(screen).toHaveAttribute('data-camera-zoom', '0.80')
        await rail.getByTestId('camera-zoom-out').click()
        await rail.getByTestId('camera-zoom-out').click()
        await expect(screen).toHaveAttribute('data-camera-zoom', '1.25')
        await rail.getByRole('button', { name: 'Camera resetten' }).click()
        await expect(screen).toHaveAttribute('data-camera-zoom', '1.00')
        await rail.getByTestId('camera-recentre').click()
        await rail.getByTestId('location-spin').click()
        await expect(screen).toHaveAttribute('data-spin', 'on')
        await expect(rail.getByTestId('location-spin')).toHaveAttribute('aria-pressed', 'true')
        await expect(rail.getByTestId('location-spin')).toHaveAccessibleName('Stoppen met draaien')

        // Earth: the globe zooms; reset on a pin is "Hele aarde".
        await page.goto(NY)
        await expect(screen).toHaveAttribute('data-pin', 'selected')
        await expect(page.locator('canvas')).toHaveCount(1, { timeout: 15_000 })
        await rail.getByTestId('camera-zoom-in').click()
        await expect(screen).toHaveAttribute('data-camera-zoom', '9.60')
        const reset = rail.getByTestId('camera-reset')
        await expect(reset).toHaveAccessibleName('Hele aarde')
        await reset.click()
        await expect(page).toHaveURL(/\/location\/earth\?from=the-avengers$/)
        await expect(screen).toHaveAttribute('data-pin', 'none')
        await expect(screen).toHaveAttribute('data-camera-zoom', '14.00')
        await expect(rail.getByTestId('camera-reset')).toHaveAccessibleName('Camera resetten')
    })

    test('island Prev/Next walks the title\'s places', async ({ page }) => {
        await openScreen(page, '/location/asgard?from=thor')
        const island = page.getByTestId('location-island').filter({ visible: true })
        await expect(island).toHaveAttribute('data-variant', 'dock')
        await expect(island.getByTestId('location-island-position')).toHaveText('Thor, plek 2 van 3')
        await expect(island.getByTestId('location-island-name')).toHaveText('Asgard')
        await expect(island.getByTestId('location-island-meta')).toContainText('Rijk')
        await expect(island.getByTestId('location-island-meta')).toContainText('gezien')
        await expect(island.getByTestId('location-prev')).toHaveAccessibleName('Vorige Aarde')
        const entries = await page.evaluate(() => window.history.length)

        await island.getByTestId('location-next').click()
        await expect(page).toHaveURL(/\/location\/jotunheim\?from=thor$/)
        await expect(island.getByTestId('location-island-name')).toHaveText('Jotunheim')
        await expect(island.getByTestId('location-island-position')).toHaveText('Thor, plek 3 van 3')
        await expect(island.getByTestId('location-next')).toBeDisabled()
        // The arrow keys step too, as on the 3D timeline.
        await page.keyboard.press('ArrowLeft')
        await expect(page).toHaveURL(/\/location\/asgard\?from=thor$/)
        expect(await page.evaluate(() => window.history.length)).toBe(entries)

        // Without an origin title there is nothing to walk.
        await page.goto('/location/asgard')
        await expect(island.getByTestId('location-island-name')).toHaveText('Asgard')
        await expect(island.getByTestId('location-prev')).toHaveCount(0)
        await expect(island.getByTestId('location-next')).toHaveCount(0)
    })

    test('settings show only location-relevant options', async ({ page }) => {
        const popover = page.getByTestId('view3d-popover')
        const KEPT = { display: ['view3d-theme', 'view3d-graphics', 'view3d-easter-eggs'], motion: ['view3d-transition', 'view3d-reduced-motion'] }
        const expectTabs = async (options: Record<string, string[]>) => {
            await expect(popover.getByRole('tab')).toHaveCount(Object.keys(options).length)
            for (const [tab, ids] of Object.entries(options)) {
                await popover.getByTestId(`view3d-tab-${tab}`).click()
                for (const id of ids) await expect(popover.getByTestId(id), id).toBeVisible()
            }
        }
        const TIMELINE_ONLY = ['view3d-shape', 'view3d-phase-labels', 'view3d-worlds-layout', 'view3d-dock', 'view3d-movement', 'view3d-scroll-forward', 'view3d-swipe-forward', 'view3d-poster-click', 'view3d-start-at', 'view3d-favorite-hero']
        await openScreen(page, '/location/asgard?from=thor')
        await page.getByTestId('view3d-settings-open-desktop').click()
        await expect(popover).toBeVisible()
        await expect(popover.getByTestId('view3d-settings')).toHaveAttribute('data-scene', 'location')
        await expectTabs(KEPT)
        for (const id of [...TIMELINE_ONLY, 'view3d-scroll-speed', 'view3d-invertGlobeDrag', 'view3d-group-controls']) await expect(popover.getByTestId(id), id).toHaveCount(0)
        await page.keyboard.press('Escape')
        await expect(popover).toHaveCount(0)
        await expect(page.getByTestId('view3d-settings-open-desktop')).toBeFocused()
        await expect(page).toHaveURL(/\/location\/asgard\?from=thor$/)

        // The globe adds its zoom speed and drag direction.
        await page.goto(NY)
        await page.getByTestId('view3d-settings-open-desktop').click()
        await expect(popover.getByTestId('view3d-settings')).toHaveAttribute('data-scene', 'earth')
        await expectTabs({ ...KEPT, controls: ['view3d-scroll-speed', 'view3d-invertGlobeDrag'] })
        for (const id of TIMELINE_ONLY) await expect(popover.getByTestId(id), id).toHaveCount(0)

        // Phones: the same options in the sheet.
        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto('/location/asgard?from=thor')
        await page.getByTestId('view3d-settings-open').click()
        const sheet = page.getByTestId('view3d-settings-sheet').filter({ visible: true }).first()
        await expect(sheet.getByTestId('view3d-settings')).toHaveAttribute('data-scene', 'location')
        for (const id of TIMELINE_ONLY) await expect(sheet.getByTestId(id), id).toHaveCount(0)
    })

    test('name lock: no locked name anywhere in the new chrome', async ({ page }) => {
        await openScreen(page, `/location/${VOID_ALIAS}?from=loki`)
        const island = page.getByTestId('location-island').filter({ visible: true })
        await expect(island.getByTestId('location-island-name')).toHaveText('Verborgen plek 1')
        await expect(island.getByTestId('location-island-name')).toHaveAttribute('title', 'Verborgen plek 1')
        await expect(island).toHaveAccessibleName('Verborgen plek 1')
        await expect(page.getByTestId('location-aside').getByRole('link', { name: 'Verborgen plek 2' })).toBeVisible()
        const check = async () => {
            expect(new URL(page.url()).pathname).not.toMatch(NAME_LEAK)
            expect(await page.title()).not.toMatch(NAME_LEAK)
            expect(await fullMarkup(page)).not.toMatch(LOCKED_NAMES)
        }
        await check()
        // Open settings (its "Void" theme is allowed), step through the places: still no locked name.
        await page.getByTestId('view3d-settings-open-desktop').click()
        await expect(page.getByTestId('view3d-popover')).toBeVisible()
        await check()
        await page.keyboard.press('Escape')
        for (const step of ['location-next', 'location-prev'] as const) {
            const button = island.getByTestId(step)
            if (await button.isEnabled()) {
                await button.click()
                await check()
            }
        }
        // "Toch tonen" is for the panel only: the island and the tab title stay neutral.
        await page.goto(`/location/${VOID_ALIAS}?from=loki`)
        await page.getByTestId('location-panel').getByTestId('location-reveal').click()
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Void')
        await expect(island.getByTestId('location-island-name')).toHaveText('Verborgen plek 1')
        expect(await page.title()).not.toMatch(NAME_LEAK)
        // Only the panel shows the name now; the rest of the chrome (with its aria labels and tooltips) does not.
        for (const id of ['location-island', 'location-aside', 'location-toolbar-start', 'location-camera']) {
            expect(await page.getByTestId(id).filter({ visible: true }).evaluate(node => node.outerHTML), id).not.toMatch(LOCKED_NAMES)
        }

        // Phones: the island, the camera row and the places sheet.
        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto(`/location/${VOID_ALIAS}?from=loki`)
        await expect(page.getByTestId('location-island').filter({ visible: true })).toBeVisible()
        await check()
        await page.getByTestId('location-places-open').click()
        await expect(page.getByTestId('location-places-sheet').filter({ visible: true }).first()).toBeVisible()
        await check()
    })

    test('mobile: the island does not cover the panel', async ({ page }) => {
        for (const path of ['/location/asgard?from=thor', NY, `/location/${VOID_ALIAS}?from=loki`]) {
            await openScreen(page, path, { width: 390, height: 844 })
            const island = page.getByTestId('location-island').filter({ visible: true })
            const panel = page.getByTestId('location-panel').filter({ visible: true })
            await expect(island).toHaveAttribute('data-variant', 'sheet')
            await expect(island.getByTestId('location-next').or(island.getByTestId('camera-recentre')).first()).toBeVisible()
            const a = (await island.boundingBox())!
            const b = (await panel.boundingBox())!
            expect(a.y + a.height, `${path}: island above the panel`).toBeLessThanOrEqual(b.y)
            expect(a.y, `${path}: island on screen`).toBeGreaterThan(0)
            expect(b.y + b.height, `${path}: panel on screen`).toBeLessThanOrEqual(844)
            // The desktop chrome stays out of the way.
            await expect(page.getByTestId('location-camera')).toBeHidden()
            await expect(page.getByTestId('location-aside')).toBeHidden()
        }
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
        // "Hele aarde" is the reset of the camera row (phase 5b), or in the panel head without WebGL.
        await expect(page.getByRole('button', { name: 'Hele aarde' }).filter({ visible: true })).toHaveCount(1)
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
        await page.getByRole('button', { name: 'Hele aarde' }).filter({ visible: true }).click()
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
        if (await hasWebgl(page)) await page.getByTestId('location-places-open').click()
        const switcher = page.getByTestId('location-switcher').filter({ visible: true })
        await expect(switcher.locator('[aria-current="page"]')).toContainText('Aarde')
        if (await hasWebgl(page)) await page.keyboard.press('Escape')
        expect(await page.getByTestId('location-panel').filter({ visible: true }).innerText()).not.toMatch(/\bEarth\b/)
    })

    test('Earth label follows the language (en: Earth)', async ({ page }) => {
        await seed(page, ['iron-man'], { 'loregeek:locale': '"en"' })
        await page.goto('/location/asgard?from=thor')
        await expect(page.getByTestId('location-panel')).toBeVisible()
        if (await hasWebgl(page)) {
            const previous = page.getByTestId('location-island').filter({ visible: true }).getByTestId('location-prev')
            await expect(previous).toHaveText('Earth')
            await previous.click()
        }
        else {
            const switcher = page.getByTestId('location-switcher').filter({ visible: true })
            await expect(switcher.getByRole('link', { name: 'Earth' })).toBeVisible()
            await switcher.getByRole('link', { name: 'Earth' }).click()
        }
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

/**
 * Phase 5, travel (design tuvfg / F9pCA / v7xzfp): title -> location plays
 * the departure as a View Transition and the flight, signature, arrival and
 * panel in the live page. Headless runs cannot judge pixels, so the state is
 * read from <html data-vt / data-travel-*> and the screen's
 * data-travel-phase / -mode / -preset / -duration, sampled every frame.
 */
interface TravelSample {
    t: number
    vt: string | null
    phase: string | null
    mode: string | null
    preset: string | null
    duration: string | null
    signature: boolean
    scene: string | null
    opacity: string | null
    /** The live fade variable (reduced motion), '' when not set. */
    fade: string
    anims: string[]
}

const SHOT_DIR = process.env.E2E_TRAVEL_SHOTS

/** Samples the travel state on every animation frame until `stop()`. */
async function recordTravel(page: Page): Promise<() => Promise<TravelSample[]>> {
    await page.evaluate(() => {
        const w = window as unknown as { __travel: unknown[], __travelStop: boolean }
        w.__travel = []
        w.__travelStop = false
        const tick = () => {
            const screen = document.querySelector<HTMLElement>('[data-testid="location-screen"]')
            const scene = screen?.querySelector<HTMLElement>('[data-testid="travel-scene"]')
            const anims = document.getAnimations().flatMap((animation) => {
                const effect = animation.effect as KeyframeEffect | null
                if (!effect?.pseudoElement?.startsWith('::view-transition-')) return []
                const name = (animation as CSSAnimation).animationName ?? ''
                return [`${effect.pseudoElement}|${Math.round(Number(effect.getComputedTiming().duration))}|${name}`]
            })
            w.__travel.push({
                t: performance.now(),
                vt: document.documentElement.dataset.vt ?? null,
                phase: screen?.dataset.travelPhase ?? null,
                mode: screen?.dataset.travelMode ?? null,
                preset: screen?.dataset.travelPreset ?? null,
                duration: screen?.dataset.travelDuration ?? null,
                signature: document.querySelector('[data-testid="travel-signature"]') !== null,
                scene: scene ? getComputedStyle(scene).scale : null,
                opacity: screen ? getComputedStyle(screen).opacity : null,
                fade: screen?.style.getPropertyValue('--lg-travel-fade') ?? '',
                anims,
            })
            if (!w.__travelStop && w.__travel.length < 900) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
    })
    return () => page.evaluate(() => {
        const w = window as unknown as { __travel: TravelSample[], __travelStop: boolean }
        w.__travelStop = true
        return w.__travel
    })
}

/** Opens a title page and lets the chip preload the location screen (hover). */
async function readyChip(page: Page, slug: string, chipId: string) {
    await page.goto(`/title/${slug}`)
    const chip = page.locator(`#location-chip-${chipId}`)
    await expect(page.getByTestId('title-locations')).toBeVisible()
    // A chip behind "+N more" (a narrow side column): expand first.
    if (await chip.count() === 0) await page.getByTestId('title-locations-toggle').click()
    await expect(chip).toBeVisible()
    test.skip(!(await hasWebgl(page)), 'no WebGL in this browser')
    test.skip(!(await page.evaluate(() => typeof document.startViewTransition === 'function')), 'View Transitions API not available')
    await chip.scrollIntoViewIfNeeded()
    await chip.hover()
    await page.waitForLoadState('networkidle')
    return chip
}

const screenOf = (page: Page) => page.getByTestId('location-screen')

test.describe('travel to a location', () => {
    for (const width of [390, 1280]) {
        test(`travel sets data-vt at ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: 860 })
            await seed(page)
            const chip = await readyChip(page, 'thor', 'asgard')
            const stop = await recordTravel(page)
            await chip.click()
            await expect(page).toHaveURL(/\/location\/asgard\?from=thor$/)
            await expect(screenOf(page)).toHaveAttribute('data-travel-phase', 'done', { timeout: 4000 })
            const samples = await stop()
            expect(await page.evaluate(() => document.documentElement.dataset.vt)).toBe('travel')
            expect(await page.evaluate(() => document.documentElement.dataset.travelPreset)).toBe('asgard')
            await expect(screenOf(page)).toHaveAttribute('data-travel-mode', 'full')
            await expect(screenOf(page)).toHaveAttribute('data-travel-duration', '1300')
            const phases = new Set(samples.map(s => s.phase))
            expect([...phases]).toEqual(expect.arrayContaining(['flight', 'arrival', 'panel', 'done']))
            expect(samples.some(s => s.signature && s.preset === 'asgard'), 'signature layer on screen').toBe(true)
            expect(samples.some(s => s.scene !== null && s.scene !== 'none' && Number(s.scene) < 0.5), 'world starts small').toBe(true)
            expect(samples.some(s => s.anims.some(a => a.startsWith('::view-transition-old(root)|250|lg-travel-depart'))), 'departure in the View Transition').toBe(true)
            // At rest: no variables left, the panel in place, no skip layer.
            await expect(page.getByTestId('travel-skip')).toHaveCount(0)
            await expect(page.getByTestId('travel-signature')).toHaveCount(0)
            expect(await screenOf(page).evaluate(el => el.style.getPropertyValue('--lg-travel-ui'))).toBe('')
        })
    }

    test('a repeat visit is short and has no signature', async ({ page }) => {
        await seed(page)
        const chip = await readyChip(page, 'thor', 'asgard')
        await chip.click()
        await expect(screenOf(page)).toHaveAttribute('data-travel-phase', 'done', { timeout: 4000 })
        await page.getByTestId('location-back').filter({ visible: true }).click()
        await expect(page).toHaveURL(/\/title\/thor$/)
        const stop = await recordTravel(page)
        await page.locator('#location-chip-asgard').click()
        await expect(screenOf(page)).toHaveAttribute('data-travel-mode', 'short')
        await expect(screenOf(page)).toHaveAttribute('data-travel-duration', '600')
        await expect(screenOf(page)).toHaveAttribute('data-travel-phase', 'done', { timeout: 4000 })
        expect((await stop()).some(s => s.signature)).toBe(false)
    })

    test('tap skips to the end state', async ({ page }) => {
        await seed(page)
        const chip = await readyChip(page, 'thor', 'asgard')
        // Click the skip layer on the very first frame it exists.
        const firstFrame = page.evaluate(() => new Promise<{ before: string, after: string }>((resolve) => {
            const check = () => {
                const skip = document.querySelector<HTMLButtonElement>('[data-testid="travel-skip"]')
                const screen = document.querySelector<HTMLElement>('[data-testid="location-screen"]')
                if (!skip || !screen) {
                    requestAnimationFrame(check)
                    return
                }
                const before = screen.dataset.travelPhase ?? ''
                skip.click()
                requestAnimationFrame(() => resolve({ before, after: screen.dataset.travelPhase ?? '' }))
            }
            requestAnimationFrame(check)
        }))
        await chip.click()
        const result = await firstFrame
        expect(result.before).toBe('departure')
        expect(result.after).toBe('done')
        await expect(page.getByTestId('travel-skip')).toHaveCount(0)
        await expect(page.getByTestId('travel-signature')).toHaveCount(0)
        expect(await page.getByTestId('travel-scene').evaluate(el => getComputedStyle(el).scale)).toMatch(/^(none|1)$/)
        // The panel is in place and usable at once.
        await expect(page.getByRole('heading', { level: 1, name: 'Asgard' })).toBeVisible()
        await page.getByTestId('location-back').filter({ visible: true }).click({ timeout: 1000 })
        await expect(page).toHaveURL(/\/title\/thor$/)
    })

    test('Esc mid-flight skips, Esc at rest goes back', async ({ page }) => {
        await seed(page)
        const chip = await readyChip(page, 'thor', 'asgard')
        await chip.click()
        await expect(screenOf(page)).toHaveAttribute('data-travel-phase', /departure|flight/)
        await page.keyboard.press('Escape')
        await expect(screenOf(page)).toHaveAttribute('data-travel-phase', 'done', { timeout: 300 })
        await expect(page).toHaveURL(/\/location\/asgard\?from=thor$/)
        await page.keyboard.press('Escape')
        await expect(page).toHaveURL(/\/title\/thor$/)
    })

    test('back is short and reversed', async ({ page }) => {
        await seed(page)
        const chip = await readyChip(page, 'thor', 'asgard')
        await chip.click()
        await expect(screenOf(page)).toHaveAttribute('data-travel-phase', 'done', { timeout: 4000 })
        const stop = await recordTravel(page)
        await page.getByTestId('location-back').filter({ visible: true }).click()
        // Wait on state, never on a moment: the kind is set, the title's return has started, then all motion has ended.
        await expect(page.locator('html')).toHaveAttribute('data-vt', 'travel-back')
        await expect(page).toHaveURL(/\/title\/thor$/)
        await expect.poll(() => page.evaluate(() => (window as unknown as { __travel: TravelSample[] }).__travel
            .some(s => s.anims.some(a => a.includes('lg-travel-return'))))).toBe(true)
        await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0)
        const samples = await stop()
        const back = samples.filter(s => s.phase === 'back')
        expect(back.length, 'reverse frames in the live page').toBeGreaterThan(0)
        expect(Number(back[0]!.duration)).toBeLessThanOrEqual(400)
        expect(back.every(s => !s.signature), 'no signature on the way back').toBe(true)
        // Reversed: the world shrinks away.
        const scales = back.map(s => Number(s.scene === 'none' ? 1 : s.scene))
        expect(scales.at(-1)!).toBeLessThan(scales[0]!)
        await expect(page.locator('html')).toHaveAttribute('data-vt', 'travel-back')
        expect(samples.some(s => s.anims.some(a => a.startsWith('::view-transition-new(root)|200|lg-travel-return'))), 'title returns in the View Transition').toBe(true)
        // At most 400 ms of motion: the live reverse (200 ms) plus the title's return (200 ms, checked
        // above). Rendering the title page in between is paused time, not part of the animation.
        expect(back.at(-1)!.t - back[0]!.t).toBeLessThanOrEqual(200 + 40)
        const vtFrames = samples.filter(s => s.anims.some(a => a.includes('lg-travel-return')))
        expect(vtFrames.at(-1)!.t - vtFrames[0]!.t).toBeLessThanOrEqual(200 + 40)
        if (process.env.E2E_DEBUG) console.log(`back: live ${Math.round(back.at(-1)!.t - back[0]!.t)} ms, paused ${Math.round(vtFrames[0]!.t - back.at(-1)!.t)} ms, title ${Math.round(vtFrames.at(-1)!.t - vtFrames[0]!.t)} ms`)
        await expect(page.locator('#location-chip-asgard')).toBeFocused()
    })

    test('locked place has no signature layer', async ({ page }) => {
        await seed(page)
        const chip = await readyChip(page, 'loki', VOID_ALIAS)
        const stop = await recordTravel(page)
        await chip.click()
        await expect(page).toHaveURL(new RegExp(`/location/${VOID_ALIAS}\\?from=loki$`))
        await expect(screenOf(page)).toHaveAttribute('data-travel-mode', 'full')
        await expect(screenOf(page)).toHaveAttribute('data-travel-preset', 'none')
        await expect(screenOf(page)).toHaveAttribute('data-travel-phase', 'done', { timeout: 4000 })
        const samples = await stop()
        expect(samples.some(s => s.phase === 'flight'), 'it still travels').toBe(true)
        expect(samples.some(s => s.signature), 'no signature layer').toBe(false)
        expect(await page.evaluate(() => document.documentElement.dataset.travelPreset)).toBe('none')
        await expect(screenOf(page)).toHaveAttribute('data-scene-world', 'mist')
    })
})

test.describe('travel with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('reduced motion is an opacity crossfade', async ({ page }) => {
        await seed(page)
        const chip = await readyChip(page, 'thor', 'asgard')
        const stop = await recordTravel(page)
        await chip.click()
        await expect(page).toHaveURL(/\/location\/asgard\?from=thor$/)
        await expect(screenOf(page)).toHaveAttribute('data-travel-mode', 'reduced')
        await expect(screenOf(page)).toHaveAttribute('data-travel-duration', '150')
        await expect(screenOf(page)).toHaveAttribute('data-travel-phase', 'done', { timeout: 2000 })
        const samples = await stop()
        expect(samples.some(s => s.anims.some(a => a.startsWith('::view-transition-old(root)|150|lg-fade-out'))), '150 ms fade of the title page').toBe(true)
        expect(samples.every(s => !s.signature), 'no signature').toBe(true)
        expect(samples.every(s => s.scene === null || s.scene === 'none' || s.scene === '1'), 'no scale').toBe(true)
        // The screen itself fades in from 0 (the live part of the crossfade).
        expect(samples.some(s => s.fade !== '' && Number(s.fade) < 1), 'the screen fades in').toBe(true)
        expect(samples.every(s => s.phase === null || s.phase === 'fade' || s.phase === 'done')).toBe(true)
    })
})

/** Screenshots mid-flight (E2E_TRAVEL_SHOTS=<dir>): Vormir, Asgard, Quantum and Earth at 390 and 1280. */
test.describe('travel screenshots', () => {
    const SHOTS: { slug: string, chip: string, preset: string, at: number }[] = [
        { slug: 'avengers-infinity-war', chip: 'vormir', preset: 'vormir', at: 520 },
        { slug: 'thor', chip: 'asgard', preset: 'asgard', at: 560 },
        { slug: 'ant-man', chip: 'quantum-realm', preset: 'quantum', at: 560 },
        { slug: 'the-avengers', chip: 'new-york-sanctum', preset: 'earth', at: 640 },
    ]
    for (const width of [390, 1280]) {
        for (const shot of SHOTS) {
            test(`${shot.preset} mid-flight at ${width}`, async ({ page }) => {
                test.skip(!SHOT_DIR, 'set E2E_TRAVEL_SHOTS to take screenshots')
                await page.setViewportSize({ width, height: width === 390 ? 844 : 860 })
                await seed(page)
                const chip = await readyChip(page, shot.slug, shot.chip)
                await chip.click()
                await expect(screenOf(page)).toHaveAttribute('data-travel-preset', shot.preset)
                await page.waitForTimeout(shot.at - 250)
                await page.screenshot({ path: join(SHOT_DIR!, `travel-${shot.preset}-${width}.png`) })
            })
        }
    }
})
