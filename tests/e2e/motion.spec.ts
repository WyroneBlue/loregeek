import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { expect, test } from './fixtures'
import { EMAIL, freshDevice, stubSupabase } from './supabaseStub'

/**
 * POLISH · BEWEGING (eP1yU): logic of the shared motion. Sheet close button
 * and drag-to-dismiss thresholds, toast in the top layer above an open sheet,
 * reduced motion (1 ms, open/close still work) and the exit fallback for
 * browsers that cannot keep a closed dialog in the top layer.
 *
 * With E2E_MOTION_DIR set, requestAnimationFrame samples (transform, opacity,
 * height per frame) are written there as JSON.
 */

const GALLERY = '/dev/components'
const MOTION_DIR = process.env.E2E_MOTION_DIR

type Probe = { name: string, selector: string, pseudo?: string, props: ('transform' | 'opacity' | 'height')[] }

/** Starts sampling every animation frame for `ms`; returns a function that resolves with the samples. */
async function startSampling(page: Page, probes: Probe[], ms: number) {
    await page.evaluate(({ probes, ms }) => {
        const w = window as unknown as { __motion: Record<string, unknown>[], __motionDone: Promise<void> }
        w.__motion = []
        w.__motionDone = new Promise<void>((resolve) => {
            const start = performance.now()
            const tick = () => {
                const t = performance.now() - start
                const row: Record<string, unknown> = { t: Math.round(t * 10) / 10 }
                for (const probe of probes) {
                    const el = document.querySelector(probe.selector)
                    if (!el) {
                        row[probe.name] = null
                        continue
                    }
                    const style = getComputedStyle(el, probe.pseudo ?? null)
                    for (const prop of probe.props) {
                        row[`${probe.name}.${prop}`] = prop === 'height' ? Math.round(el.getBoundingClientRect().height * 10) / 10 : style[prop]
                    }
                }
                w.__motion.push(row)
                if (t < ms) requestAnimationFrame(tick)
                else resolve()
            }
            requestAnimationFrame(tick)
        })
    }, { probes, ms })
    return async (name: string) => {
        const samples = await page.evaluate(async () => {
            const w = window as unknown as { __motion: Record<string, unknown>[], __motionDone: Promise<void> }
            await w.__motionDone
            return w.__motion
        })
        if (MOTION_DIR) writeFileSync(join(MOTION_DIR, `${name}.json`), JSON.stringify(samples, null, 1))
        return samples
    }
}

const SHEET_PROBES: Probe[] = [
    { name: 'panel', selector: '[data-testid="gallery-sheet"] .lg-sheet-panel', props: ['transform', 'height'] },
    { name: 'scrim', selector: '[data-testid="gallery-sheet"]', pseudo: '::backdrop', props: ['opacity'] },
]

async function openGallery(page: Page) {
    await page.goto(GALLERY)
    await expect(page.getByTestId('component-gallery')).toBeVisible()
}

async function openGallerySheet(page: Page) {
    await page.getByTestId('open-sheet').click()
    const sheet = page.getByTestId('gallery-sheet')
    await expect(sheet).toBeVisible()
    // Let the 300 ms enter finish before measuring anything else.
    await expect.poll(() => sheet.evaluate(el => el.querySelector('.lg-sheet-panel')!.getAnimations().length)).toBe(0)
    return sheet
}

/** Drags the sheet grip down by `distance` px in `steps` mouse moves, `stepMs` apart. */
async function dragGrip(page: Page, distance: number, steps: number, stepMs: number) {
    const grip = await page.getByTestId('gallery-sheet').getByTestId('sheet-grip').boundingBox()
    if (!grip) throw new Error('no grip')
    const x = grip.x + grip.width / 2
    const y = grip.y + grip.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (let i = 1; i <= steps; i++) {
        await page.mouse.move(x, y + (distance * i) / steps)
        if (stepMs) await page.waitForTimeout(stepMs)
    }
    await page.mouse.up()
}

const translateY = (transform: unknown) => {
    const match = /matrix\(([^)]+)\)/.exec(String(transform))
    return match ? Number(match[1]!.split(',')[5]) : 0
}

test.describe('sheet motion 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('every sheet has the round close button, also with a custom header', async ({ page }) => {
        await openGallery(page)
        await page.getByTestId('open-sheet').click()
        const close = page.getByTestId('gallery-sheet').getByTestId('sheet-close')
        await expect(close).toBeVisible()
        await expect(close).toHaveAttribute('aria-label', 'Close')
        const box = await close.boundingBox()
        expect(Math.round(box!.width)).toBe(40)
        await close.click()
        await expect(page.locator('dialog[open]')).toHaveCount(0)

        // Filter sheet (title in the header slot) and the trailer sheet (rebuilt on the shared sheet).
        await page.goto('/timeline')
        await page.getByTestId('filter-open').click()
        const filter = page.locator('dialog[data-sheet][open]')
        await expect(filter.getByRole('heading', { level: 2 })).toHaveText('Filter')
        await expect(filter.getByTestId('sheet-close')).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(page.locator('dialog[open]')).toHaveCount(0)

        await page.route('**/api/tmdb/*/videos**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ videos: [] }) }))
        await page.goto('/title/thor')
        await page.locator('[data-testid="open-trailer"]:visible').first().click()
        const trailer = page.getByTestId('trailer-sheet')
        await expect(trailer).toBeVisible()
        await expect(trailer).toHaveAttribute('data-sheet', '')
        await expect(trailer.getByTestId('sheet-close')).toBeVisible()
    })

    test('opens with a 300 ms slide and closes with a 250 ms slide', async ({ page }) => {
        await openGallery(page)
        const sampleOpen = await startSampling(page, SHEET_PROBES, 450)
        await page.getByTestId('open-sheet').click()
        const opening = await sampleOpen('sheet-open')
        const startY = Math.max(...opening.map(row => translateY(row['panel.transform'])))
        expect(startY, 'starts below its resting place').toBeGreaterThan(100)
        expect(translateY(opening.at(-1)!['panel.transform'])).toBe(0)

        const sampleClose = await startSampling(page, SHEET_PROBES, 400)
        await page.keyboard.press('Escape')
        const closing = await sampleClose('sheet-close')
        const moving = closing.filter(row => translateY(row['panel.transform']) > 1)
        expect(moving.length, 'animates out over several frames').toBeGreaterThan(3)
        await expect(page.locator('dialog[open]')).toHaveCount(0)
    })

    test('drag-to-dismiss closes past 25 % or on a flick, and springs back otherwise', async ({ page }) => {
        await openGallery(page)
        const sheet = await openGallerySheet(page)
        const height = await sheet.evaluate(el => el.querySelector('.lg-sheet-panel')!.getBoundingClientRect().height)

        // Slow drag to 15 %: below the threshold, springs back and stays open.
        const sampleBack = await startSampling(page, SHEET_PROBES, 1400)
        await dragGrip(page, height * 0.15, 12, 25)
        const back = await sampleBack('drag-spring-back')
        expect(Math.max(...back.map(row => translateY(row['panel.transform'])))).toBeGreaterThan(height * 0.1)
        await expect.poll(() => sheet.evaluate(el => getComputedStyle(el.querySelector('.lg-sheet-panel')!).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/)
        await expect(sheet).toHaveAttribute('open', '')
        await expect(sheet).not.toHaveAttribute('data-dragging')

        // Slow drag to 35 %: past the threshold, closes.
        const sampleClose = await startSampling(page, SHEET_PROBES, 1400)
        await dragGrip(page, height * 0.35, 14, 25)
        await sampleClose('drag-close')
        await expect(page.locator('dialog[open]')).toHaveCount(0)

        // Short fast flick (about 40 px in a few ms): closes too.
        await openGallerySheet(page)
        await dragGrip(page, 40, 4, 0)
        await expect(page.locator('dialog[open]')).toHaveCount(0)
    })

    test('the toast shows in the top layer above an open sheet, over its footer', async ({ page }) => {
        await openGallery(page)
        await openGallerySheet(page)
        const sample = await startSampling(page, [{ name: 'toast', selector: '[data-testid="toast"]', props: ['transform', 'opacity'] }], 450)
        await page.getByTestId('sheet-show-toast').click()
        await sample('toast-over-sheet')
        const region = page.locator('[data-toast-region]')
        await expect(region.getByTestId('toast')).toBeVisible()
        expect(await region.evaluate(el => el.matches(':popover-open'))).toBe(true)
        const toastBox = await region.getByTestId('toast').boundingBox()
        const footerBox = await page.locator('dialog[open] [data-sheet-footer]').boundingBox()
        expect(toastBox!.y + toastBox!.height).toBeLessThanOrEqual(footerBox!.y + 1)
    })

    test('list rows grow in from an empty, mounted container and collapse out', async ({ page }) => {
        await openGallery(page)
        await expect(page.getByTestId('list-empty')).toBeVisible()
        await expect(page.getByTestId('list-demo')).toBeAttached()
        const probes: Probe[] = [{ name: 'row', selector: '[data-testid="list-row"]', props: ['height', 'opacity'] }]
        const sampleIn = await startSampling(page, probes, 400)
        await page.getByTestId('list-add').click()
        const rowIn = await sampleIn('list-insert')
        const heights = rowIn.map(row => row['row.height']).filter((h): h is number => typeof h === 'number')
        expect(heights[0]!, 'starts collapsed').toBeLessThan(20)
        expect(heights.at(-1)!).toBeGreaterThanOrEqual(44)
        await expect(page.getByTestId('list-empty')).toHaveCount(0)

        const sampleOut = await startSampling(page, probes, 350)
        await page.getByTestId('list-remove').click()
        await sampleOut('list-remove')
        await expect(page.getByTestId('list-row')).toHaveCount(0)
        await expect(page.getByTestId('list-empty')).toBeVisible()
    })
})

test.describe('reduced motion 390', () => {
    test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })

    test('durations drop to 1 ms and the sheet still opens, closes and returns focus', async ({ page }) => {
        await openGallery(page)
        expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--lg-dur-sheet-in').trim())).toBe('1ms')
        const opener = page.getByTestId('open-sheet')
        const sample = await startSampling(page, SHEET_PROBES, 200)
        await opener.click()
        await expect(page.getByTestId('gallery-sheet')).toBeVisible()
        const rows = await sample('reduced-motion-open')
        const visible = rows.filter(row => row['panel.transform'])
        expect(visible.filter(row => translateY(row['panel.transform']) > 1).length, 'no frames of travel').toBeLessThanOrEqual(1)
        await page.keyboard.press('Escape')
        await expect(page.locator('dialog[open]')).toHaveCount(0)
        await expect(opener).toBeFocused()
    })
})

test.describe('exit fallback without top-layer transitions', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('closes after the exit keyframes when overlay transitions are unsupported', async ({ page }) => {
        await page.addInitScript(() => {
            const supports = CSS.supports.bind(CSS)
            CSS.supports = ((...args: [string, string?]) => (args[0] === 'overlay' ? false : supports(...(args as [string])))) as typeof CSS.supports
        })
        await openGallery(page)
        const sheet = await openGallerySheet(page)
        await page.keyboard.press('Escape')
        await expect(sheet).toHaveAttribute('data-closing', '')
        await expect(page.locator('dialog[open]')).toHaveCount(0)
        await expect(page.getByTestId('open-sheet')).toBeFocused()
    })
})

test.describe('desktop 1280', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('dialog fades and scales 0.95 → 1 in place', async ({ page }) => {
        await openGallery(page)
        const dialogProbes: Probe[] = [
            { name: 'panel', selector: '[data-testid="gallery-dialog"] .lg-dialog-panel', props: ['transform', 'opacity'] },
            { name: 'scrim', selector: '[data-testid="gallery-dialog"]', pseudo: '::backdrop', props: ['opacity'] },
        ]
        const sampleOpen = await startSampling(page, dialogProbes, 300)
        await page.getByTestId('open-dialog').click()
        const opening = await sampleOpen('dialog-open')
        const first = opening.find(row => row['panel.opacity'] !== undefined && row['panel.opacity'] !== null)
        expect(Number(first!['panel.opacity'])).toBeLessThan(1)
        expect(String(opening.at(-1)!['panel.transform'])).toMatch(/none|matrix\(1, 0, 0, 1, 0, 0\)/)
        const sampleClose = await startSampling(page, dialogProbes, 300)
        await page.keyboard.press('Escape')
        await sampleClose('dialog-close')
        await expect(page.locator('dialog[open]')).toHaveCount(0)
    })

    test('notifications dropdown grows from the bell and closes on an outside press', async ({ page }) => {
        // Signed in, so the bell opens the dropdown.
        await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }) })
        await stubSupabase(page, { username: 'sam_kijkt' })
        const now = Date.now()
        const notifications = [1, 2].map(id => ({ id, type: 'level_up', data: { level: id + 1, previous_level: id }, read: false, created_at: new Date(now - id * 3_600_000).toISOString(), title: null }))
        await page.route(`${SUPABASE_STUB_URL}/rest/v1/notifications**`, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(notifications) }))
        await page.goto('/login?redirect=%2Fprofile')
        await page.getByLabel('Email address').fill(EMAIL)
        await page.getByLabel('Password', { exact: true }).fill('right-password')
        await page.getByTestId('login-submit').click()
        await expect(page).toHaveURL(/\/profile$/)
        const menuProbes: Probe[] = [{ name: 'menu', selector: '[data-testid="notifications-menu"]', props: ['transform', 'opacity'] }]
        const bell = page.getByTestId('notifications-bell')
        await expect(bell).toBeVisible()
        await page.waitForTimeout(400)
        const sampleMenu = await startSampling(page, menuProbes, 450)
        await bell.click()
        await sampleMenu('dropdown-open')
        await expect(page.getByTestId('notifications-menu')).toBeVisible()
        expect(await page.getByTestId('notifications-menu').evaluate(el => getComputedStyle(el).transformOrigin)).toMatch(/^\d+(\.\d+)?px 0px$/)
        await page.waitForTimeout(300)
        const sampleMenuClose = await startSampling(page, menuProbes, 250)
        await page.mouse.click(40, 600)
        await sampleMenuClose('dropdown-close')
        await expect(page.getByTestId('notifications-menu')).toBeHidden()
    })
})

test.describe('screen transitions 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    const VT_PROBES: Probe[] = [
        { name: 'old', selector: 'html', pseudo: '::view-transition-old(root)', props: ['transform', 'opacity'] },
        { name: 'new', selector: 'html', pseudo: '::view-transition-new(root)', props: ['transform', 'opacity'] },
    ]

    test('tab switch crossfades; going deeper pushes and back pops', async ({ page }) => {
        await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: { 'iron-man': { status: 'watched', at: '2026-11-26T00:00:00.000Z' } }, ticks: 1 }) })
        await page.goto('/profile')
        await expect(page.locator('[data-nav="bottom"]')).toBeVisible()
        const hasApi = await page.evaluate(() => typeof document.startViewTransition === 'function')
        test.skip(!hasApi, 'View Transitions API not available')

        const sampleTab = await startSampling(page, VT_PROBES, 700)
        await page.locator('[data-nav="bottom"] a[href="/timeline"]').click()
        const tab = await sampleTab('vt-tab')
        await expect(page).toHaveURL(/\/timeline$/)
        expect(await page.evaluate(() => document.documentElement.dataset.vt)).toBe('tab')
        const fading = tab.filter(row => Number(row['new.opacity']) > 0 && Number(row['new.opacity']) < 1)
        expect(fading.length, 'crossfade frames').toBeGreaterThan(0)

        await expect(page.getByTestId('timeline-list')).toBeVisible()
        await page.waitForTimeout(400)
        const samplePush = await startSampling(page, VT_PROBES, 900)
        await page.locator('[data-testid="title-row"][data-slug="iron-man"] a').first().click()
        await samplePush('vt-push')
        await expect(page).toHaveURL(/\/title\/iron-man$/)
        expect(await page.evaluate(() => document.documentElement.dataset.vt)).toBe('push')

        await page.waitForTimeout(400)
        const samplePop = await startSampling(page, VT_PROBES, 900)
        await page.goBack()
        await samplePop('vt-pop')
        await expect(page).toHaveURL(/\/timeline$/)
        expect(await page.evaluate(() => document.documentElement.dataset.vt)).toBe('pop')
    })
})

test.describe('poster morph between timeline and title page', () => {
    /** Watches every frame for `ms` whether the poster morph animates; resolves with the number of frames it did. */
    async function watchMorph(page: Page, ms: number): Promise<() => Promise<number>> {
        await page.evaluate((ms) => {
            const w = window as unknown as { __morph: Promise<number> }
            w.__morph = new Promise<number>((resolve) => {
                const start = performance.now()
                let frames = 0
                const tick = () => {
                    if (document.getAnimations().some(a => (a.effect as KeyframeEffect | null)?.pseudoElement === '::view-transition-group(title-poster)')) frames += 1
                    if (performance.now() - start < ms) requestAnimationFrame(tick)
                    else resolve(frames)
                }
                requestAnimationFrame(tick)
            })
        }, ms)
        return () => page.evaluate(() => (window as unknown as { __morph: Promise<number> }).__morph)
    }

    for (const width of [390, 1280]) {
        test(`row poster morphs into the title page and back at ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 })
            await freshDevice(page, { 'loregeek:timeline-view': '"list"' })
            await page.goto('/timeline')
            await expect(page.getByTestId('timeline-list')).toBeVisible()
            const hasApi = await page.evaluate(() => typeof document.startViewTransition === 'function')
            test.skip(!hasApi, 'View Transitions API not available')
            await page.waitForTimeout(400)

            const forward = await watchMorph(page, 800)
            await page.locator('[data-testid="title-row"][data-slug="iron-man"] a').first().click()
            expect(await forward(), 'morph frames timeline -> title').toBeGreaterThan(0)
            await expect(page).toHaveURL(/\/title\/iron-man$/)

            await page.waitForTimeout(400)
            const back = await watchMorph(page, 800)
            await page.goBack()
            expect(await back(), 'morph frames title -> timeline').toBeGreaterThan(0)
            await expect(page).toHaveURL(/\/timeline$/)

            // The name is only set while morphing: never two posters with the same name.
            await page.waitForTimeout(500)
            const named = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[style*="view-transition-name"]')].length)
            expect(named).toBe(0)
        })
    }
})
