import type { ConsoleMessage, Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * 3D timeline v2 (design/canon-keeper.pen: XCpku mobile, QSnfV desktop, note
 * dcgrh callouts 1-6) on Tres 5: the top band and the bottom panel or dock
 * around the scene, the collectibles of the hunt hidden in the scenes (a 3D
 * gem with an invisible button over it), and the focused poster at the centre of the
 * free zone (also while zooming and with layout drift on). Positions come from
 * layout boxes and the dev/E2E test hooks (data-scene-insets, data-focus-x/-y
 * on the canvas), never
 * from pixels. These tests need WebGL; they skip when the browser has none.
 *
 * E2E_SCREENSHOT_DIR=<dir> also writes tres5-<name>-<width>.png there.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR

const VIEWPORTS = [
    { width: 390, height: 844, mobile: true },
    { width: 1280, height: 900, mobile: false },
] as const

interface Box { x: number, y: number, width: number, height: number }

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

async function skipWithoutWebgl(page: Page) {
    await page.goto('/explore')
    const webgl = await page.evaluate(() => {
        const canvas = document.createElement('canvas')
        return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
    })
    test.skip(!webgl, 'no WebGL in this headless browser')
}

/**
 * Noise from the test harness, not from the app: Playwright blocks service
 * workers, the fixture aborts images (posters), and the headless GPU driver
 * reports its own performance notes.
 */
const HARNESS_NOISE = [
    /Service Worker registration blocked by Playwright/,
    /Failed to load resource: net::ERR_FAILED/,
    /GL Driver Message/,
]

/** Every console warning or error while the page is open (Vue, Tres and three.js warnings included). */
function collectWarnings(page: Page): string[] {
    const messages: string[] = []
    page.on('console', (msg: ConsoleMessage) => {
        if (msg.type() !== 'warning' && msg.type() !== 'error') return
        if (HARNESS_NOISE.some(pattern => pattern.test(msg.text()))) return
        messages.push(`${msg.type()}: ${msg.text()}`)
    })
    page.on('pageerror', err => messages.push(`pageerror: ${err.message}`))
    return messages
}

/** Drags upwards in the free zone: the camera tilts up and looks at the sky above the posters. */
/**
 * Turns the scene with a sideways drag along the bottom edge of the free zone
 * (clear of the Watcher's button, which would take the drag). Dragging right
 * moves what stands in the background to the left.
 */
async function turnScene(page: Page, dx: number) {
    const zone = await freeZone(page)
    const x = zone.x + zone.width / 2
    const y = zone.y + zone.height - 20
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(900)
}

/** Brings the Watcher's button away from the edge of the free zone, where the idle drift would take it out of view again. */
async function centreWatcher(page: Page) {
    const button = page.getByRole('button', { name: 'Iemand kijkt mee' })
    for (let turn = 0; turn < 3; turn++) {
        const box = await button.boundingBox({ timeout: 2000 }).catch(() => null)
        if (!box) return
        const zone = await freeZone(page)
        const at = (box.x + box.width / 2 - zone.x) / zone.width
        if (at > 0.3 && at < 0.7) return
        await turnScene(page, at >= 0.7 ? 20 : -20)
    }
}

/**
 * Places for the hidden items (`?stones=turn,depth,height`, honoured in E2E
 * builds): beyond the layout opposite the start camera on the timeline, at
 * the rim of the world on a location screen, and on the camera's side of the
 * globe on an Earth location screen. Which item it
 * is comes from `?hunt=code:area` (an E2E build hides nothing on its own).
 */
const STONES_BEHIND_SCENE = '0.5,0.3,0.6'
const STONES_BEFORE_GLOBE = '0,0.5,0.5'
/** A location screen: at the world's right-hand rim (turn 0), halfway out. */
const STONES_AT_RIM = '0,0.5,0.5'
/**
 * The Earth location screen: in front of the globe at the reset camera's
 * pitch (0.3 rad = height 0.75), nearest, so it sits on the line of sight in
 * the smaller free zone there (at the equator it would fall below the zone).
 */
const STONES_AT_CAMERA_PITCH = '0,0,0.75'

/**
 * Resets the camera (when the page has a reset button), then turns the scene
 * a step at a time until the button over the hidden spot is in view.
 */
async function findSpot(page: Page, testid: string): Promise<Locator> {
    const button = page.getByTestId(testid)
    await page.waitForTimeout(1200)
    const reset = page.getByRole('button', { name: /^(Reset|Camera resetten)$/ }).filter({ visible: true })
    if (await reset.count()) {
        await reset.first().click()
        await page.waitForTimeout(1800)
    }
    for (let turn = 0; turn < 12 && !(await button.isVisible()); turn++) await turnScene(page, 60)
    await expect(button, `${testid} in view`).toBeVisible()
    return button
}

/** The button's centre lies in the free scene zone (it is clipped to it, never over the band or a panel). */
async function expectInZone(page: Page, button: Locator) {
    const box = await visibleBox(button)
    const zone = await freeZone(page)
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    expect(x >= zone.x && x <= zone.x + zone.width && y >= zone.y && y <= zone.y + zone.height, `button ${JSON.stringify(box)} vs zone ${JSON.stringify(zone)}`).toBe(true)
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
}

/** How often an extra was found on this device. */
async function foundCount(page: Page, code: string): Promise<number> {
    return JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:extras') ?? '{}')).found?.[code]?.count ?? 0
}

async function shot(page: Page, name: string, width: number) {
    if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/tres5-${name}-${width}.png` })
}

/** The free scene zone in page pixels, from the host's data-scene-insets ("top,right,bottom,left"). */
async function freeZone(page: Page): Promise<Box> {
    const host = page.locator('[data-scene-insets]').first()
    await expect(host).toHaveAttribute('data-scene-insets', /^\d+,\d+,\d+,\d+$/)
    await expect.poll(async () => (await host.getAttribute('data-scene-insets'))?.split(',').map(Number)[0] ?? 0).toBeGreaterThan(0)
    const [top, right, bottom, left] = (await host.getAttribute('data-scene-insets'))!.split(',').map(Number) as [number, number, number, number]
    const box = (await host.boundingBox())!
    return { x: box.x + left, y: box.y + top, width: box.width - left - right, height: box.height - top - bottom }
}

function intersects(a: Box, b: Box): boolean {
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

async function visibleBox(locator: Locator): Promise<Box> {
    await expect(locator).toBeVisible()
    return (await locator.boundingBox())!
}

/** Background of an element: its colour alpha, and the first gradient stop's alpha if it has one. */
async function background(locator: Locator) {
    return locator.evaluate((el) => {
        const style = getComputedStyle(el)
        const alpha = (value: string) => {
            const match = value.match(/rgba?\(([^)]+)\)/)
            if (!match) return 0
            const parts = match[1]!.split(/[\s,/]+/).filter(Boolean)
            return parts.length > 3 ? Number(parts[3]) : 1
        }
        return {
            colorAlpha: alpha(style.backgroundColor),
            gradient: style.backgroundImage.includes('gradient'),
            gradientTopAlpha: alpha(style.backgroundImage),
            filter: `${style.filter} ${style.backdropFilter}`,
        }
    })
}

interface FocusSample { x: number, y: number, dx: number, dy: number }

/**
 * Where the focused poster is (canvas data-focus-x/-y, shares of the canvas)
 * and how far that is from the free-zone centre (data-scene-insets), as
 * shares of the viewport width and height.
 */
async function focusSample(page: Page): Promise<FocusSample> {
    return page.evaluate(() => {
        const host = document.querySelector<HTMLElement>('[data-testid="timeline-3d"]')!
        const canvas = host.querySelector<HTMLCanvasElement>('canvas[data-focus-x]')
        const [top, right, bottom, left] = (host.getAttribute('data-scene-insets') ?? '0,0,0,0').split(',').map(Number) as [number, number, number, number]
        const width = host.clientWidth
        const height = host.clientHeight
        const x = Number(canvas?.dataset.focusX ?? Number.NaN)
        const y = Number(canvas?.dataset.focusY ?? Number.NaN)
        const round = (n: number) => Math.round(n * 1000) / 1000
        return { x, y, dx: round(x - (left + width - right) / 2 / width), dy: round(y - (top + height - bottom) / 2 / height) }
    })
}

/** The focused poster within ±4% (of the viewport) of the free-zone centre, on both axes. */
async function expectFocusAtZoneCentre(page: Page, label: string): Promise<FocusSample> {
    await expect.poll(async () => {
        const { dx, dy } = await focusSample(page)
        return Math.max(Math.abs(dx), Math.abs(dy))
    }, { message: `${label}: focused poster off the free-zone centre`, timeout: 6000 }).toBeLessThanOrEqual(0.04)
    return focusSample(page)
}

/** One zoom step: the +/- buttons on desktop, ctrl + wheel (the trackpad pinch) over the free zone on a phone. */
async function zoomStep(page: Page, direction: 'in' | 'out', mobile: boolean) {
    if (!mobile) {
        await page.getByRole('button', { name: direction === 'in' ? 'Inzoomen' : 'Uitzoomen' }).filter({ visible: true }).click()
    }
    else {
        const zone = await freeZone(page)
        await page.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2)
        await page.keyboard.down('Control')
        await page.mouse.wheel(0, direction === 'in' ? -150 : 150)
        await page.keyboard.up('Control')
    }
    await page.waitForTimeout(900)
}

test.describe('3D timeline v2 (WebGL only)', () => {
    for (const viewport of VIEWPORTS) {
        test(`band, panel and stone button at ${viewport.width}`, async ({ page }) => {
            await page.setViewportSize(viewport)
            await seed(page)
            await skipWithoutWebgl(page)
            const warnings = collectWarnings(page)
            await page.goto(`/timeline?hunt=mind_stone:scene_universe&stones=${STONES_BEHIND_SCENE}`)
            const scene = page.getByTestId('timeline-3d')
            await expect(scene).toHaveAttribute('data-scene-cards', /\d+/)
            const zone = await freeZone(page)

            if (viewport.mobile) {
                // 1 · Top band: a scrim from the scrim tokens, strong at the top, no blur.
                const band = page.getByTestId('scene-band').filter({ visible: true }).first()
                const bandStyle = await background(band)
                expect(bandStyle.gradient).toBe(true)
                expect(bandStyle.gradientTopAlpha).toBeGreaterThanOrEqual(0.85)
                expect(bandStyle.filter).not.toContain('blur')
                expect((await visibleBox(page.getByTestId('phase-chips'))).y + (await visibleBox(page.getByTestId('phase-chips'))).height).toBeLessThanOrEqual(zone.y)
            }
            else {
                // 1 · Desktop variant A: no band; solid floating toolbars and the
                // Overzicht panel. The free zone starts below the top toolbars.
                for (const id of ['scene-toolbar-start', 'scene-toolbar-end', 'scene-side-panel', 'scene-camera']) {
                    const style = await background(page.getByTestId(id))
                    expect(style.colorAlpha).toBe(1)
                    expect(style.filter).not.toContain('blur')
                }
                const toolbar = await visibleBox(page.getByTestId('scene-toolbar-start'))
                expect(toolbar.y + toolbar.height).toBeLessThanOrEqual(zone.y)
                const side = await visibleBox(page.getByTestId('scene-side-panel'))
                expect(side.x + side.width).toBeLessThanOrEqual(zone.x + 1)
            }

            // 2 · Bottom panel (mobile) or the floating island (desktop): solid, under the free zone.
            const panel = page.getByTestId(viewport.mobile ? 'scene-panel' : 'scene-dock')
            const panelBox = await visibleBox(panel)
            expect((await background(panel)).colorAlpha).toBe(1)
            expect(panelBox.y).toBeGreaterThanOrEqual(zone.y + zone.height - 1)
            // The selected title (and on mobile the hint and the camera) sit in it;
            // on desktop the camera is the rail at the bottom end.
            const selected = page.getByTestId(viewport.mobile ? 'selected-title' : 'selected-title-desktop')
            const inside = viewport.mobile
                ? [selected, page.getByTestId('scene-hint'), panel.getByRole('button', { name: 'Naar Hier ben je' })]
                : [selected, page.getByTestId('scene-scrubber')]
            for (const element of inside) {
                const box = await visibleBox(element)
                expect(box.y).toBeGreaterThanOrEqual(panelBox.y)
                expect(box.y + box.height).toBeLessThanOrEqual(panelBox.y + panelBox.height + 1)
            }
            if (!viewport.mobile) await expect(page.getByTestId('scene-camera').getByRole('button', { name: 'Naar Hier ben je' })).toBeVisible()

            // 4 · The item the hunt put here (the Mind Stone, asked for with ?hunt=)
            // hides in the scene: a 3D gem with an invisible, labelled button over
            // it while it is in the free zone, reachable with the keyboard. The
            // label never says what it is.
            await expect(scene).toHaveAttribute('data-stones', 'mind_stone')
            await expect(scene).toHaveAttribute('data-hunt', 'mind_stone@scene_universe:scene')
            await expect(page.getByTestId('scene-band').getByTestId('collectible-mind_stone')).toHaveCount(0)
            const stone = await findSpot(page, 'collectible-mind_stone')
            await expectInZone(page, stone)
            await expect(stone).toHaveAccessibleName('Iets verstopts')
            let reached = false
            await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
            for (let i = 0; i < 40 && !reached; i++) {
                await page.keyboard.press('Tab')
                reached = await stone.evaluate(el => el === document.activeElement)
            }
            expect(reached, 'the stone button is in the tab order').toBe(true)
            await shot(page, 'timeline-default', viewport.width)
            await page.keyboard.press('Enter')
            await expect.poll(async () => JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:extras') ?? '{}')).found?.mind_stone?.count ?? 0).toBe(1)
            await expect(page.getByTestId('collectible-mind_stone')).toHaveCount(0)
            await expect(scene).not.toHaveAttribute('data-stones', /mind_stone/)
            expect(warnings).toEqual([])
        })

        test(`the focused poster sits at the free-zone centre in all nine layouts and while zooming at ${viewport.width}`, async ({ page }) => {
            test.setTimeout(150_000)
            await page.setViewportSize(viewport)
            await seed(page, { 'loregeek:hidden-extras': 'false' })
            await skipWithoutWebgl(page)
            const warnings = collectWarnings(page)
            const scene = page.getByTestId('timeline-3d')
            const measured: Record<string, FocusSample> = {}
            for (const shape of ['spiral', 'phase', 'galaxy', 'helix', 'grid', 'sphere', 'ring', 'zigzag', 'vortex']) {
                await page.evaluate((shape) => {
                    const stored = JSON.parse(localStorage.getItem('loregeek:3d-settings') ?? '{}')
                    localStorage.setItem('loregeek:3d-settings', JSON.stringify({ v: 3, ...stored, shape }))
                }, shape)
                await page.goto('/timeline')
                await expect(scene).toHaveAttribute('data-scene-layout', shape)
                measured[shape] = await expectFocusAtZoneCentre(page, shape)
                if (SCRATCHPAD && (shape === 'phase' || shape === 'grid')) {
                    await page.waitForTimeout(800)
                    await shot(page, `timeline-${shape}`, viewport.width)
                }
            }
            // "Naar Hier ben je" and prev/next fly to the same framing.
            await page.getByTestId(viewport.mobile ? 'focus-next' : 'focus-next-desktop').click()
            await page.waitForTimeout(1200)
            measured.next = await expectFocusAtZoneCentre(page, 'next')
            await page.getByRole('button', { name: 'Naar Hier ben je' }).click()
            await page.waitForTimeout(1200)
            measured.here = await expectFocusAtZoneCentre(page, 'here')
            // Zooming (Per titel) is a dolly towards the focused poster: it stays at the centre.
            for (const [step, direction] of [[1, 'in'], [2, 'in'], [3, 'in'], [1, 'out'], [2, 'out'], [3, 'out']] as const) {
                await zoomStep(page, direction, viewport.mobile)
                measured[`zoom-${direction}${step}`] = await expectFocusAtZoneCentre(page, `zoom ${direction} ${step}`)
            }
            test.info().annotations.push({ type: 'focus', description: JSON.stringify(measured) })
            console.log(`focus ${viewport.width}: ${JSON.stringify(measured)}`)
            expect(warnings).toEqual([])
        })
    }

    test('with layout drift on, the focused poster stays put', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 })
        // Drift comes with the Best graphics preset since 3D settings v3.
        await seed(page, { 'loregeek:3d-settings': JSON.stringify({ v: 3, graphics: 'best' }) })
        await skipWithoutWebgl(page)
        await page.goto('/timeline')
        await expect(page.getByTestId('timeline-3d')).toHaveAttribute('data-scene-layout', /.+/)
        await expectFocusAtZoneCentre(page, 'drift')
        const samples: FocusSample[] = []
        for (let i = 0; i < 16; i++) {
            samples.push(await focusSample(page))
            await page.waitForTimeout(200)
        }
        const spread = (values: number[]) => Math.max(...values) - Math.min(...values)
        console.log(`drift spread x ${spread(samples.map(s => s.x))}, y ${spread(samples.map(s => s.y))}`)
        // ±1.5% over 3 s.
        expect(spread(samples.map(s => s.x))).toBeLessThanOrEqual(0.03)
        expect(spread(samples.map(s => s.y))).toBeLessThanOrEqual(0.03)
        for (const sample of samples) expect(Math.max(Math.abs(sample.dx), Math.abs(sample.dy))).toBeLessThanOrEqual(0.04)
    })

    for (const viewport of VIEWPORTS) {
        test(`location screens (Werelden and Aarde retired): solid panels outside the free zone at ${viewport.width}`, async ({ page }) => {
            await page.setViewportSize(viewport)
            await seed(page)
            await skipWithoutWebgl(page)
            const warnings = collectWarnings(page)

            // A world: the place panel is solid and never reaches into the free zone.
            await page.goto('/location/titan?from=avengers-infinity-war')
            await expect(page.getByTestId('location-screen')).toHaveAttribute('data-scene', 'world')
            if (viewport.mobile) expect((await background(page.getByTestId('scene-band').filter({ visible: true }).first())).gradientTopAlpha).toBeGreaterThanOrEqual(0.85)
            const worldPanel = page.getByTestId('location-panel').filter({ visible: true })
            expect((await background(worldPanel)).colorAlpha).toBe(1)
            await page.waitForTimeout(2000)
            let zone = await freeZone(page)
            expect(intersects(await visibleBox(worldPanel), { ...zone, x: zone.x + 1, y: zone.y + 1, width: zone.width - 2, height: zone.height - 2 })).toBe(false)
            await shot(page, 'location-world', viewport.width)

            // A place on Earth: the globe on its pin, with the same solid panel.
            await page.goto('/location/new-york-sanctum?from=the-avengers')
            await expect(page.getByTestId('location-screen')).toHaveAttribute('data-scene', 'earth')
            const placePanel = page.getByTestId('location-panel').filter({ visible: true })
            expect((await background(placePanel)).colorAlpha).toBe(1)
            await page.waitForTimeout(2000)
            zone = await freeZone(page)
            expect(intersects(await visibleBox(placePanel), { ...zone, x: zone.x + 1, y: zone.y + 1, width: zone.width - 2, height: zone.height - 2 })).toBe(false)
            await shot(page, 'location-earth', viewport.width)
            expect(warnings).toEqual([])
        })
    }

    for (const viewport of VIEWPORTS) {
        test(`hunt on a location screen: a forced item peeks out from behind the world's rim at ${viewport.width}`, async ({ page }) => {
            await page.setViewportSize(viewport)
            await seed(page)
            await skipWithoutWebgl(page)
            const warnings = collectWarnings(page)

            // A world (scene_location): the forced item peeks out from behind the rim, its button only over the free zone.
            await page.goto(`/location/sakaar?from=thor-ragnarok&hunt=reality_stone:scene_location&stones=${STONES_AT_RIM}`)
            const screen = page.getByTestId('location-screen')
            await expect(screen).toHaveAttribute('data-scene', 'world')
            await expect(screen).toHaveAttribute('data-stones', 'reality_stone')
            await expect(screen).toHaveAttribute('data-hunt', 'reality_stone@scene_location:scene')
            await expect(page.locator('html')).toHaveAttribute('data-hunt', 'reality_stone@scene_location:scene')
            const reality = await findSpot(page, 'collectible-reality_stone')
            await expectInZone(page, reality)
            await reality.focus()
            await page.keyboard.press('Enter')
            await expect.poll(() => foundCount(page, 'reality_stone')).toBe(1)
            await expect(screen).not.toHaveAttribute('data-stones', /reality_stone/)
            await shot(page, 'location-hunt-world', viewport.width)

            // The globe is its own area: an item forced onto a world never shows on Earth, and the other way round.
            await page.goto(`/location/new-york-sanctum?from=the-avengers&hunt=power_stone:scene_location&stones=${STONES_BEFORE_GLOBE}`)
            await expect(screen).toHaveAttribute('data-scene', 'earth')
            await expect(screen).toHaveAttribute('data-stones', '')
            await page.goto(`/location/titan?from=avengers-infinity-war&hunt=soul_stone:scene_earth&stones=${STONES_AT_RIM}`)
            await expect(screen).toHaveAttribute('data-scene', 'world')
            await expect(screen).toHaveAttribute('data-stones', '')
            expect(warnings).toEqual([])
        })

        test(`hunt on a location screen: a forced item floats around the Earth globe at ${viewport.width}`, async ({ page }) => {
            await page.setViewportSize(viewport)
            await seed(page)
            await skipWithoutWebgl(page)
            const warnings = collectWarnings(page)
            await page.goto(`/location/earth?from=the-avengers&hunt=time_stone:scene_earth&stones=${STONES_AT_CAMERA_PITCH}`)
            const screen = page.getByTestId('location-screen')
            await expect(screen).toHaveAttribute('data-pin', 'none')
            await expect(screen).toHaveAttribute('data-stones', 'time_stone')
            await expect(screen).toHaveAttribute('data-hunt', 'time_stone@scene_earth:scene')
            if (viewport.mobile) {
                // On a phone the globe's centre sits behind the island and the tall place panel, and so does
                // the item: it gets no button there (never over the camera row), until the globe is tilted.
                await page.waitForTimeout(1500)
                await expect(page.getByTestId('collectible-time_stone')).toHaveCount(0)
                expect(warnings).toEqual([])
                return
            }
            const time = await findSpot(page, 'collectible-time_stone')
            await expectInZone(page, time)
            await time.focus()
            await page.keyboard.press('Enter')
            await expect.poll(() => foundCount(page, 'time_stone')).toBe(1)
            await expect(screen).not.toHaveAttribute('data-stones', /time_stone/)
            await shot(page, 'location-hunt-earth', viewport.width)
            expect(warnings).toEqual([])
        })
    }

    /**
     * Tries the six forced spots until his keyboard button is in view; returns
     * whether it was. The 3D bust stands deep in the background at the height
     * of the scene, so after a reset he is in view or a small turn away (no
     * tilting up, as for the sprite). Spots 2 and 4 lie behind the scene for
     * the reset camera and go first.
     */
    async function findWatcher(page: Page, variant: string): Promise<boolean> {
        const scene = page.getByTestId('timeline-3d')
        const button = page.getByRole('button', { name: 'Iemand kijkt mee' })
        for (const spot of [2, 4, 0, 1, 3, 5]) {
            await page.goto(`/timeline?watcher=1&watcherSpot=${spot}`)
            await expect(scene).toHaveAttribute('data-watcher', '3d')
            await expect(scene).toHaveAttribute('data-watcher-variant', variant, { timeout: 15_000 })
            await page.waitForTimeout(1200)
            // Reset is labelled "Reset" on mobile and "Camera resetten" (icon only) on desktop; zoom buttons are desktop only.
            await page.getByRole('button', { name: /^(Reset|Camera resetten)$/ }).filter({ visible: true }).click()
            await page.waitForTimeout(1800)
            const zoomOut = page.getByRole('button', { name: 'Uitzoomen' }).filter({ visible: true })
            if (await zoomOut.count()) {
                await zoomOut.click()
                await page.waitForTimeout(1200)
            }
            // Look around a little: first to one side, then back past the start to the other.
            for (const dx of [0, 40, 40, -120, -40]) {
                if (dx !== 0) await turnScene(page, dx)
                if (!(await button.isVisible())) continue
                await centreWatcher(page)
                if (await button.isVisible()) return true
            }
        }
        return false
    }

    for (const viewport of VIEWPORTS) {
        test(`The Watcher's 3D model spawns in the free zone and is found through his button at ${viewport.width}`, async ({ page }) => {
            test.setTimeout(120_000)
            await page.setViewportSize(viewport)
            await seed(page, { 'loregeek:3d-settings': JSON.stringify({ v: 3, graphics: 'standard' }) })
            await skipWithoutWebgl(page)
            const warnings = collectWarnings(page)
            const modelRequests: string[] = []
            page.on('request', (request) => {
                if (request.url().endsWith('/models/watcher/watcher.glb')) modelRequests.push(request.url())
            })
            expect(await findWatcher(page, 'model'), 'The Watcher button in view at one of the six spots').toBe(true)
            const button = page.getByRole('button', { name: 'Iemand kijkt mee' })
            const zone = await freeZone(page)
            const box = (await button.boundingBox())!
            const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
            expect(centre.x).toBeGreaterThanOrEqual(zone.x)
            expect(centre.x).toBeLessThanOrEqual(zone.x + zone.width)
            expect(centre.y).toBeGreaterThanOrEqual(zone.y)
            expect(centre.y).toBeLessThanOrEqual(zone.y + zone.height)
            await page.waitForTimeout(800)
            await shot(page, 'watcher-model', viewport.width)
            await button.focus()
            await page.keyboard.press('Enter')
            await expect(page.getByTestId('watcher-moment')).toBeVisible()
            expect(JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:extras') ?? '{}')).found.the_watcher.count).toBe(1)
            // Fetched only because he spawned in the 3D style (once per page load, not per frame).
            expect(modelRequests.length).toBeGreaterThan(0)
            expect(warnings).toEqual([])
        })
    }

    test('without the model file the primitive figure stands in and he is still found', async ({ page }) => {
        test.setTimeout(120_000)
        await page.setViewportSize({ width: 1280, height: 900 })
        await page.route('**/models/watcher/watcher.glb', route => route.abort())
        await seed(page, { 'loregeek:3d-settings': JSON.stringify({ v: 3, graphics: 'standard' }) })
        await skipWithoutWebgl(page)
        expect(await findWatcher(page, 'figure'), 'The Watcher button in view at one of the six spots').toBe(true)
        // Give a failed load time to settle: the figure stays.
        await page.waitForTimeout(1500)
        await expect(page.getByTestId('timeline-3d')).toHaveAttribute('data-watcher-variant', 'figure')
        await page.getByRole('button', { name: 'Iemand kijkt mee' }).click()
        await expect(page.getByTestId('watcher-moment')).toBeVisible()
    })

    test('Settings > Over credits the 3D model (CC BY 4.0)', async ({ page }) => {
        await seed(page)
        await page.goto('/settings')
        const credit = page.getByTestId('model-credit')
        await expect(credit).toContainText('3D-model van The Watcher')
        await expect(credit.getByRole('link', { name: /3D MODELS \(@3dworldz\)/ })).toHaveAttribute('href', 'https://sketchfab.com/3dworldz')
        await expect(credit.getByRole('link', { name: /CC BY 4\.0/ })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/')
        await expect(credit.getByRole('link', { name: /Watcher\(Textured\)\(Rigged\)/ })).toHaveAttribute('href', /sketchfab\.com\/3d-models\/watchertexturedrigged/)
    })

    test('the sprite style never loads the model', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 })
        await seed(page, { 'loregeek:3d-settings': JSON.stringify({ v: 3, graphics: 'fast' }) })
        await skipWithoutWebgl(page)
        const modelRequests: string[] = []
        page.on('request', (request) => {
            if (request.url().includes('/models/watcher/')) modelRequests.push(request.url())
        })
        await page.goto('/timeline?watcher=1&watcherSpot=0')
        await expect(page.getByTestId('timeline-3d')).toHaveAttribute('data-watcher-variant', 'sprite')
        await page.waitForTimeout(1500)
        expect(modelRequests).toEqual([])
    })
})

test.describe('hunt on the location screens without WebGL', () => {
    test('a forced item hides nowhere on the fallback page (no scene, no button)', async ({ page }) => {
        await page.addInitScript(() => {
            const original = HTMLCanvasElement.prototype.getContext
            HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string, ...rest: unknown[]) {
                if (/webgl/i.test(id)) return null
                return (original as (...args: unknown[]) => unknown).call(this, id, ...rest)
            } as typeof original
        })
        await seed(page)
        await page.goto(`/location/sakaar?from=thor-ragnarok&hunt=reality_stone:scene_location&stones=${STONES_AT_RIM}`)
        await expect(page.getByTestId('location-fallback')).toBeVisible()
        // Positive control first: the same force on a page area does show, so the force has been checked by now.
        await page.goto('/explore?hunt=reality_stone:explore')
        await expect(page.locator('html')).toHaveAttribute('data-hunt', 'reality_stone@explore:page_end')
        await page.goto(`/location/sakaar?from=thor-ragnarok&hunt=reality_stone:scene_location&stones=${STONES_AT_RIM}`)
        await expect(page.getByTestId('location-fallback')).toBeVisible()
        await expect(page.getByTestId('collectible-reality_stone')).toHaveCount(0)
        await expect(page.locator('html')).not.toHaveAttribute('data-hunt', /reality_stone/)
    })
})
