import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { E2E_OUTPUT_DIR } from '../../playwright.config'
import { expect, test } from './fixtures'

/**
 * Phase 10: Ontdek hub, Werelden / Aarde, the List | 3D toggle on /timeline,
 * the "3D werkt hier niet" fallback and the lazy three.js bundle. None of
 * these checks depend on rendered pixels: headless WebGL may be missing, so
 * the fallback is forced by stubbing getContext, and the scene tests only
 * run (and only look at HTML) when the browser really has WebGL.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const ROOT = resolve(import.meta.dirname, '../..')
const PUBLIC_DIR = join(ROOT, E2E_OUTPUT_DIR, 'public')

async function seed(page: Page, extra: Record<string, string> = {}) {
    await page.addInitScript((extra) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const at = '2026-11-26T00:00:00.000Z'
        const entries = { 'iron-man': { status: 'watched', at }, 'the-incredible-hulk': { status: 'watched', at } }
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries, ticks: 0 }))
        localStorage.setItem('loregeek:locale', '"nl"')
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value)
    }, extra)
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

const settle = (page: Page) => page.waitForTimeout(300)

test.describe('Ontdek hub', () => {
    test('renders the cards with their links', async ({ page }) => {
        await seed(page)
        await page.goto('/explore')
        await expect(page.getByTestId('explore-hub')).toBeVisible()
        await expect(page.getByRole('heading', { level: 1, name: 'Ontdek' })).toBeVisible()
        await expect(page.getByTestId('hub-worlds')).toContainText('49 plekken')
        await expect(page.getByTestId('hub-worlds-link')).toHaveAttribute('href', '/explore/worlds')
        await expect(page.getByTestId('hub-quiz')).toHaveAttribute('href', '/quiz')
        await expect(page.getByTestId('hub-multiverse')).toHaveAttribute('href', '/explore/multiverse')
        await expect(page.getByTestId('hub-multiverse')).toContainText('5 universums')
        await expect(page.getByTestId('hub-extras')).toHaveAttribute('href', '/explore/extras')
        await expect(page.getByTestId('hub-extras')).toContainText('van 6')

        // The Multiverse page leads back to the hub.
        await page.getByTestId('hub-multiverse').click()
        await expect(page.getByTestId('multiverse-page')).toBeVisible()
        await page.getByTestId('multiverse-breadcrumb').click()
        await expect(page).toHaveURL(/\/explore$/)
    })

    test('one primary action on desktop and 44px targets', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 })
        await seed(page)
        await page.goto('/explore')
        await expect(page.getByTestId('hub-worlds-button')).toBeVisible()
        await expect(page.getByTestId('hub-worlds-link')).toBeHidden()
        for (const id of ['hub-worlds-button', 'hub-quiz', 'hub-multiverse', 'hub-extras']) {
            const box = await page.getByTestId(id).boundingBox()
            expect(box!.height).toBeGreaterThanOrEqual(44)
        }
    })

    test('/planet redirects to Werelden', async ({ page }) => {
        await seed(page)
        await disableWebgl(page)
        await page.goto('/planet')
        await expect(page).toHaveURL(/\/explore\/worlds$/)
        await expect(page.getByTestId('explore-worlds-unavailable')).toBeVisible()
    })
})

test.describe('without WebGL', () => {
    test('Werelden and Aarde show the fallback (zEyZR)', async ({ page }) => {
        const errors: string[] = []
        page.on('pageerror', err => errors.push(err.message))
        await seed(page)
        await disableWebgl(page)
        await page.goto('/explore/worlds')
        const fallback = page.getByTestId('explore-worlds-unavailable')
        await expect(fallback).toBeVisible()
        await expect(fallback.getByRole('heading', { name: '3D werkt hier niet' })).toBeVisible()
        await expect(page.locator('canvas')).toHaveCount(0)
        await page.goto('/explore/earth')
        const earthFallback = page.getByTestId('explore-earth-unavailable')
        await expect(earthFallback).toBeVisible()
        await earthFallback.getByRole('link', { name: 'Terug naar Ontdek' }).last().click()
        await expect(page).toHaveURL(/\/explore$/)
        expect(errors).toEqual([])
    })

    test('timeline 3D shows the fallback, and "Naar de lijst" goes back to the list', async ({ page }) => {
        await seed(page, { 'loregeek:timeline-view': '"3d"' })
        await disableWebgl(page)
        await page.goto('/timeline')
        const fallback = page.getByTestId('timeline-3d-unavailable')
        await expect(fallback).toBeVisible()
        await expect(fallback.getByText('3D werkt hier niet')).toBeVisible()
        // No request for the three.js chunk happens on this device.
        await expect(page.locator('canvas')).toHaveCount(0)
        await fallback.getByRole('button', { name: 'Naar de lijst' }).click()
        await expect(page.getByTestId('timeline-list')).toBeVisible()
        expect(await page.evaluate(() => localStorage.getItem('loregeek:timeline-view'))).toBe('"list"')
    })
})

test.describe('List | 3D toggle', () => {
    test('switches and persists per device', async ({ page }) => {
        await seed(page)
        await disableWebgl(page)
        await page.goto('/timeline')
        await expect(page.getByTestId('timeline-list')).toBeVisible()
        const toggle = page.getByTestId('view-toggle').filter({ visible: true }).first()
        await expect(toggle.getByRole('radio', { name: 'Lijst' })).toHaveAttribute('aria-checked', 'true')
        await toggle.getByRole('radio', { name: '3D' }).click()
        await expect(page.getByTestId('timeline-3d-unavailable')).toBeVisible()
        // Focus followed to the toggle of the new view.
        await expect(page.locator(':focus')).toHaveAttribute('data-view', '3d')

        await page.reload()
        await expect(page.getByTestId('timeline-3d-unavailable')).toBeVisible()
        const again = page.getByTestId('view-toggle').filter({ visible: true }).first()
        await expect(again.getByRole('radio', { name: '3D' })).toHaveAttribute('aria-checked', 'true')

        // Keyboard: arrow keys move the choice back to the list.
        await again.getByRole('radio', { name: '3D' }).focus()
        await page.keyboard.press('ArrowLeft')
        await expect(page.getByTestId('timeline-list')).toBeVisible()
        expect(await page.evaluate(() => localStorage.getItem('loregeek:timeline-view'))).toBe('"list"')
    })
})

test.describe('with WebGL (only when the headless browser has it)', () => {
    test('timeline 3D: selected title, phase chips, prev/next and settings', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await seed(page, { 'loregeek:timeline-view': '"3d"' })
        await page.goto('/explore')
        test.skip(!(await hasWebgl(page)), 'no WebGL in this headless browser')
        const errors: string[] = []
        page.on('pageerror', err => errors.push(err.message))
        await page.goto('/timeline')
        await expect(page.getByTestId('timeline-3d')).toBeVisible()
        const card = page.getByTestId('selected-title')
        await expect(card).toContainText('Hier ben je')
        await expect(page.getByTestId('selected-title-name')).toHaveText('Iron Man 2')
        await page.getByTestId('focus-next').click()
        await expect(page.getByTestId('selected-title-name')).not.toHaveText('Iron Man 2')
        await page.keyboard.press('ArrowLeft')
        await expect(page.getByTestId('selected-title-name')).toHaveText('Iron Man 2')

        await page.getByTestId('view3d-settings-open').click()
        const sheet = page.getByTestId('view3d-settings-sheet')
        await expect(sheet).toBeVisible()
        await sheet.getByRole('radio', { name: 'Helix' }).click()
        // Quality is part of the graphics preset since 3D settings v3.
        await sheet.getByTestId('view3d-graphics').getByRole('radio', { name: 'Licht' }).click()
        const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:3d-settings') ?? '{}'))
        expect(stored).toMatchObject({ shape: 'helix', graphics: 'fast' })
        await page.keyboard.press('Escape')
        await expect(page.locator('canvas')).toHaveCount(1)
        expect(errors).toEqual([])
    })

    test('location panel shows the safe text and hides the extended text for a guest', async ({ page }) => {
        await seed(page)
        await page.goto('/explore')
        test.skip(!(await hasWebgl(page)), 'no WebGL in this headless browser')
        await page.goto('/explore/worlds')
        await expect(page.getByTestId('explore-worlds')).toBeVisible()
        // Keyboard list of worlds (the canvas itself is pointer-only).
        await page.getByRole('navigation', { name: 'Werelden' }).getByRole('button', { name: 'Asgard', exact: true }).focus()
        await page.keyboard.press('Enter')
        const panel = page.getByTestId('location-panel')
        await expect(panel).toBeVisible()
        await expect(panel.getByRole('heading', { name: 'Asgard' })).toBeFocused()
        await expect(panel.getByTestId('location-safe')).not.toBeEmpty()
        await expect(panel.getByTestId('location-extended')).toHaveCount(0)
        await expect(panel.getByTestId('location-hidden')).toContainText('Meer info komt vrij na een titel in Fase 3')
        await panel.getByTestId('location-reveal').click()
        await expect(panel.getByTestId('location-extended')).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(panel).toHaveCount(0)
    })
})

test.describe('bundle', () => {
    /** Static import graph of the entry chunk (dynamic import() edges are lazy and excluded). */
    function staticChunks(entry: string): string[] {
        const seen = new Set<string>()
        const queue = [entry]
        while (queue.length > 0) {
            const file = queue.shift()!
            if (seen.has(file) || !existsSync(file)) continue
            seen.add(file)
            const code = readFileSync(file, 'utf8')
            // `import{a}from"./x.js"` and `import"./x.js"`, never `import("./x.js")`.
            for (const match of code.matchAll(/(?:\bfrom|\bimport)\s*["']\.\/([^"']+\.js)["']/g)) {
                queue.push(join(file, '..', match[1]!))
            }
        }
        return [...seen]
    }

    test('three.js is not in the entry chunk (lazy 3D chunks only)', () => {
        const html = readFileSync(join(PUBLIC_DIR, '200.html'), 'utf8')
        const entrySrc = html.match(/<script[^>]+type="module"[^>]+src="\/([^"]+\.js)"/)?.[1]
            ?? html.match(/<script[^>]+src="\/([^"]+\.js)"[^>]+type="module"/)?.[1]
        expect(entrySrc, 'entry script in 200.html').toBeTruthy()
        const chunks = staticChunks(join(PUBLIC_DIR, entrySrc!))
        const isThree = (file: string) => {
            const code = readFileSync(file, 'utf8')
            return code.includes('__THREE__') || code.includes('THREE.WebGLRenderer')
        }
        const offenders = chunks.filter(isThree)
        const allChunks = readdirSync(join(PUBLIC_DIR, '_nuxt')).filter(f => f.endsWith('.js')).map(f => join(PUBLIC_DIR, '_nuxt', f))
        const threeChunks = allChunks.filter(isThree)
        console.log(`bundle check: entry ${entrySrc} + ${chunks.length - 1} static chunks; three.js in ${offenders.length} of them; three.js lives in ${threeChunks.length} lazy chunk(s)`)
        expect(threeChunks.length, 'three.js should still be built (as a lazy chunk)').toBeGreaterThan(0)
        expect(offenders).toEqual([])
    })
})

test.describe('screenshots', () => {
    test.skip(!SCRATCHPAD, 'set E2E_SCREENSHOT_DIR to write the comparison screenshots')

    for (const width of [390, 1280]) {
        test(`hub and fallback at ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            await seed(page)
            await page.goto('/explore')
            await expect(page.getByTestId('explore-hub')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase10-explore-${width}.png`, fullPage: true })

            await page.evaluate(() => localStorage.setItem('loregeek:timeline-view', '"3d"'))
            await disableWebgl(page)
            await page.goto('/timeline')
            await expect(page.getByTestId('timeline-3d-unavailable')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase10-fallback-${width}.png` })
        })

        test(`3D views at ${width} (WebGL only)`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            await seed(page, { 'loregeek:timeline-view': '"3d"' })
            await page.goto('/explore')
            test.skip(!(await hasWebgl(page)), 'no WebGL in this headless browser')
            await page.goto('/timeline')
            await expect(page.getByTestId('timeline-3d')).toBeVisible()
            await page.waitForTimeout(2500)
            await page.screenshot({ path: `${SCRATCHPAD}/phase10-galaxy-${width}.png` })
            if (width === 390) {
                await page.getByTestId('view3d-settings-open').click()
            }
            else {
                await page.getByTestId('view3d-settings-open-desktop').click()
            }
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase10-settings-${width}.png` })

            await page.goto('/explore/worlds')
            await expect(page.getByTestId('explore-worlds')).toBeVisible()
            await page.getByRole('navigation', { name: 'Werelden' }).getByRole('button', { name: 'Asgard', exact: true }).focus()
        await page.keyboard.press('Enter')
            await page.waitForTimeout(2500)
            await page.screenshot({ path: `${SCRATCHPAD}/phase10-worlds-${width}.png` })

            await page.goto('/explore/earth')
            await expect(page.getByTestId('explore-earth')).toBeVisible()
            await page.getByRole('navigation', { name: 'Aarde' }).getByRole('button', { name: 'New York City', exact: true }).focus()
            await page.keyboard.press('Enter')
            await page.waitForTimeout(2500)
            await page.screenshot({ path: `${SCRATCHPAD}/phase10-earth-${width}.png` })
        })
    }
})
