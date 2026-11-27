import { copyFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Phase 12: calendar sheet (.ics), share card (canvas PNG), PWA manifest,
 * offline reload through the service worker and the install card.
 * The clock is fixed to 26 November 2026 (Doomsday is upcoming, 18 December).
 * Set E2E_SCREENSHOT_DIR to also write the phase12-*.png screenshots.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const TODAY = new Date('2026-11-26T12:00:00')
const NL = { 'lorely:settings': JSON.stringify({ language: 'nl' }) }

type Seed = Record<string, 'watched' | 'queued' | 'skipped'>
const THREE_WATCHED: Seed = { 'iron-man': 'watched', 'the-incredible-hulk': 'watched', 'iron-man-2': 'watched' }

async function seed(page: Page, entries: Seed, extra: Record<string, string> = {}) {
    await page.clock.setFixedTime(TODAY)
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

/** A real image (the app icon) stands in for every poster. */
const POSTER_PNG = readFileSync(join(import.meta.dirname, '../../public/icon-192.png'))

async function stubPosters(page: Page): Promise<string[]> {
    const requested: string[] = []
    // Screenshot runs load the real fonts (the shared fixture blocks them).
    if (SCRATCHPAD) await page.route('**/*.woff2', route => route.continue())
    await page.route('**/api/poster/**', (route) => {
        requested.push(new URL(route.request().url()).pathname)
        return route.fulfill({ status: 200, contentType: 'image/png', body: POSTER_PNG })
    })
    return requested
}

function pngSize(buffer: Buffer) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

test.describe('calendar sheet', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('opens on an upcoming title and downloads a correct .ics', async ({ page }) => {
        await seed(page, THREE_WATCHED, NL)
        await page.goto('/title/avengers-doomsday')
        await page.getByTestId('calendar-open').click()

        const sheet = page.locator('dialog[open]')
        await expect(sheet).toBeVisible()
        await expect(sheet.getByTestId('calendar-event-title')).toHaveText('Avengers: Doomsday')
        await expect(sheet).toContainText('vrijdag 18 december 2026 · hele dag')
        await expect(sheet).toContainText('Met herinnering 1 dag van tevoren via Apple Agenda of het bestand')
        await expect(sheet.getByTestId('calendar-google')).toHaveAttribute('href', /calendar\.google\.com\/calendar\/render\?.*dates=20261218%2F20261219/)
        await expect(sheet.getByTestId('calendar-outlook')).toHaveAttribute('href', /outlook\.live\.com\/calendar\/0\/deeplink\/compose\?.*startdt=2026-12-18/)
        if (SCRATCHPAD) await page.screenshot({ path: join(SCRATCHPAD, 'phase12-calendar-sheet.png') })

        const downloadPromise = page.waitForEvent('download')
        await sheet.getByTestId('calendar-ics').click()
        const download = await downloadPromise
        expect(download.suggestedFilename()).toBe('avengers-doomsday.ics')
        const text = readFileSync(await download.path(), 'utf8')
        expect(text).toContain('BEGIN:VCALENDAR\r\n')
        expect(text).toContain('DTSTART;VALUE=DATE:20261218\r\n')
        expect(text).toContain('DTEND;VALUE=DATE:20261219\r\n')
        expect(text).toContain('SUMMARY:Avengers: Doomsday\r\n')
        expect(text).toContain('TRIGGER:-P1D\r\n')
        expect(text).toContain('UID:avengers-doomsday-2026-12-18@loregeek.com\r\n')
        expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true)
    })

    test('released titles have no calendar button', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await page.goto('/title/thor')
        await expect(page.getByTestId('title-heading')).toHaveText('Thor')
        await expect(page.getByTestId('calendar-open')).toHaveCount(0)
    })
})

test.describe('share card', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('renders a 1080x1920 story and a 1080x1080 square with watched titles only', async ({ page }) => {
        await seed(page, THREE_WATCHED, NL)
        const requested = await stubPosters(page)
        await page.goto('/profile')
        await page.getByTestId('profile-share').click()

        const sheet = page.locator('dialog[open]')
        await expect(sheet.getByTestId('share-preview-image')).toBeVisible()
        await expect(sheet).toContainText('Toont alleen titels die jij al zag')
        await expect(sheet.getByTestId('share-preview-image')).toHaveAttribute('data-format', 'story')

        const storyDownload = page.waitForEvent('download')
        await sheet.getByTestId('share-action').click()
        const story = await storyDownload
        expect(story.suggestedFilename()).toBe('loregeek-progress-story.png')
        const storyPath = await story.path()
        expect(pngSize(readFileSync(storyPath))).toEqual({ width: 1080, height: 1920 })
        if (SCRATCHPAD) copyFileSync(storyPath, join(SCRATCHPAD, 'phase12-share-story.png'))

        // Only the three watched posters were requested; never an unwatched one.
        expect(new Set(requested).size).toBe(3)
        expect(requested.every(path => /^\/api\/poster\/w\d+\/[A-Za-z0-9]+\.jpg$/.test(path))).toBe(true)

        // Square.
        await page.getByTestId('profile-share').click()
        const reopened = page.locator('dialog[open]')
        await reopened.getByRole('radio', { name: 'Vierkant' }).click()
        await expect(reopened.getByTestId('share-preview-image')).toHaveAttribute('data-format', 'square')
        if (SCRATCHPAD) await page.screenshot({ path: join(SCRATCHPAD, 'phase12-share-sheet.png') })
        const squareDownload = page.waitForEvent('download')
        await reopened.getByTestId('share-action').click()
        const square = await squareDownload
        const squarePath = await square.path()
        expect(pngSize(readFileSync(squarePath))).toEqual({ width: 1080, height: 1080 })
        if (SCRATCHPAD) copyFileSync(squarePath, join(SCRATCHPAD, 'phase12-share-square.png'))
    })

    test('uses the Web Share API with the PNG file when the browser supports it', async ({ page }) => {
        await seed(page, THREE_WATCHED)
        await stubPosters(page)
        await page.addInitScript(() => {
            const shared: { name: string, type: string, size: number }[] = []
            ;(window as unknown as { __shared: typeof shared }).__shared = shared
            Object.defineProperty(navigator, 'canShare', { value: (data: ShareData) => !!data.files?.length, configurable: true })
            Object.defineProperty(navigator, 'share', {
                value: async (data: ShareData) => {
                    for (const file of data.files ?? []) shared.push({ name: file.name, type: file.type, size: file.size })
                },
                configurable: true,
            })
        })
        await page.goto('/profile')
        await page.getByTestId('profile-share').click()
        const sheet = page.locator('dialog[open]')
        await expect(sheet.getByTestId('share-preview-image')).toBeVisible()
        await sheet.getByTestId('share-action').click()
        await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length)).toBe(1)
        const shared = await page.evaluate(() => (window as unknown as { __shared: { name: string, type: string, size: number }[] }).__shared[0]!)
        expect(shared.type).toBe('image/png')
        expect(shared.name).toBe('loregeek-progress-story.png')
        expect(shared.size).toBeGreaterThan(1000)
    })

    test('a finished Phase 1 is shared as a phase card with the badge name', async ({ page }) => {
        // Phase 1 of Hoofdverhaal: the six films plus the extended one-shot The Consultant (catalogue update).
        const phase1: Seed = Object.fromEntries(
            ['iron-man', 'the-incredible-hulk', 'iron-man-2', 'thor', 'captain-america-the-first-avenger', 'one-shot-the-consultant', 'the-avengers'].map(slug => [slug, 'watched' as const]),
        )
        await seed(page, phase1, NL)
        await stubPosters(page)
        await page.goto('/profile')
        await page.getByTestId('profile-share').click()
        const sheet = page.locator('dialog[open]')
        await expect(sheet.getByTestId('share-preview-image')).toBeVisible()
        const download = page.waitForEvent('download')
        await sheet.getByTestId('share-action').click()
        expect((await download).suggestedFilename()).toBe('loregeek-phase-1-story.png')
    })
})

test.describe('PWA', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('serves a manifest with the Loregeek fields and icons', async ({ page, request }) => {
        await page.goto('/')
        const href = await page.locator('link[rel="manifest"]').getAttribute('href')
        expect(href).toBeTruthy()
        const response = await request.get(href!)
        expect(response.ok()).toBe(true)
        const manifest = await response.json()
        expect(manifest).toMatchObject({
            name: 'Loregeek',
            short_name: 'Loregeek',
            theme_color: '#070A12',
            background_color: '#070A12',
            display: 'standalone',
            orientation: 'any',
            start_url: '/',
        })
        const purposes = manifest.icons.map((icon: { sizes: string, purpose: string }) => `${icon.sizes}:${icon.purpose}`)
        expect(purposes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '192x192:maskable', '512x512:maskable']))
        for (const icon of manifest.icons as { src: string }[]) {
            expect((await request.get(icon.src)).ok()).toBe(true)
        }
        expect((await request.get('/apple-touch-icon.png')).ok()).toBe(true)
        expect((await request.get('/favicon.ico')).ok()).toBe(true)
    })

    test.describe('offline', () => {
        test.use({ serviceWorkers: 'allow' })

        test('the timeline still renders after an offline reload', async ({ page, context }) => {
            await seed(page, THREE_WATCHED)
            await page.goto('/timeline')
            await expect(page.getByTestId('timeline-list')).toBeVisible()

            // Wait until the service worker is active and has precached the shell.
            await page.evaluate(async () => {
                const registration = await navigator.serviceWorker.ready
                if (!registration.active) throw new Error('No active service worker')
            })
            await expect.poll(() => page.evaluate(async () => (await caches.keys()).length), { timeout: 20_000 }).toBeGreaterThan(0)
            await page.reload()
            await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

            await context.setOffline(true)
            await page.reload()
            await expect(page.getByTestId('timeline-list')).toBeVisible()
            await expect(page.getByTestId('offline-banner')).toBeVisible()
            await expect(page.getByText('Iron Man', { exact: true }).first()).toBeVisible()
            await context.setOffline(false)
        })
    })

    test.describe('install card', () => {
        const fireInstallEvent = (page: Page) => page.evaluate(() => {
            const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>, userChoice: Promise<{ outcome: string }> }
            event.prompt = async () => {}
            event.userChoice = Promise.resolve({ outcome: 'accepted' })
            window.dispatchEvent(event)
        })

        test('shows on a browser that can install, and can be dismissed for good', async ({ page }) => {
            await seed(page, THREE_WATCHED, NL)
            await page.goto('/')
            await expect(page.getByTestId('home')).toBeVisible()
            await expect(page.getByTestId('install-card')).toHaveCount(0)
            await fireInstallEvent(page)
            const card = page.getByTestId('install-card')
            await expect(card).toBeVisible()
            await expect(card).toContainText('Zet Loregeek op je beginscherm')
            await expect(card).toContainText('Werkt dan ook offline')
            for (const id of ['install-action', 'install-dismiss']) {
                const box = await page.getByTestId(id).boundingBox()
                expect(box!.width).toBeGreaterThanOrEqual(43.5)
                expect(box!.height).toBeGreaterThanOrEqual(43.5)
            }
            if (SCRATCHPAD) await page.screenshot({ path: join(SCRATCHPAD, 'phase12-install-card.png') })

            await page.getByTestId('install-dismiss').click()
            await expect(card).toHaveCount(0)
            await page.reload()
            await fireInstallEvent(page)
            await expect(page.getByTestId('home')).toBeVisible()
            await expect(page.getByTestId('install-card')).toHaveCount(0)
        })

        test('is hidden in standalone mode even when the browser offers an install', async ({ page }) => {
            await seed(page, THREE_WATCHED)
            await page.addInitScript(() => {
                const original = window.matchMedia.bind(window)
                window.matchMedia = (query: string) => {
                    const list = original(query)
                    if (!query.includes('display-mode: standalone')) return list
                    return new Proxy(list, {
                        get: (target, key) => {
                            if (key === 'matches') return true
                            const value = Reflect.get(target, key) as unknown
                            return typeof value === 'function' ? value.bind(target) : value
                        },
                    })
                }
            })
            await page.goto('/')
            await expect(page.getByTestId('home')).toBeVisible()
            await fireInstallEvent(page)
            await page.waitForTimeout(300)
            await expect(page.getByTestId('install-card')).toHaveCount(0)
        })

        test('iOS shows the manual steps', async ({ browser }) => {
            const context = await browser.newContext({
                viewport: { width: 390, height: 844 },
                userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
                serviceWorkers: 'block',
            })
            const page = await context.newPage()
            await page.route('**/*', (route) => {
                const url = new URL(route.request().url())
                if (url.hostname.includes('supabase')) return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
                if (url.hostname !== '127.0.0.1') return route.abort()
                return route.continue()
            })
            await seed(page, THREE_WATCHED, NL)
            await page.goto('/')
            const card = page.getByTestId('install-card')
            await expect(card).toBeVisible()
            await page.getByTestId('install-action').click()
            await expect(page.locator('dialog[open]')).toContainText('Zet op beginscherm')
            await context.close()
        })
    })
})
