import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Page, Route } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { expect, test } from './fixtures'
import { EMAIL, freshDevice, stubSupabase, trackErrors, USER_ID, type AuthStub } from './supabaseStub'

/**
 * Phase 5: settings (language + RTL, reduced motion), profile and profile
 * edit, data export, delete account, legal pages, 404 and the
 * journey-complete screen. Supabase and the /api/account routes are stubbed.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const NL = { 'loregeek:locale': '"nl"' }
const LOKI_POSTER = '/nKUiJk5g9BEuFj2jJjbWheBpEWR.jpg'

interface CatalogTitle { slug: string, poster_url: string | null, canon_level: string }
const mcuTitles = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/mcu-titles.json'), 'utf8')) as CatalogTitle[]
/** Hoofdverhaal (in_depth): core + extended, 67 titles. */
const MAIN_STORY = mcuTitles.filter(title => title.canon_level === 'core' || title.canon_level === 'extended')
const settle = (page: Page) => page.waitForTimeout(300)
const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const WATCHED = ['iron-man', 'the-incredible-hulk', 'iron-man-2']

/** Titles and progress rows for a signed-in account with three watched titles. */
async function stubAccountProgress(page: Page) {
    const ids = WATCHED.map((slug, index) => ({ id: index + 1, slug }))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/titles**`, route => json(route, 200, ids))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/progress**`, (route) => {
        if (route.request().method() !== 'GET') return route.fulfill({ status: 204, body: '' })
        const days = [8, 3, 1]
        return json(route, 200, ids.map((row, index) => ({
            title_id: row.id,
            status: 'watched',
            updated_at: new Date(Date.now() - days[index]! * 86_400_000).toISOString(),
        })))
    })
}

interface SignInOptions {
    locale?: Record<string, string>
    taken?: string[]
    redirect?: string
}

/** Signs in through the login form with a profile that already has a username. */
async function signIn(page: Page, options: SignInOptions = {}): Promise<AuthStub> {
    await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }), ...options.locale })
    const stub = await stubSupabase(page, {
        username: 'sam_kijkt',
        taken: options.taken,
        profile: {
            display_name: 'Sam',
            avatar_url: LOKI_POSTER,
            xp_total: 700,
            created_at: '2026-07-01T10:00:00Z',
            show_in_global_ranking: false,
            share_progress_with_friends: true,
        },
    })
    await stubAccountProgress(page)
    const redirect = options.redirect ?? '/profile'
    await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
    const nl = options.locale?.['loregeek:locale'] === '"nl"'
    await page.getByLabel(nl ? 'E-mailadres' : 'Email address').fill(EMAIL)
    await page.getByLabel(nl ? 'Wachtwoord' : 'Password', { exact: true }).fill('right-password')
    await page.getByTestId('login-submit').click()
    await expect(page).toHaveURL(new RegExp(`${redirect.replace(/\//g, '\\/')}$`))
    return stub
}

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('language switch flips the copy and sets dir=rtl for Arabic, and back', async ({ page }) => {
        const errors = trackErrors(page)
        await freshDevice(page)
        await page.goto('/settings')
        const heading = page.getByRole('heading', { level: 1 })
        await expect(heading).toHaveText('Settings')
        await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')

        await page.getByTestId('language-open').click()
        await page.getByTestId('language-option-nl').click()
        await expect(heading).toHaveText('Instellingen')
        await expect(page.locator('html')).toHaveAttribute('lang', 'nl')

        await page.getByTestId('language-open').click()
        await expect(page.getByTestId('language-option-ar')).toContainText('Arabisch · rechts naar links')
        await page.getByTestId('language-option-ar').click()
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
        await expect(page.locator('html')).toHaveAttribute('lang', 'ar')

        // The choice survives a reload.
        await page.reload()
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
        expect(await page.evaluate(() => localStorage.getItem('loregeek:locale'))).toBe('"ar"')

        await page.getByTestId('language-open').click()
        await page.getByTestId('language-option-en').click()
        await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
        await expect(heading).toHaveText('Settings')
        expect(errors).toEqual([])
    })

    test('"Reduce motion" sets data-reduced-motion and overrides the OS preference', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await freshDevice(page)
        await page.goto('/settings')
        const html = page.locator('html')
        const toggle = page.getByTestId('toggle-reduced-motion')
        // No choice yet: follows the OS (reduce), attribute absent.
        await expect(toggle).toHaveAttribute('aria-checked', 'true')
        expect(await html.getAttribute('data-reduced-motion')).toBeNull()
        await toggle.click()
        await expect(html).toHaveAttribute('data-reduced-motion', 'false')
        await expect(toggle).toHaveAttribute('aria-checked', 'false')
        await toggle.click()
        await expect(html).toHaveAttribute('data-reduced-motion', 'true')
        await page.reload()
        await expect(html).toHaveAttribute('data-reduced-motion', 'true')
    })

    test('unknown route shows the 404 page inside the app shell', async ({ page }) => {
        await freshDevice(page)
        await page.goto('/this/page/does-not-exist')
        await expect(page.getByTestId('error-page')).toHaveAttribute('data-status', '404')
        await expect(page.getByRole('heading', { level: 1 })).toHaveText("This page doesn't exist")
        await expect(page.getByRole('navigation').first()).toBeVisible()
        await page.getByTestId('error-home').click()
        await expect(page.getByTestId('error-page')).toHaveCount(0)
    })

    test('approved terms and privacy: no Concept label, unfilled placeholders stay highlighted', async ({ page }) => {
        await freshDevice(page, NL)
        await page.goto('/terms')
        await expect(page.getByTestId('legal-terms')).toBeVisible()
        await expect(page.getByText('Concept', { exact: true })).toHaveCount(0)
        await expect(page.getByTestId('legal-terms').getByTestId('legal-placeholder').first()).toHaveText('[contact e-mail]')
        await expect(page.getByRole('heading', { level: 2, name: 'Toepasselijk recht' })).toBeVisible()
        await expect(page.getByTestId('legal-terms')).toContainText('Nederlands recht')
        await page.goto('/privacy')
        await expect(page.getByTestId('legal-privacy')).toContainText('lokale opslag')
        await expect(page.getByTestId('legal-privacy')).toContainText('90 dagen')
        await expect(page.getByTestId('legal-privacy').getByTestId('legal-placeholder').filter({ hasText: '[naam verantwoordelijke]' })).toHaveCount(1)
    })

    test('settings are reachable from the profile (mobile gear)', async ({ page }) => {
        await freshDevice(page)
        await page.goto('/profile')
        await expect(page.getByTestId('profile-guest-bar')).toBeVisible()
        await page.getByTestId('profile-settings-link').click()
        await expect(page).toHaveURL(/\/settings$/)
        await page.getByTestId('settings-back').click()
        await expect(page).toHaveURL(/\/profile$/)
    })

    test('profile edit: username validation, poster avatar and save', async ({ page }) => {
        const errors = trackErrors(page)
        const stub = await signIn(page, { taken: ['taken_name'], redirect: '/profile' })
        await expect(page.getByTestId('profile-name')).toHaveText('Sam')
        await expect(page.getByTestId('collection-count')).toHaveText('3 of 67')
        await page.getByTestId('profile-edit-link').click()
        await expect(page).toHaveURL(/\/profile\/edit$/)

        const username = page.getByTestId('username-input')
        await expect(username).toHaveValue('sam_kijkt')
        const patchesBefore = stub.patches.length

        await username.fill('ab')
        await username.blur()
        await expect(page.getByTestId('username-status')).toHaveText('At least 3 characters')
        await page.getByTestId('profile-edit-save').click()
        await expect(page).toHaveURL(/\/profile\/edit$/)

        await username.fill('taken_name')
        await expect(page.getByTestId('username-status')).toHaveText('This name is already taken')
        await page.getByTestId('profile-edit-save').click()
        await expect(page).toHaveURL(/\/profile\/edit$/)
        expect(stub.patches.length).toBe(patchesBefore)

        await username.fill('sam_new')
        await expect(page.getByTestId('username-status')).toHaveText('Available')
        await page.getByLabel('Display name').fill('Sammy')
        const option = page.getByTestId('avatar-options').locator('label').nth(1)
        const slug = await option.getAttribute('data-slug')
        await option.click()
        await page.getByTestId('profile-edit-save').click()
        await expect(page).toHaveURL(/\/profile$/)
        const saved = stub.patches.at(-1)!
        expect(saved.username).toBe('sam_new')
        expect(saved.display_name).toBe('Sammy')
        expect(saved.avatar_url).toMatch(/^\/[A-Za-z0-9]+\.jpg$/)
        expect(saved.avatar_url).not.toBe(LOKI_POSTER)
        const poster = mcuTitles.find(title => title.slug === slug)!.poster_url!
        expect(poster.endsWith(saved.avatar_url as string)).toBe(true)
        await expect(page.getByTestId('profile-name')).toHaveText('Sammy')
        expect(errors).toEqual([])
    })

    test('privacy toggles write the two profile flags', async ({ page }) => {
        const stub = await signIn(page, { redirect: '/settings' })
        await page.getByTestId('toggle-ranking-public').click()
        await expect.poll(() => stub.patches).toContainEqual({ show_in_global_ranking: true })
        await page.getByTestId('toggle-share-progress').click()
        await expect.poll(() => stub.patches).toContainEqual({ share_progress_with_friends: false })
    })

    test('data export downloads one JSON file', async ({ page }) => {
        await signIn(page, { redirect: '/settings' })
        let auth = ''
        await page.route('**/api/account/export', (route) => {
            auth = route.request().headers().authorization ?? ''
            return json(route, 200, { format: 'loregeek-account-export', version: 1, exportedAt: '2026-11-26T10:00:00.000Z', account: { id: USER_ID }, data: {} })
        })
        await page.getByTestId('settings-download').click()
        await expect(page).toHaveURL(/\/settings\/data$/)
        const download = page.waitForEvent('download')
        await page.getByTestId('data-download').click()
        expect((await download).suggestedFilename()).toBe('loregeek-export-2026-11-26.json')
        expect(auth).toMatch(/^Bearer /)
    })

    test('delete account: the request only fires after typing the username', async ({ page }) => {
        await signIn(page, { redirect: '/settings' })
        const calls: Array<{ method: string, body: unknown }> = []
        await page.route('**/api/account', (route) => {
            calls.push({ method: route.request().method(), body: route.request().postDataJSON() })
            return json(route, 200, { deleted: true })
        })
        await page.getByTestId('settings-delete-account').click()
        await expect(page).toHaveURL(/\/settings\/delete-account$/)
        const confirm = page.getByTestId('delete-confirm')
        await expect(confirm).toBeDisabled()
        await confirm.click({ force: true })
        const input = page.getByLabel('Type your username @sam_kijkt to confirm')
        await input.fill('sam_kijkx')
        await expect(page.getByText("That doesn't match")).toBeVisible()
        await expect(confirm).toBeDisabled()
        expect(calls).toEqual([])

        await input.fill('sam_kijkt')
        await expect(confirm).toBeEnabled()
        await confirm.click()
        await expect.poll(() => calls).toEqual([{ method: 'DELETE', body: { confirmation: 'sam_kijkt' } }])
        await expect(page).not.toHaveURL(/delete-account/)
        const leftover = await page.evaluate(id => Object.keys(localStorage).filter(key => key === `loregeek:progress:${id}` || key.startsWith('sb-')), USER_ID)
        expect(leftover).toEqual([])
    })

    test('journey complete opens once after the 67th tick and stays reachable from the profile', async ({ page }) => {
        const main = MAIN_STORY
        expect(main).toHaveLength(67)
        const at = '2026-11-26T00:00:00.000Z'
        const entries = Object.fromEntries(main.filter(title => title.slug !== 'iron-man').map(title => [title.slug, { status: 'watched', at }]))
        await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries, ticks: 0 }) })
        await page.goto('/timeline')
        await page.locator('[data-testid="title-row"][data-slug="iron-man"] button[aria-pressed]').click()
        await expect(page).toHaveURL(/\/journey-complete$/)
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('You finished the main story')
        await expect(page.getByTestId('journey-continue')).toHaveText('Continue with Everything · 12 titles')

        // Shown once: un-tick and tick again does not open it a second time.
        await page.goto('/timeline')
        const circle = page.locator('[data-testid="title-row"][data-slug="iron-man"] button[aria-pressed]')
        await circle.click()
        await circle.click()
        await page.waitForTimeout(400)
        await expect(page).toHaveURL(/\/timeline$/)

        await page.goto('/profile')
        await page.getByTestId('profile-journey-link').click()
        await expect(page).toHaveURL(/\/journey-complete$/)
        await page.getByTestId('journey-continue').click()
        await expect(page).toHaveURL(/\/timeline$/)
        expect(await page.evaluate(() => localStorage.getItem('loregeek:mode'))).toBe('"extreme"')
    })
})

test.describe('desktop 1280', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('settings are reachable from the profile (desktop button)', async ({ page }) => {
        await freshDevice(page)
        await page.goto('/profile')
        await page.getByTestId('profile-settings-button').click()
        await expect(page).toHaveURL(/\/settings$/)
        await expect(page.getByTestId('language-open')).toBeVisible()
    })
})

test.describe('screenshots', () => {
    test.skip(!SCRATCHPAD, 'set E2E_SCREENSHOT_DIR to write the comparison screenshots')

    for (const width of [390, 1280]) {
        test(`phase 5 screens ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            await signIn(page, { locale: NL, redirect: '/profile' })
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase5-profile-${width}.png`, fullPage: true })
            await page.goto('/settings')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase5-settings-${width}.png`, fullPage: true })
            await page.getByTestId('language-open').click()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase5-language-${width}.png` })
            await page.keyboard.press('Escape')
            await page.goto('/profile/edit')
            await expect(page.getByTestId('username-input')).toHaveValue('sam_kijkt')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase5-profile-edit-${width}.png`, fullPage: true })
            await page.goto('/settings/data')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase5-data-${width}.png`, fullPage: true })
            await page.goto('/settings/delete-account')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase5-delete-account-${width}.png`, fullPage: true })
            await page.goto('/nope-not-here')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase5-404-${width}.png`, fullPage: true })
            await page.goto('/terms')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase5-terms-${width}.png` })
        })

        test(`journey complete ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            const at = '2026-11-26T00:00:00.000Z'
            const entries = Object.fromEntries(MAIN_STORY.map(title => [title.slug, { status: 'watched', at }]))
            await freshDevice(page, { ...NL, 'loregeek:progress': JSON.stringify({ v: 1, entries, ticks: 0 }) })
            await page.goto('/journey-complete')
            await expect(page.getByTestId('journey-page')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase5-journey-complete-${width}.png`, fullPage: true })
        })
    }
})
