import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * 3D settings v3 (docs/plan-3d-settings-v3.md), the behaviour behind the
 * Besturing and Beweging groups: wheel direction, poster click, "Starten
 * bij: Verder waar je was" across a reload, the slow-graphics hint
 * (`?fpsHint=1`), "Standaard herstellen" with undo, and the auto-tour.
 * Needs WebGL; skips when the headless browser has none. Iron Man and The
 * Incredible Hulk are watched, so "Hier ben je" is Iron Man 2.
 */

async function seed(page: Page, settings: Record<string, unknown> = {}) {
    await page.addInitScript((settings) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const at = '2026-11-26T00:00:00.000Z'
        const entries = { 'iron-man': { status: 'watched', at }, 'the-incredible-hulk': { status: 'watched', at } }
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries, ticks: 0 }))
        localStorage.setItem('loregeek:locale', '"nl"')
        localStorage.setItem('loregeek:timeline-view', '"3d"')
        localStorage.setItem('loregeek:3d-settings', JSON.stringify({ v: 3, ...settings }))
    }, settings)
}

async function skipWithoutWebgl(page: Page) {
    await page.goto('/explore')
    const webgl = await page.evaluate(() => {
        const canvas = document.createElement('canvas')
        return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
    })
    test.skip(!webgl, 'no WebGL in this headless browser')
}

const scene = (page: Page) => page.getByTestId('timeline-3d')
const heading = (page: Page) => page.getByTestId('selected-title-desktop').getByRole('heading', { level: 2 })
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('loregeek:3d-settings') ?? '{}') as Record<string, unknown>)

/** The centre of the free scene zone (data-scene-insets: top,right,bottom,left). */
async function zoneCentre(page: Page) {
    const host = scene(page)
    const [top, right, bottom, left] = (await host.getAttribute('data-scene-insets') ?? '0,0,0,0').split(',').map(Number) as [number, number, number, number]
    const box = (await host.boundingBox())!
    return { x: box.x + left + (box.width - left - right) / 2, y: box.y + top + (box.height - top - bottom) / 2 }
}

/** Screen point of a poster from the canvas test hooks (data-focus-x/y or data-next-x/y). */
async function posterPoint(page: Page, which: 'focus' | 'next') {
    const canvas = page.locator('canvas')
    await expect(canvas).toHaveAttribute(`data-${which}-x`, /\d/)
    const box = (await canvas.boundingBox())!
    const x = Number(await canvas.getAttribute(`data-${which}-x`))
    const y = Number(await canvas.getAttribute(`data-${which}-y`))
    return { x: box.x + x * box.width, y: box.y + y * box.height }
}

/**
 * The next poster's screen point once it lies in the free zone: the Overzicht
 * panel is collapsed and the camera zooms out (towards the focused poster's
 * neighbours) until the point clears the panels.
 */
async function nextPosterInZone(page: Page) {
    if (await page.getByTestId('scene-side-panel').isVisible()) await page.getByTestId('overview-toggle').click()
    for (let attempt = 0; attempt < 5; attempt++) {
        await page.waitForTimeout(1200)
        const point = await posterPoint(page, 'next')
        const host = scene(page)
        const [top, right, bottom, left] = (await host.getAttribute('data-scene-insets') ?? '0,0,0,0').split(',').map(Number) as [number, number, number, number]
        const box = (await host.boundingBox())!
        const margin = 30
        if (point.x > box.x + left + margin && point.x < box.x + box.width - right - margin && point.y > box.y + top + margin && point.y < box.y + box.height - bottom - margin) return point
        await page.getByRole('button', { name: 'Uitzoomen' }).click()
    }
    throw new Error('the next poster never came into the free zone')
}

async function openDesktop(page: Page, settings: Record<string, unknown> = {}, path = '/timeline') {
    await page.setViewportSize({ width: 1280, height: 900 })
    await seed(page, settings)
    await skipWithoutWebgl(page)
    await page.goto(path)
    await expect(scene(page)).toHaveAttribute('data-scene-cards', /\d+/)
    await expect(heading(page)).toHaveText('Iron Man 2')
    // Let the opening placement settle before wheel or clicks.
    await page.waitForTimeout(1200)
}

test.describe('3D settings v3: controls (WebGL only)', () => {
    for (const forward of ['down', 'up'] as const) {
        test(`wheel ${forward} = next steps one title that way`, async ({ page }) => {
            await openDesktop(page, { scrollForward: forward })
            // The neighbours, through the arrow keys (always forward = →).
            await page.keyboard.press('ArrowRight')
            const nextTitle = await heading(page).textContent()
            await page.keyboard.press('ArrowLeft')
            await page.keyboard.press('ArrowLeft')
            const previousTitle = await heading(page).textContent()
            await page.keyboard.press('ArrowRight')
            await expect(heading(page)).toHaveText('Iron Man 2')
            await page.waitForTimeout(800)

            const centre = await zoneCentre(page)
            await page.mouse.move(centre.x, centre.y)
            await page.mouse.wheel(0, 120)
            await expect(heading(page)).toHaveText((forward === 'down' ? nextTitle : previousTitle)!)
            await page.waitForTimeout(800)
            await page.mouse.wheel(0, -120)
            await expect(heading(page)).toHaveText('Iron Man 2')
        })
    }

    test('poster click "Eerst selecteren": the first tap focuses, a tap on the focused poster opens it', async ({ page }) => {
        // Zigzag: every poster at the same depth, so the next one is never behind another.
        await openDesktop(page, { posterClick: 'focus', shape: 'zigzag' })
        await page.keyboard.press('ArrowRight')
        const nextTitle = await heading(page).textContent()
        await page.keyboard.press('ArrowLeft')
        await expect(heading(page)).toHaveText('Iron Man 2')

        const next = await nextPosterInZone(page)
        await page.mouse.click(next.x, next.y)
        await expect(heading(page)).toHaveText(nextTitle!)
        await expect(page).toHaveURL(/\/timeline/)
        await page.waitForTimeout(1500)
        const focused = await posterPoint(page, 'focus')
        await page.mouse.click(focused.x, focused.y)
        await expect(page).toHaveURL(/\/title\//)
    })

    test('poster click "Direct openen": the first tap opens the title', async ({ page }) => {
        await openDesktop(page, { posterClick: 'open', shape: 'zigzag' })
        const next = await nextPosterInZone(page)
        await page.mouse.click(next.x, next.y)
        // Release order: Thor follows Iron Man 2.
        await expect(page).toHaveURL(/\/title\/thor$/)
    })

    test('Enter opens the focused title; Home and End jump to the first and last title', async ({ page }) => {
        await openDesktop(page)
        await page.keyboard.press('End')
        const last = await heading(page).textContent()
        expect(last).not.toBe('Iron Man 2')
        await page.keyboard.press('Home')
        await expect(heading(page)).toHaveText('Iron Man')
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(/\/title\/iron-man$/)
    })

    test('changing another setting (theme, graphics) keeps the focused title', async ({ page }) => {
        await openDesktop(page)
        await page.keyboard.press('ArrowRight')
        await page.keyboard.press('ArrowRight')
        const title = await heading(page).textContent()
        expect(title).not.toBe('Iron Man 2')
        await page.getByTestId('view3d-settings-open-desktop').click()
        const popover = page.getByTestId('view3d-popover')
        await popover.getByTestId('view3d-theme').getByRole('radio', { name: 'De Leegte' }).click()
        await expect(scene(page)).toHaveAttribute('data-scene-theme', 'void')
        await popover.getByTestId('view3d-graphics').getByRole('radio', { name: 'Licht' }).click()
        await expect.poll(async () => (await stored(page)).graphics).toBe('fast')
        await page.waitForTimeout(800)
        await expect(heading(page)).toHaveText(title!)
    })

    test('"Starten bij: Verder waar je was" opens at the last focused title after a reload', async ({ page }) => {
        await openDesktop(page, { startAt: 'resume' })
        await page.keyboard.press('ArrowRight')
        await page.keyboard.press('ArrowRight')
        const title = await heading(page).textContent()
        expect(title).not.toBe('Iron Man 2')
        await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('loregeek:3d-last-title') ?? 'null'))).toMatch(/.+/)
        // Without the per-tab position only the device setting decides.
        await page.evaluate(() => sessionStorage.removeItem('loregeek:timeline-position'))
        await page.reload()
        await expect(heading(page)).toHaveText(title!)

        // "Hier ben je" (next) opens at Iron Man 2 again; changing it while open jumps there.
        await page.evaluate(() => {
            const settings = JSON.parse(localStorage.getItem('loregeek:3d-settings') ?? '{}')
            localStorage.setItem('loregeek:3d-settings', JSON.stringify({ ...settings, startAt: 'next' }))
            sessionStorage.removeItem('loregeek:timeline-position')
        })
        await page.reload()
        await expect(heading(page)).toHaveText('Iron Man 2')
    })

    test('slow-graphics hint (?fpsHint=1): the toast\'s action sets graphics to Licht', async ({ page }) => {
        test.setTimeout(60_000)
        await openDesktop(page, {}, '/timeline?fpsHint=1')
        const toast = page.getByTestId('toast')
        // 3 s warm-up and one 4 s window (every window counts as slow with the hook).
        await expect(toast).toContainText('Loopt het stroef? Zet graphics op Licht.', { timeout: 20_000 })
        await toast.getByRole('button', { name: 'Zet op Licht' }).click()
        await expect.poll(async () => (await stored(page)).graphics).toBe('fast')
        await expect(toast).toBeHidden()
        expect(await page.evaluate(() => localStorage.getItem('loregeek:3d-fps-hint'))).toMatch(/\d{4}-/)
    })

    test('without ?fpsHint=1 a test build never shows the hint', async ({ page }) => {
        test.setTimeout(45_000)
        await openDesktop(page)
        await page.waitForTimeout(9000)
        await expect(page.getByTestId('toast')).toHaveCount(0)
    })

    test('"Standaard herstellen" resets every 3D setting; "Ongedaan maken" brings them back', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await seed(page, { graphics: 'best', transition: 'cut', posterClick: 'open', theme: 'void' })
        await skipWithoutWebgl(page)
        await page.goto('/timeline')
        await expect(scene(page)).toHaveAttribute('data-scene-theme', 'void')
        await page.getByTestId('view3d-settings-open').click()
        const sheet = page.getByTestId('view3d-settings-sheet')
        const reset = sheet.getByTestId('view3d-reset')
        await reset.scrollIntoViewIfNeeded()
        await reset.click()
        await expect.poll(async () => stored(page)).toMatchObject({ graphics: 'standard', transition: 'smooth', posterClick: 'focus', theme: 'default' })
        await expect(scene(page)).toHaveAttribute('data-scene-theme', 'default')
        const toast = page.getByTestId('toast')
        await expect(toast).toContainText('3D-instellingen teruggezet naar standaard')
        // The toast cannot be tapped over the modal sheet: the sheet offers the undo itself.
        await sheet.getByTestId('view3d-reset-undo').click()
        await expect.poll(async () => stored(page)).toMatchObject({ graphics: 'best', transition: 'cut', posterClick: 'open', theme: 'void' })
        await expect(toast).toBeHidden()
        await expect(sheet.getByTestId('view3d-reset')).toBeVisible()

        // Desktop: the reset sits in the popover's header row; the toast's "Ongedaan maken" undoes it.
        await page.keyboard.press('Escape')
        await page.setViewportSize({ width: 1280, height: 900 })
        await page.reload()
        await page.getByTestId('view3d-settings-open-desktop').click()
        const popover = page.getByTestId('view3d-popover')
        await expect(popover.getByTestId('view3d-settings')).toHaveAttribute('data-layout', 'columns')
        await expect(popover.getByTestId('view3d-settings').getByTestId('view3d-reset')).toHaveCount(0)
        await popover.getByTestId('view3d-reset').click()
        await expect.poll(async () => (await stored(page)).graphics).toBe('standard')
        // A second reset while the undo is pending keeps the first snapshot.
        await popover.getByTestId('view3d-reset').click()
        // The new toast replaces the first one; wait until the old one has left.
        await expect(toast).toHaveCount(1)
        await toast.getByRole('button', { name: 'Ongedaan maken' }).click()
        await expect.poll(async () => stored(page)).toMatchObject({ graphics: 'best', transition: 'cut', posterClick: 'open', theme: 'void' })
    })

    test('auto-tour plays from the focused title and any key stops it', async ({ page }) => {
        test.setTimeout(60_000)
        await openDesktop(page, { transition: 'swift' })
        const toggle = page.getByTestId('tour-toggle-desktop')
        await toggle.click()
        const status = page.getByTestId('tour-status')
        await expect(status).toBeVisible()
        await expect(status).toContainText(/Tour · 3 van \d+ · tik om te stoppen/)
        await expect(toggle).toHaveAttribute('aria-label', 'Stop tour')
        // 2.5 s pause, then the next title.
        await expect(heading(page)).not.toHaveText('Iron Man 2', { timeout: 6000 })
        await expect(status).toContainText(/Tour · 4 van \d+/)
        const during = await heading(page).textContent()
        await page.keyboard.press('Shift')
        await expect(status).toBeHidden()
        await expect(toggle).toHaveAttribute('aria-label', 'Tour')
        await page.waitForTimeout(4000)
        await expect(heading(page)).toHaveText(during!)

        // The toggle stops it too, and a wheel turn does.
        await toggle.click()
        await expect(status).toBeVisible()
        await toggle.click()
        await expect(status).toBeHidden()
        await toggle.click()
        await expect(status).toBeVisible()
        const centre = await zoneCentre(page)
        await page.mouse.move(centre.x, centre.y)
        await page.mouse.wheel(0, 120)
        await expect(status).toBeHidden()
    })
})
