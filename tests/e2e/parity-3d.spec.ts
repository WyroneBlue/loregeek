import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * 3D and Watcher parity with the pre-rebuild app (docs/3d-parity.md). Scene
 * state is checked through data attributes that the scenes report back
 * (data-scene-layout / data-scene-bg), never through pixels. These tests need
 * WebGL; they skip when the headless browser has none.
 *
 * E2E_SCREENSHOT_DIR=<dir> also writes parity-<name>-<width>.png there.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR

async function seed(page: Page, extra: Record<string, string> = {}) {
    await page.addInitScript((extra) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const at = '2026-11-26T00:00:00.000Z'
        const entries = { 'iron-man': { status: 'watched', at }, 'the-incredible-hulk': { status: 'watched', at } }
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries, ticks: 0 }))
        localStorage.setItem('loregeek:locale', '"nl"')
        localStorage.setItem('loregeek:timeline-view', '"3d"')
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value)
    }, extra)
}

async function hasWebgl(page: Page): Promise<boolean> {
    return page.evaluate(() => {
        const canvas = document.createElement('canvas')
        return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
    })
}

async function skipWithoutWebgl(page: Page) {
    await page.goto('/explore')
    test.skip(!(await hasWebgl(page)), 'no WebGL in this headless browser')
}

async function shot(page: Page, name: string, width: number) {
    if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/parity-${name}-${width}.png` })
}

const scene = (page: Page) => page.getByTestId('timeline-3d')

/** Drags upwards inside the free scene zone (data-scene-insets: top,right,bottom,left), tilting the camera up. */
async function tiltUp(page: Page) {
    const host = scene(page)
    const [top, right, bottom, left] = (await host.getAttribute('data-scene-insets') ?? '0,0,0,0').split(',').map(Number) as [number, number, number, number]
    const box = (await host.boundingBox())!
    const x = box.x + left + (box.width - left - right) / 2
    await page.mouse.move(x, box.y + box.height - bottom - 20)
    await page.mouse.down()
    await page.mouse.move(x, box.y + top + 20, { steps: 16 })
    await page.mouse.up()
    await page.waitForTimeout(1500)
}

test.describe('3D parity (WebGL only)', () => {
    test('settings sheet shows three tabs; layout, theme and graphics change the scene', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await seed(page)
        await skipWithoutWebgl(page)
        const errors: string[] = []
        page.on('pageerror', err => errors.push(err.message))
        await page.goto('/timeline')
        await expect(scene(page)).toHaveAttribute('data-scene-layout', 'spiral')
        await expect(scene(page)).toHaveAttribute('data-scene-bg', '#070A12')
        await expect(scene(page)).toHaveAttribute('data-scene-cards', /\d+/)

        await page.getByTestId('view3d-settings-open').click()
        const sheet = page.getByTestId('view3d-settings-sheet')
        await expect(sheet.getByRole('tab')).toHaveText(['Weergave', 'Besturing', 'Animatie'])
        // Switching keeps the sheet open and the tabs under the finger.
        const tabTop = async () => Math.round((await sheet.getByRole('tablist').boundingBox())!.y)
        await page.waitForTimeout(500)
        const top = await tabTop()
        for (const [tab, group] of [['controls', 'view3d-movement'], ['motion', 'view3d-transition'], ['display', 'view3d-shape']] as const) {
            await sheet.getByTestId(`view3d-tab-${tab}`).click()
            await expect(sheet.getByTestId(group)).toBeVisible()
            await expect(sheet.getByRole('tabpanel')).toHaveCount(1)
            expect(Math.abs(await tabTop() - top)).toBeLessThanOrEqual(1)
        }
        // After scrolling down the tabs are still in view, and a new tab opens at its top.
        await sheet.getByTestId('view3d-theme').getByRole('radio').last().scrollIntoViewIfNeeded()
        await expect(sheet.getByTestId('view3d-tab-controls')).toBeInViewport()
        await sheet.getByTestId('view3d-tab-controls').click()
        await expect(sheet.getByTestId('view3d-movement')).toBeInViewport()
        await sheet.getByTestId('view3d-tab-display').click()
        // A press that starts inside and ends on the backdrop keeps the sheet open.
        const grip = (await sheet.getByRole('heading', { level: 2 }).boundingBox())!
        await page.mouse.move(grip.x + 5, grip.y + 5)
        await page.mouse.down()
        await page.mouse.move(grip.x + 5, 5)
        await page.mouse.up()
        await page.waitForTimeout(400)
        await expect(sheet).toBeVisible()
        // The easter eggs are never named.
        await expect(sheet).toContainText('Easter eggs')
        await expect(sheet).not.toContainText(/Infinity|Watcher|Stan Lee/)
        // Phase labels are off until they are switched on.
        const labels = sheet.getByTestId('view3d-phase-labels')
        await expect(labels).toHaveAttribute('aria-checked', 'false')
        await labels.click()
        await expect.poll(async () => JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:3d-settings') ?? '{}')).phaseLabels).toBe(true)
        await labels.click()
        await expect.poll(async () => JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:3d-settings') ?? '{}')).phaseLabels).toBe(false)
        // All nine layouts and six scene themes are offered.
        await expect(sheet.getByTestId('view3d-shape').getByRole('radio')).toHaveCount(9)
        await expect(sheet.getByTestId('view3d-theme').getByRole('radio')).toHaveCount(6)
        await expect(sheet.getByTestId('view3d-graphics').getByRole('radio')).toHaveText(['Best', 'Standaard', 'Licht'])
        await sheet.getByTestId('view3d-tab-motion').click()
        await expect(sheet.getByTestId('view3d-transition').getByRole('radio')).toHaveText(['Vloeiend', 'Vlot', 'Filmisch', 'Direct'])
        for (const id of ['view3d-movement', 'view3d-scroll-forward', 'view3d-scroll-speed', 'view3d-swipe-forward', 'view3d-poster-click', 'view3d-start-at', 'view3d-reduced-motion', 'view3d-easter-eggs', 'view3d-reset']) {
            await expect(sheet.getByTestId(id)).toHaveCount(1)
        }
        // The options v3 removed (fixed now, or part of the graphics preset), and the Earth-only globe drag.
        for (const id of ['view3d-card-size', 'view3d-cameraAutoReset', 'view3d-layoutDrift', 'view3d-particles', 'view3d-quality', 'view3d-watcher-style', 'view3d-invertGlobeDrag']) {
            await expect(sheet.getByTestId(id)).toHaveCount(0)
        }
        // A mouse is the only pointer here: the wheel rows show, the swipe row does not.
        await sheet.getByTestId('view3d-tab-controls').click()
        await expect(sheet.getByTestId('view3d-scroll-forward')).toBeVisible()
        expect(await sheet.getByTestId('view3d-scroll-forward').evaluate(el => getComputedStyle(el.parentElement!).display)).not.toBe('none')
        expect(await sheet.getByTestId('view3d-swipe-forward').evaluate(el => getComputedStyle(el.parentElement!).display)).toBe('none')
        // The hero picker only shows with "Starten bij: Favoriete held".
        await expect(sheet.getByTestId('view3d-favorite-hero')).toHaveCount(0)
        await shot(page, 'settings-controls', 390)
        await sheet.getByTestId('view3d-tab-display').click()
        await shot(page, 'settings', 390)

        await sheet.getByRole('radio', { name: 'Fases' }).click()
        await expect(scene(page)).toHaveAttribute('data-scene-layout', 'phase')
        await sheet.getByRole('radio', { name: 'Raster' }).click()
        await expect(scene(page)).toHaveAttribute('data-scene-layout', 'grid')

        await sheet.getByRole('radio', { name: 'Kwantumrijk' }).click()
        await expect(scene(page)).toHaveAttribute('data-scene-theme', 'quantum-realm')
        // The canvas remounted with the theme's scene background; the UI tokens stay MCU.
        await expect(scene(page)).toHaveAttribute('data-scene-bg', '#020208')
        const uiBg = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--lg-bg').trim())
        expect(uiBg.toLowerCase()).toBe('#070a12')

        const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:3d-settings') ?? '{}'))
        expect(stored).toMatchObject({ v: 3, shape: 'grid', theme: 'quantum-realm', graphics: 'standard' })

        // Graphics "Licht" (key fast) is stored and remounts the scene (same layout and theme).
        await sheet.getByTestId('view3d-graphics').getByRole('radio', { name: 'Licht' }).click()
        await expect.poll(async () => JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:3d-settings') ?? '{}')).graphics).toBe('fast')
        await expect(scene(page)).toHaveAttribute('data-scene-layout', 'grid')
        await expect(scene(page)).toHaveAttribute('data-scene-bg', '#020208')
        await page.keyboard.press('Escape')

        // Layouts survive a reload and still work with the phase chips and prev/next.
        await page.reload()
        await expect(scene(page)).toHaveAttribute('data-scene-layout', 'grid')
        await page.getByTestId('phase-chips').getByRole('button', { name: 'Fase 3' }).click()
        await expect(page.getByTestId('selected-title')).toContainText('Fase 3')
        await page.getByTestId('focus-next').click()
        await expect(page.getByTestId('selected-title')).toBeVisible()
        expect(errors).toEqual([])
    })

    test('favourite hero, focus mode and the keyboard', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 })
        // A v2 blob: a stored favourite hero still means "start there" (startAt hero) in v3.
        await seed(page, { 'loregeek:3d-settings': JSON.stringify({ v: 2, favoriteHero: 'black-panther', shape: 'phase' }) })
        await skipWithoutWebgl(page)
        await page.goto('/timeline')
        // The panel heading (prev/next links below it also carry title names).
        const heading = page.getByTestId('selected-title-desktop').getByRole('heading', { level: 2 })
        await expect(heading).toHaveText('Black Panther')
        await expect(scene(page)).toHaveAttribute('data-scene-layout', 'phase')
        await page.keyboard.press('ArrowDown')
        await expect(heading).not.toHaveText('Black Panther')
        await page.keyboard.press('ArrowUp')
        await expect(heading).toHaveText('Black Panther')
        // "Naar Hier ben je" still goes to the anchor.
        await page.getByRole('button', { name: 'Naar Hier ben je' }).click()
        await expect(heading).toHaveText('Iron Man 2')

        await page.getByTestId('focus-mode-desktop').click()
        await expect(scene(page)).toHaveAttribute('data-focus-mode', 'on')
        await expect(page.getByTestId('selected-title-desktop')).toBeHidden()
        await page.keyboard.press('Escape')
        await expect(scene(page)).not.toHaveAttribute('data-focus-mode', 'on')
        await expect(page.getByTestId('selected-title-desktop')).toBeVisible()
    })

    for (const style of ['3d', 'sprite'] as const) {
        test(`The Watcher (${style}): forced spawn, found with the keyboard, discovery recorded`, async ({ page }) => {
            await page.setViewportSize({ width: 1280, height: 900 })
            await seed(page, { 'loregeek:3d-settings': JSON.stringify({ v: 3, graphics: style === '3d' ? 'standard' : 'fast' }) })
            await skipWithoutWebgl(page)
            // Which of the six spots is in view depends on the camera angle, so
            // try the spots until one is. The sprite stands high in the
            // background and, since the v2 top band, his button only shows in
            // the free scene zone, so the camera also tilts up (a drag upwards
            // over the scene). The 3D bust stands deep in the background at
            // the height of the scene: no tilting, and spots 2 and 4 (behind
            // the scene for the reset camera) go first.
            const button = page.getByRole('button', { name: 'Iemand kijkt mee' })
            let found = false
            for (const spot of style === '3d' ? [2, 4, 0, 1, 3, 5] : [0, 1, 2, 3, 4, 5]) {
                if (found) break
                await page.goto(`/timeline?watcher=1&watcherSpot=${spot}`)
                await expect(scene(page)).toHaveAttribute('data-watcher', style)
                // Let each flight finish first: a zoom during a flight stops it.
                await page.waitForTimeout(1200)
                await page.getByRole('button', { name: 'Camera resetten' }).click()
                await page.waitForTimeout(1800)
                await page.getByRole('button', { name: 'Uitzoomen' }).click()
                await page.waitForTimeout(1200)
                if (style === 'sprite') await tiltUp(page)
                found = await button.isVisible()
            }
            expect(found, 'The Watcher button in view at one of the six spots').toBe(true)
            await page.waitForTimeout(1500)
            await shot(page, `watcher-${style}`, 1280)

            await button.focus()
            await page.keyboard.press('Enter')
            const moment = page.getByTestId('watcher-moment')
            await expect(moment).toBeVisible()
            await expect(moment.getByRole('heading', { name: 'Je bent gezien' })).toBeVisible()
            await expect(moment.getByTestId('watcher-guest-note')).toBeVisible()
            if (style === '3d') await shot(page, 'watcher-moment', 1280)
            const extras = JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:extras') ?? '{}'))
            expect(extras.found.the_watcher.count).toBe(1)
            await moment.getByRole('button', { name: 'Verder kijken' }).click()
            await expect(moment).toBeHidden()

            // A second find counts, but the moment only shows the first time.
            await button.click()
            await expect.poll(async () => JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:extras') ?? '{}')).found.the_watcher.count).toBe(2)
            await expect(moment).toBeHidden()
        })
    }

    test('The Watcher button never lies over the band, panel or dock on a phone', async ({ page }) => {
        test.setTimeout(120_000)
        await page.setViewportSize({ width: 390, height: 844 })
        await seed(page, { 'loregeek:3d-settings': JSON.stringify({ v: 3, graphics: 'standard' }) })
        await skipWithoutWebgl(page)
        const button = page.getByTestId('watcher-button')
        let checked = false
        for (const spot of [2, 4, 0, 1, 3, 5]) {
            await page.goto(`/timeline?watcher=1&watcherSpot=${spot}`)
            await expect(scene(page)).toHaveAttribute('data-watcher', '3d')
            await page.waitForTimeout(1500)
            // Sweep the camera round in the free scene zone until he is in view.
            const host = scene(page)
            const [top, right, bottom, left] = (await host.getAttribute('data-scene-insets') ?? '0,0,0,0').split(',').map(Number) as [number, number, number, number]
            const frame = (await host.boundingBox())!
            const y = frame.y + top + (frame.height - top - bottom) / 2
            for (let sweep = 0; sweep < 6 && !(await button.isVisible()); sweep++) {
                await page.mouse.move(frame.x + left + 40, y)
                await page.mouse.down()
                await page.mouse.move(frame.x + frame.width - right - 40, y, { steps: 12 })
                await page.mouse.up()
                await page.waitForTimeout(1200)
            }
            if (!(await button.isVisible())) continue
            // Let the camera settle first: measure only once the button's box
            // stops moving (two equal readings 300 ms apart, within 1 px).
            let box = await button.boundingBox()
            for (let i = 0; i < 20; i++) {
                await page.waitForTimeout(300)
                if (!(await button.isVisible())) { box = null; break }
                const next = await button.boundingBox()
                const settled = box && next && Math.abs(box.x - next.x) < 1 && Math.abs(box.y - next.y) < 1 && Math.abs(box.width - next.width) < 1
                box = next
                if (settled) break
            }
            if (!box) continue
            for (const id of ['scene-band', 'scene-panel', 'scene-dock']) {
                // Several copies of a test id may exist (desktop and mobile); check every visible one.
                for (const other of await page.getByTestId(id).all()) {
                    if (!(await other.isVisible())) continue
                    const o = (await other.boundingBox())!
                    // The button is clipped to the free zone, so its whole box stays clear
                    // (a transparent target over a panel would swallow taps on its controls).
                    const inside = box!.x < o.x + o.width && box!.x + box!.width > o.x && box!.y < o.y + o.height && box!.y + box!.height > o.y
                    const cx = box!.x + box!.width / 2
                    const cy = box!.y + box!.height / 2
                    expect(inside, `button box around (${cx}, ${cy}) overlaps ${id} ${JSON.stringify(o)} at spot ${spot}`).toBe(false)
                }
            }
            checked = true
            break
        }
        expect(checked, 'The Watcher button was visible at least once').toBe(true)
    })

    test('desktop 3D settings popover closes on an outside click, not on clicks inside', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 })
        await seed(page)
        await skipWithoutWebgl(page)
        await page.goto('/timeline')
        await expect(scene(page)).toBeVisible()
        const trigger = page.getByTestId('view3d-settings-open-desktop')
        const popover = page.getByRole('dialog', { name: 'Weergave 3D' })
        await trigger.click()
        await expect(popover).toBeVisible()
        // A choice inside keeps it open.
        await popover.getByRole('radio').nth(1).click()
        await expect(popover).toBeVisible()
        // A press on the empty scene (bottom start, beside the dock) closes it; focus goes back to the trigger.
        await page.mouse.click(140, 820)
        await expect(popover).toBeHidden()
        await expect(trigger).toBeFocused()
        // A press on another control closes it too and leaves the focus on that control.
        await trigger.click()
        await expect(popover).toBeVisible()
        await page.getByTestId('overview-toggle').click()
        await expect(popover).toBeHidden()
        await expect(page.getByTestId('overview-toggle')).toBeFocused()
        // Esc closes it and returns focus to the trigger.
        await trigger.click()
        await expect(popover).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(popover).toBeHidden()
        await expect(trigger).toBeFocused()
        // The trigger still toggles.
        await trigger.click()
        await expect(popover).toBeVisible()
        await trigger.click()
        await expect(popover).toBeHidden()
    })

    test('favourite hero combobox: search, pick and Esc in the sheet and the desktop popover', async ({ page }) => {
        const storedHero = () => page.evaluate(() => JSON.parse(localStorage.getItem('loregeek:3d-settings') ?? '{}').favoriteHero ?? null)
        const list = page.getByTestId('view3d-favorite-hero-list')

        // Phone: the list opens over the sheet (teleported into its <dialog>), unclipped.
        // The hero picker belongs to "Starten bij: Favoriete held" (3D settings v3).
        await page.setViewportSize({ width: 390, height: 844 })
        await seed(page, { 'loregeek:3d-settings': JSON.stringify({ v: 3, startAt: 'hero' }) })
        await skipWithoutWebgl(page)
        await page.goto('/timeline')
        await page.getByTestId('view3d-settings-open').click()
        const sheet = page.getByTestId('view3d-settings-sheet')
        await sheet.getByTestId('view3d-tab-controls').click()
        const input = sheet.getByTestId('view3d-favorite-hero').getByRole('combobox')
        await input.scrollIntoViewIfNeeded()
        await input.click()
        await expect(list).toBeVisible()
        await expect(list.getByRole('option')).toHaveCount(17)
        const first = list.getByRole('option').first()
        const hit = await first.evaluate((el) => {
            const box = el.getBoundingClientRect()
            return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
        })
        expect(hit, 'first option is on top, not clipped by the sheet').toBe(true)
        await shot(page, 'hero-combobox', 390)

        await input.fill('spi')
        await expect(list.getByRole('option')).toHaveCount(1)
        await input.press('Enter')
        await expect(list).toBeHidden()
        await expect(input).toHaveValue('Spider-Man')
        await expect.poll(storedHero).toBe('spider-man')
        await expect(sheet).toBeVisible()

        await input.fill('zzz')
        await expect(list).toContainText('Geen resultaten')
        // Esc closes only the list, not the sheet; the choice is kept.
        await input.press('Escape')
        await expect(list).toBeHidden()
        await expect(sheet).toBeVisible()
        await input.blur()
        await expect(input).toHaveValue('Spider-Man')

        // Desktop: a pick inside the popover keeps it open; Esc closes only the list.
        await page.setViewportSize({ width: 1280, height: 900 })
        await page.reload()
        await page.getByTestId('view3d-settings-open-desktop').click()
        const popover = page.getByRole('dialog', { name: 'Weergave 3D' })
        // Opening focuses the open tab; the arrow keys move to the next one.
        await expect(popover.getByTestId('view3d-tab-display')).toBeFocused()
        await page.keyboard.press('ArrowRight')
        await expect(popover.getByTestId('view3d-tab-controls')).toHaveAttribute('aria-selected', 'true')
        const desktopInput = popover.getByTestId('view3d-favorite-hero').getByRole('combobox')
        await desktopInput.scrollIntoViewIfNeeded()
        await desktopInput.click()
        await list.getByRole('option', { name: 'Loki' }).click()
        await expect(list).toBeHidden()
        await expect(popover).toBeVisible()
        await expect.poll(storedHero).toBe('loki')
        await desktopInput.click()
        await expect(list).toBeVisible()
        await desktopInput.press('Escape')
        await expect(list).toBeHidden()
        await expect(popover).toBeVisible()
        // Another "Starten bij" hides the hero picker; the hero is kept for later.
        await popover.getByTestId('view3d-start-at').getByRole('combobox').click()
        await page.getByTestId('view3d-start-at-list').getByRole('option', { name: 'Hier ben je' }).click()
        await expect(popover.getByTestId('view3d-favorite-hero')).toHaveCount(0)
        await expect.poll(storedHero).toBe('loki')
    })

    test('The Watcher stays away with the easter eggs off', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 })
        await seed(page, { 'loregeek:hidden-extras': 'false' })
        await skipWithoutWebgl(page)
        await page.goto('/timeline?watcher=1&watcherSpot=5')
        await expect(scene(page)).toHaveAttribute('data-scene-cards', /\d+/)
        await expect(scene(page)).not.toHaveAttribute('data-watcher', /.+/)
        await expect(page.getByTestId('watcher-button')).toHaveCount(0)
    })

    test('location screens: their own settings and globe drag, no Watcher (Werelden and Aarde are gone)', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await seed(page)
        await skipWithoutWebgl(page)
        // A world: theme and graphics, no layout, no controls group, and The Watcher never comes here.
        await page.goto('/location/asgard?from=thor&watcher=1&watcherSpot=1')
        await expect(page.getByTestId('location-screen')).toHaveAttribute('data-scene', 'world')
        await expect(page.getByTestId('watcher-button')).toHaveCount(0)
        await page.getByTestId('view3d-settings-open').click()
        const sheet = page.getByTestId('view3d-settings-sheet')
        await expect(sheet.getByTestId('view3d-group-display')).toHaveCount(1)
        await expect(sheet.getByTestId('view3d-shape')).toHaveCount(0)
        await expect(sheet.getByTestId('view3d-worlds-layout')).toHaveCount(0)
        await expect(sheet.getByTestId('view3d-invertGlobeDrag')).toHaveCount(0)
        await sheet.getByRole('radio', { name: 'De Leegte' }).click()
        await page.keyboard.press('Escape')
        await page.waitForTimeout(2000)
        await shot(page, 'location-world-void', 390)

        await page.goto('/location/new-york-sanctum?from=the-avengers')
        await expect(page.getByTestId('location-screen')).toHaveAttribute('data-scene', 'earth')
        await page.getByTestId('view3d-settings-open').click()
        const earthSheet = page.getByTestId('view3d-settings-sheet')
        // The globe: theme and graphics, no layout; Besturing has the zoom speed and the globe drag.
        await expect(earthSheet.getByTestId('view3d-group-display')).toHaveCount(1)
        await expect(earthSheet.getByTestId('view3d-shape')).toHaveCount(0)
        await expect(earthSheet.getByTestId('view3d-worlds-layout')).toHaveCount(0)
        await expect(earthSheet.getByTestId('view3d-scroll-speed')).toHaveCount(1)
        await expect(earthSheet.getByTestId('view3d-poster-click')).toHaveCount(0)
        await earthSheet.getByTestId('view3d-tab-controls').click()
        await earthSheet.getByTestId('view3d-invertGlobeDrag').click()
        const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:3d-settings') ?? '{}'))
        expect(stored).toMatchObject({ theme: 'void', invertGlobeDrag: true })
        expect(stored).not.toHaveProperty('worldsLayout')
    })
})

test.describe('parity screenshots', () => {
    test.skip(!SCRATCHPAD, 'set E2E_SCREENSHOT_DIR to write the parity screenshots')

    for (const width of [390, 1280]) {
        test(`settings and layouts at ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            await seed(page, { 'loregeek:3d-settings': JSON.stringify({ v: 3 }) })
            await skipWithoutWebgl(page)
            await page.goto('/timeline')
            await expect(scene(page)).toHaveAttribute('data-scene-cards', /\d+/)
            const open = width === 390 ? 'view3d-settings-open' : 'view3d-settings-open-desktop'
            await page.getByTestId(open).click()
            await page.waitForTimeout(500)
            if (width === 1280) await shot(page, 'settings', 1280)
            await page.keyboard.press('Escape')
            for (const [layout, theme] of [['phase', 'default'], ['galaxy', 'sacred-timeline'], ['grid', 'dark-dimension'], ['vortex', 'asgard']] as const) {
                await page.evaluate(([layout, theme]) => {
                    const stored = JSON.parse(localStorage.getItem('loregeek:3d-settings') ?? '{}')
                    localStorage.setItem('loregeek:3d-settings', JSON.stringify({ ...stored, shape: layout, theme }))
                }, [layout, theme])
                await page.reload()
                await expect(scene(page)).toHaveAttribute('data-scene-layout', layout)
                await page.getByRole('button', { name: width === 390 ? 'Reset' : 'Camera resetten', exact: true }).click()
                await page.waitForTimeout(2200)
                await shot(page, `layout-${layout}`, width)
            }
        })
    }
})
