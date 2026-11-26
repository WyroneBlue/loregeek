import type { Page } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { expect, test } from './fixtures'

/**
 * Phase 13: "Spoilers op je telefoon" (SpoilerGuard) and the native bridges.
 *
 * - Plain web: no SpoilerGuard UI anywhere (settings note only, no title row,
 *   no onboarding switch; /settings/phone-protection goes back to /settings).
 * - Android is simulated with window.__LOREGEEK_NATIVE_STUB__ (honoured only by
 *   E2E builds): the web plugin implementations return the stubbed status and
 *   record every call, so the three frames render and the sync is visible.
 * The clock is fixed to 26 November 2026 (Doomsday comes out 18 December).
 * Set E2E_SCREENSHOT_DIR to write phase13-<state>-390.png.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const TODAY = new Date('2026-11-26T12:00:00')

interface StubStatus {
    installed: boolean
    supported: boolean
    serviceEnabled: boolean
    authorized: boolean
    version: string | null
    protocolVersion: number | null
}

const NOT_INSTALLED: StubStatus = { installed: false, supported: false, serviceEnabled: false, authorized: false, version: null, protocolVersion: null }
const ACTIVE: StubStatus = { installed: true, supported: true, serviceEnabled: true, authorized: true, version: '1.1', protocolVersion: 1 }
const SERVICE_OFF: StubStatus = { ...ACTIVE, serviceEnabled: false }

interface Setup {
    android?: StubStatus
    storage?: Record<string, string>
    downloadUrl?: string
}

async function setup(page: Page, { android, storage = {}, downloadUrl = '' }: Setup = {}) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.setFixedTime(TODAY)
    if (SCRATCHPAD) await page.route('**/*.woff2', route => route.continue())
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/app_config**`, route => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(downloadUrl ? [{ value: downloadUrl }] : []),
    }))
    await page.addInitScript(({ android, storage }) => {
        if (android) window.__LOREGEEK_NATIVE_STUB__ = { platform: 'android', spoilerGuard: android, calls: [] }
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        localStorage.setItem('loregeek:locale', JSON.stringify('nl'))
        localStorage.setItem('loregeek:onboarding', JSON.stringify({ step: 5, completed: true }))
        for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value)
    }, { android: android ?? null, storage })
}

async function shot(page: Page, state: string) {
    if (!SCRATCHPAD) return
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `${SCRATCHPAD}/phase13-${state}-390.png` })
}

function calls(page: Page, method: string) {
    return page.evaluate(m => (window.__LOREGEEK_NATIVE_STUB__?.calls ?? []).filter(call => call.method === m), method)
}

const AUTO_ON = { 'loregeek:phone-protection': JSON.stringify({ autoReleases: true, stopOnWatched: true, blocked: {}, excluded: [] }) }

test.describe('plain web', () => {
    test('shows no SpoilerGuard UI', async ({ page }) => {
        await setup(page)
        await page.goto('/settings')
        await expect(page.getByTestId('settings-page')).toBeVisible()
        await expect(page.getByText('Spoilers in andere apps blokkeren kan alleen op Android.', { exact: false })).toBeVisible()
        await expect(page.getByTestId('settings-phone-protection')).toHaveCount(0)

        await page.goto('/title/avengers-doomsday')
        await expect(page.getByTestId('title-page')).toBeVisible()
        await expect(page.getByTestId('phone-protection-row')).toHaveCount(0)

        await page.goto('/settings/phone-protection')
        await expect(page).toHaveURL(/\/settings$/)
        await expect(page.getByTestId('phone-protection-page')).toHaveCount(0)

        await page.goto('/onboarding?step=4')
        await expect(page.getByTestId('onboarding-step-4')).toBeVisible()
        await expect(page.getByTestId('onboarding-spoilerguard')).toHaveCount(0)
    })
})

test.describe('android (stubbed plugin)', () => {
    test('not installed: install steps, "Nog niet openbaar beschikbaar" without a download URL', async ({ page }) => {
        await setup(page, { android: NOT_INSTALLED })
        await page.goto('/settings/phone-protection')
        const screen = page.getByTestId('phone-protection-page')
        await expect(screen).toHaveAttribute('data-state', 'not-installed')
        await expect(page.getByRole('heading', { name: 'Installeer eerst SpoilerGuard' })).toBeVisible()
        await expect(page.getByText('Zet de toegankelijkheidsdienst aan (de app legt uit waarom)')).toBeVisible()
        await expect(page.getByTestId('phone-not-public')).toHaveText('Nog niet openbaar beschikbaar')
        await expect(page.getByTestId('phone-download')).toHaveCount(0)
        await shot(page, 'not-installed')
    })

    test('not installed with a download URL: one primary download link', async ({ page }) => {
        await setup(page, { android: NOT_INSTALLED, downloadUrl: 'https://example.com/spoilerguard.apk' })
        await page.goto('/settings/phone-protection')
        await expect(page.getByTestId('phone-download')).toHaveAttribute('href', 'https://example.com/spoilerguard.apk')
        await expect(page.getByTestId('phone-not-public')).toHaveCount(0)
    })

    test('service off: paused titles and "Aanzetten in SpoilerGuard"', async ({ page }) => {
        await setup(page, { android: SERVICE_OFF, storage: AUTO_ON })
        await page.goto('/settings/phone-protection')
        await expect(page.getByTestId('phone-protection-page')).toHaveAttribute('data-state', 'service-off')
        await expect(page.getByRole('heading', { name: 'SpoilerGuard staat uit' })).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Gepauzeerd' })).toBeVisible()
        await expect(page.getByTestId('phone-blocked-list')).toContainText('Avengers: Doomsday')
        await expect(page.getByTestId('phone-blocked-list')).toContainText('Gepauzeerd tot je de dienst aanzet')
        await page.getByTestId('phone-open-app').click()
        await expect.poll(async () => (await calls(page, 'openApp')).length).toBe(1)
        await shot(page, 'service-off')
    })

    test('active: blocked titles, automatic switches, and the sync sends them to SpoilerGuard', async ({ page }) => {
        await setup(page, { android: ACTIVE, storage: AUTO_ON })
        await page.goto('/settings/phone-protection')
        await expect(page.getByTestId('phone-protection-page')).toHaveAttribute('data-state', 'active')
        await expect(page.getByRole('heading', { name: 'SpoilerGuard staat aan' })).toBeVisible()
        const list = page.getByTestId('phone-blocked-list')
        await expect(list).toContainText('Avengers: Doomsday')
        await expect(list).toContainText('Volledig geblokkeerd · tot 15 jan 2027')
        await expect(page.getByTestId('toggle-auto-releases')).toHaveAttribute('aria-checked', 'true')
        await expect(page.getByTestId('toggle-stop-on-watched')).toHaveAttribute('aria-checked', 'true')
        await shot(page, 'active')

        // Debounced, batched sync: one upsert call with both upcoming titles.
        await expect.poll(async () => (await calls(page, 'upsertTitle')).length, { timeout: 6000 }).toBe(1)
        const [upsert] = await calls(page, 'upsertTitle')
        const titles = (upsert!.args as { titles: Array<{ id: string, keywords: string[], watched: boolean }> }).titles
        expect(titles.map(title => title.id)).toEqual(['avengers-doomsday', 'avengers-secret-wars'])
        expect(titles[0]!.keywords).toEqual(['Avengers: Doomsday', 'Doomsday', 'Doctor Doom', 'Avengers'])

        // Auto off: SpoilerGuard drops them again.
        await page.getByTestId('toggle-auto-releases').click()
        await expect(page.getByTestId('phone-blocked-empty')).toBeVisible()
        await expect.poll(async () => (await calls(page, 'removeTitle')).length, { timeout: 6000 }).toBe(1)
    })

    test('settings row, title row + sheet, and the onboarding switch', async ({ page }) => {
        await setup(page, { android: ACTIVE })
        await page.goto('/settings')
        await expect(page.getByTestId('settings-phone-protection')).toContainText('Aan')

        await page.goto('/title/thor')
        const row = page.getByTestId('phone-protection-row')
        await expect(row).toHaveAttribute('data-blocked', 'false')
        await expect(row).toContainText('Spoilers op je telefoon')
        await row.click()
        const sheet = page.getByTestId('phone-protection-sheet')
        await expect(sheet.getByRole('heading', { name: 'Blokkeer spoilers op je telefoon' })).toBeVisible()
        // Thor is a later unwatched title (Iron Man is next up): the words sit under the spoiler cover.
        await expect(sheet.getByTestId('phone-keywords')).toHaveCount(0)
        await sheet.getByTestId('phone-keywords-cover').getByRole('button', { name: 'Toch tonen' }).click()
        await expect(sheet.getByTestId('phone-keywords').getByRole('button')).toContainText(['Thor', 'Loki', 'Jane Foster', 'Odin', 'Heimdall', 'Asgardians'])
        await sheet.getByRole('button', { name: 'Odin' }).click()
        await expect(sheet.getByRole('button', { name: 'Odin' })).toHaveAttribute('aria-pressed', 'false')
        await sheet.getByTestId('phone-block-confirm').click()
        await expect(page.getByText('Thor wordt nu geblokkeerd in je andere apps')).toBeVisible()
        await expect(row).toHaveAttribute('data-blocked', 'true')
        await expect(row).toContainText('Geblokkeerd op je telefoon')
        await expect(row).toContainText('Tot je hem als gezien markeert · via SpoilerGuard')
        await expect.poll(async () => {
            const upserts = await calls(page, 'upsertTitle')
            return upserts.flatMap(call => (call.args as { titles: Array<{ id: string, disabledKeywords: string[] }> }).titles)
                .find(title => title.id === 'thor')?.disabledKeywords
        }, { timeout: 6000 }).toEqual(['Odin'])

        await page.goto('/onboarding?step=4')
        const card = page.getByTestId('onboarding-spoilerguard')
        await expect(card).toContainText('Ook spoilers in andere apps blokkeren')
        await expect(card).toContainText('Alleen op Android')
        const toggle = page.getByTestId('onboarding-spoilerguard-toggle')
        await expect(toggle).toHaveAttribute('aria-checked', 'false')
        await toggle.click()
        await expect(toggle).toHaveAttribute('aria-checked', 'true')
        const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('loregeek:phone-protection') ?? '{}'))
        expect(stored.autoReleases).toBe(true)
    })

    test('a later title keeps its character words covered (review MUST 2), the sync is unchanged', async ({ page }) => {
        // A Phase 1 guest: Iron Man watched, so "Hier ben je" is The Incredible Hulk.
        const progress = { v: 1, entries: { 'iron-man': { status: 'watched', at: '2026-11-24T10:00:00.000Z' } }, ticks: 0 }
        await setup(page, { android: ACTIVE, storage: { 'loregeek:progress': JSON.stringify(progress) } })
        await page.goto('/title/avengers-endgame')
        await page.getByTestId('phone-protection-row').click()
        const sheet = page.getByTestId('phone-protection-sheet')
        const cover = sheet.getByTestId('phone-keywords-cover')
        await expect(cover).toContainText('Woorden verborgen')
        await expect(sheet.getByTestId('phone-keywords')).toHaveCount(0)
        // Not hidden by CSS: the words are not in the DOM at all.
        const html = await sheet.evaluate(element => element.innerHTML)
        expect(html).not.toContain('Spider-Man')
        expect(html).not.toContain('Peter Parker')

        // Blocking still sends every word to SpoilerGuard.
        await sheet.getByTestId('phone-block-confirm').click()
        await expect.poll(async () => {
            const upserts = await calls(page, 'upsertTitle')
            return upserts.flatMap(call => (call.args as { titles: Array<{ id: string, keywords: string[] }> }).titles)
                .find(title => title.id === 'avengers-endgame')?.keywords ?? []
        }, { timeout: 6000 }).toContain('Spider-Man')

        // "Toch tonen" reveals them (one reveal with the synopsis and cast).
        await page.getByTestId('phone-protection-row').click()
        await page.getByTestId('phone-keywords-cover').getByRole('button', { name: 'Toch tonen' }).click()
        await expect(page.getByTestId('phone-keywords').getByRole('button', { name: 'Spider-Man' })).toBeVisible()
    })

    test('the widget gets a spoiler-safe payload', async ({ page }) => {
        await setup(page, { android: ACTIVE, storage: { 'loregeek:progress': JSON.stringify({ v: 1, entries: { 'iron-man': { status: 'watched', at: '2026-11-24T10:00:00.000Z' } }, ticks: 0 }) } })
        await page.goto('/')
        await expect.poll(() => page.evaluate(() => window.__LOREGEEK_NATIVE_STUB__?.widget?.next?.slug ?? null), { timeout: 6000 }).toBe('the-incredible-hulk')
        const widget = await page.evaluate(() => window.__LOREGEEK_NATIVE_STUB__?.widget)
        expect(widget?.labels.next).toBe('Kijk hierna')
        expect(widget?.release).toMatchObject({ slug: 'avengers-doomsday', date: '2026-12-18' })
        expect(JSON.stringify(widget)).not.toMatch(/overview|characters|backdrop/)
    })
})
