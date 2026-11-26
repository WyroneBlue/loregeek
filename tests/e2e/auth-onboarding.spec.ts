import type { Page, Route } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { expect, test } from './fixtures'

/**
 * Phase 4: onboarding (5 steps, "Later"), sign-up -> choose-username, login
 * error state, forgot password -> check email and the route middleware.
 * Supabase auth and REST calls are stubbed per test with route interception;
 * no real backend is involved.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const USER_ID = '00000000-0000-4000-8000-000000000042'
const EMAIL = 'sam@example.com'

function base64url(value: unknown): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function fakeSession() {
    const now = Math.floor(Date.now() / 1000)
    const user = {
        id: USER_ID,
        aud: 'authenticated',
        role: 'authenticated',
        email: EMAIL,
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: {},
        created_at: '2026-11-26T00:00:00Z',
    }
    return {
        access_token: `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url({ sub: USER_ID, exp: now + 3600, aud: 'authenticated', role: 'authenticated', email: EMAIL })}.signature`,
        refresh_token: 'e2e-refresh-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: now + 3600,
        user,
    }
}

interface AuthStub {
    /** Rows written to profiles (PATCH bodies). */
    patches: Array<Record<string, unknown>>
    /** Names checked with fn_username_available. */
    checked: string[]
}

/**
 * Stubs GoTrue and the profiles table. `wrongPassword` makes the password
 * grant fail with invalid_credentials; `taken` names are unavailable.
 */
async function stubSupabase(page: Page, options: { wrongPassword?: boolean, username?: string | null, taken?: string[] } = {}): Promise<AuthStub> {
    const stub: AuthStub = { patches: [], checked: [] }
    const profile = {
        id: USER_ID,
        experience_mode: 'in_depth',
        spoiler_mode: 'smart',
        here_title_id: null,
        username: options.username ?? null,
        display_name: null,
    }
    const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

    await page.route(`${SUPABASE_STUB_URL}/auth/v1/**`, (route) => {
        const path = new URL(route.request().url()).pathname
        if (path.endsWith('/token')) {
            return options.wrongPassword
                ? json(route, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
                : json(route, 200, fakeSession())
        }
        if (path.endsWith('/signup')) return json(route, 200, fakeSession())
        if (path.endsWith('/user')) return json(route, 200, fakeSession().user)
        return json(route, 200, {})
    })
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/profiles**`, async (route) => {
        const method = route.request().method()
        if (method === 'GET') return json(route, 200, [profile])
        if (method === 'PATCH') {
            const body = route.request().postDataJSON() as Record<string, unknown>
            stub.patches.push(body)
            Object.assign(profile, body)
            return route.fulfill({ status: 204, body: '' })
        }
        return route.fulfill({ status: 201, body: '' })
    })
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/rpc/fn_username_available`, (route) => {
        const { p_username: name } = route.request().postDataJSON() as { p_username: string }
        stub.checked.push(name)
        return json(route, 200, !(options.taken ?? []).includes(name))
    })
    return stub
}

/** Fresh device: nothing stored (first launch), once per test. */
async function freshDevice(page: Page, extra: Record<string, string> = {}) {
    await page.addInitScript((extra) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value)
    }, extra)
}

function trackErrors(page: Page) {
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    return errors
}

const row = (page: Page, slug: string) => page.locator(`[data-testid="title-row"][data-slug="${slug}"]`)
const settle = (page: Page) => page.waitForTimeout(300)

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('guest onboarding: 5 steps, "Later" lands on /timeline with picks ticked and the mode applied', async ({ page }) => {
        const errors = trackErrors(page)
        await freshDevice(page)
        // First launch: home starts the onboarding.
        await page.goto('/')
        await expect(page).toHaveURL(/\/onboarding$/)
        await expect(page.getByTestId('onboarding-step-1')).toBeVisible()
        await page.getByTestId('onboarding-start').click()

        // Step 2: counts and hours come from the catalogue.
        await expect(page.getByTestId('onboarding-step')).toHaveText('Step 2 of 5')
        await expect(page.getByTestId('mode-simple')).toContainText('40 titles · ± 79 hours')
        await expect(page.getByTestId('mode-in_depth')).toContainText('61 titles · ± 179 hours')
        await expect(page.getByTestId('mode-extreme')).toContainText('68 titles · ± 363 hours')
        await expect(page.getByTestId('mode-in_depth')).toHaveAttribute('data-checked', 'true')
        await page.getByTestId('mode-simple').click()
        await expect(page.getByTestId('mode-simple')).toHaveAttribute('data-checked', 'true')
        expect(await page.evaluate(() => localStorage.getItem('loregeek:mode'))).toBe('"simple"')
        await page.getByTestId('onboarding-next').click()

        // Step 3: Kernfilms only (no series), phase 1 first.
        await expect(page.getByTestId('onboarding-step')).toHaveText('Step 3 of 5')
        await expect(page.getByTestId('phase-p1')).toHaveAttribute('aria-pressed', 'true')
        await expect(page.getByTestId('phase-count')).toHaveText('0 of 6 picked')
        await page.getByTestId('pick-iron-man').click()
        await page.getByTestId('pick-the-avengers').click()
        await expect(page.getByTestId('pick-iron-man')).toHaveAttribute('aria-pressed', 'true')
        await expect(page.getByTestId('picks-saved')).toHaveText('2 picked · saved on this device')
        await page.getByTestId('phase-p4').click()
        await expect(page.getByTestId('pick-wandavision')).toHaveCount(0)
        await page.getByTestId('onboarding-next').click()

        // Step 4: spoilers.
        await expect(page.getByTestId('onboarding-step')).toHaveText('Step 4 of 5')
        await expect(page.getByTestId('spoilers-hide')).toHaveAttribute('data-checked', 'true')
        await page.getByTestId('spoilers-show').click()
        await page.getByTestId('onboarding-next').click()

        // Step 5: account or later.
        await expect(page.getByTestId('onboarding-step')).toHaveText('Step 5 of 5')
        await expect(page.getByTestId('onboarding-step-5')).toContainText('We\'ll bring your 2 picked titles along.')
        await expect(page.getByTestId('provider-google')).toBeVisible()
        await expect(page.getByTestId('provider-apple')).toBeVisible()
        await expect(page.getByTestId('continue-email')).toHaveAttribute('href', '/signup')
        await page.getByTestId('onboarding-later').click()

        await expect(page).toHaveURL(/\/timeline$/)
        await expect(page.getByTestId('timeline-list')).toBeVisible()
        await expect(page.getByTestId('watched-count')).toHaveText('2')
        await expect(row(page, 'iron-man')).toHaveAttribute('data-status', 'watched')
        await expect(row(page, 'the-avengers')).toHaveAttribute('data-status', 'watched')
        await expect(row(page, 'loki')).toHaveCount(0)
        await expect(page.getByTestId('guest-bar')).toBeVisible()
        expect(await page.evaluate(() => localStorage.getItem('loregeek:spoiler-filter'))).toBe('false')
        expect(JSON.parse(await page.evaluate(() => localStorage.getItem('loregeek:onboarding') ?? '{}'))).toMatchObject({ completed: true })

        // Home no longer redirects once onboarding is done.
        await page.goto('/')
        await expect(page).toHaveURL(/\/$/)
        expect(errors).toEqual([])
    })

    test('onboarding: "Skip" uses the recommended defaults and the step survives a reload', async ({ page }) => {
        await freshDevice(page)
        await page.goto('/onboarding?step=2')
        await page.getByTestId('onboarding-skip').click()
        await expect(page.getByTestId('onboarding-step')).toHaveText('Step 3 of 5')
        expect(await page.evaluate(() => localStorage.getItem('loregeek:mode'))).toBe('"in_depth"')
        await page.goto('/onboarding')
        await expect(page.getByTestId('onboarding-step')).toHaveText('Step 3 of 5')
        await page.getByTestId('onboarding-back').click()
        await expect(page.getByTestId('onboarding-step')).toHaveText('Step 2 of 5')
    })

    test('sign-up lands on choose-username; validation errors show; a valid name continues', async ({ page }) => {
        const errors = trackErrors(page)
        await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }) })
        const stub = await stubSupabase(page, { taken: ['sam_kijkt'] })
        await page.goto('/signup')
        await expect(page.getByTestId('auth-title')).toHaveText('Create account')

        // Client-side checks before anything is sent.
        await page.getByTestId('signup-submit').click()
        await expect(page.getByText('Enter a valid email address.')).toBeVisible()
        await page.getByLabel('Email address').fill(EMAIL)
        await page.getByLabel('Password', { exact: true }).fill('short')
        await page.getByTestId('signup-submit').click()
        await expect(page.getByText('Your password needs at least 8 characters.')).toBeVisible()
        await page.getByLabel('Password', { exact: true }).fill('long-enough-password')
        await page.getByTestId('signup-submit').click()

        await expect(page).toHaveURL(/\/choose-username/)
        const input = page.getByTestId('username-input')
        const status = page.getByTestId('username-status')

        await input.fill('ab')
        await input.blur()
        await expect(status).toHaveText('At least 3 characters')
        await expect(input).toHaveAttribute('aria-invalid', 'true')

        await input.fill('sam kijkt')
        await expect(status).toHaveText('Only lowercase letters, digits and _')

        await input.fill('Sam_Kijkt')
        await expect(input).toHaveValue('sam_kijkt')
        await expect(status).toHaveText('This name is already taken')

        await input.fill('sam_ok')
        await expect(status).toHaveText('Available')
        await page.getByTestId('display-name-input').fill('Sam')
        await page.getByTestId('username-submit').click()

        await expect(page).toHaveURL(/\/timeline$/)
        expect(stub.checked).toContain('sam_ok')
        expect(stub.checked).not.toContain('ab')
        expect(stub.patches).toContainEqual({ username: 'sam_ok', display_name: 'Sam' })
        expect(errors).toEqual([])
    })

    test('login error state (gOWWu): friendly message under the password', async ({ page }) => {
        await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }) })
        await stubSupabase(page, { wrongPassword: true })
        await page.goto('/login')
        await expect(page.getByTestId('auth-title')).toHaveText('Sign in')
        await page.getByLabel('Email address').fill(EMAIL)
        await page.getByLabel('Password', { exact: true }).fill('wrong-password')
        await page.getByTestId('login-submit').click()
        const password = page.getByLabel('Password', { exact: true })
        await expect(password).toHaveAttribute('aria-invalid', 'true')
        await expect(page.getByText('Email address or password is incorrect. Please try again.')).toBeVisible()
        await expect(page).toHaveURL(/\/login$/)
        // Show-password toggle is labelled.
        await page.getByRole('button', { name: 'Show password' }).click()
        await expect(password).toHaveAttribute('type', 'text')
    })

    test('forgot password -> check your email', async ({ page }) => {
        await freshDevice(page)
        await stubSupabase(page)
        await page.goto('/login')
        await page.getByRole('link', { name: 'Forgot password?' }).click()
        await expect(page).toHaveURL(/\/forgot-password$/)
        await page.getByLabel('Email address').fill(EMAIL)
        await page.getByTestId('forgot-submit').click()
        await expect(page).toHaveURL(/\/check-email\?type=reset$/)
        await expect(page.getByTestId('check-email-page')).toContainText(`We sent a link to ${EMAIL}.`)
        await page.getByTestId('resend').click()
        await expect(page.getByTestId('auth-alert')).toHaveText('We sent the link again.')
    })

    test('middleware: protected route as a guest goes to login', async ({ page }) => {
        await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }) })
        await page.goto('/choose-username')
        await expect(page).toHaveURL(/\/login\?redirect=(%2F|\/)choose-username$/)
    })

    test('middleware: signed in without a username goes to choose-username; guest progress merges', async ({ page }) => {
        const at = '2026-11-26T00:00:00.000Z'
        await freshDevice(page, {
            'loregeek:progress': JSON.stringify({ v: 1, entries: { 'iron-man': { status: 'watched', at } }, ticks: 1 }),
            'loregeek:mode': '"simple"',
        })
        const stub = await stubSupabase(page)
        await page.goto('/login?redirect=/timeline')
        await page.getByLabel('Email address').fill(EMAIL)
        await page.getByLabel('Password', { exact: true }).fill('right-password')
        await page.getByTestId('login-submit').click()
        await expect(page).toHaveURL(/\/choose-username\?redirect=(%2F|\/)timeline$/)
        // Guest mode went to the profile; guest progress moved to the account cache.
        await expect.poll(() => stub.patches).toContainEqual({ experience_mode: 'simple' })
        expect(await page.evaluate(() => localStorage.getItem('loregeek:progress'))).toBeNull()
        // Other app routes keep sending the user back until a name is chosen.
        await page.goto('/timeline')
        await expect(page).toHaveURL(/\/choose-username/)
    })
})

test.describe('screenshots', () => {
    test.skip(!SCRATCHPAD, 'set E2E_SCREENSHOT_DIR to write the comparison screenshots')

    for (const width of [390, 1280]) {
        test(`login and signup ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }), 'lorely:settings': JSON.stringify({ language: 'nl' }) })
            await stubSupabase(page, { wrongPassword: true })
            await page.goto('/login')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase4-login-${width}.png`, fullPage: true })
            await page.getByLabel('E-mailadres').fill(EMAIL)
            await page.getByLabel('Wachtwoord', { exact: true }).fill('fout')
            await page.getByTestId('login-submit').click()
            await expect(page.getByLabel('Wachtwoord', { exact: true })).toHaveAttribute('aria-invalid', 'true')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase4-login-error-${width}.png`, fullPage: true })
            await page.goto('/signup')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase4-signup-${width}.png`, fullPage: true })
        })
    }

    test('onboarding steps 1-5 at 390 and 1280', async ({ page }) => {
        await freshDevice(page, { 'lorely:settings': JSON.stringify({ language: 'nl' }) })
        for (const width of [390, 1280]) {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            for (const step of [1, 2, 3, 4, 5]) {
                await page.goto(`/onboarding?step=${step}`)
                if (step === 3 && width === 390) {
                    for (const slug of ['iron-man', 'iron-man-2', 'the-avengers']) await page.getByTestId(`pick-${slug}`).click()
                }
                await expect(page.getByTestId(`onboarding-step-${step}`)).toBeVisible()
                await settle(page)
                await page.screenshot({ path: `${SCRATCHPAD}/phase4-onboarding-${step}-${width}.png`, fullPage: true })
            }
        }
    })

    test('choose-username 390 and 1280', async ({ page }) => {
        await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }), 'lorely:settings': JSON.stringify({ language: 'nl' }) })
        await stubSupabase(page)
        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto('/login')
        await page.getByLabel('E-mailadres').fill(EMAIL)
        await page.getByLabel('Wachtwoord', { exact: true }).fill('goed-wachtwoord')
        await page.getByTestId('login-submit').click()
        await expect(page).toHaveURL(/\/choose-username/)
        await page.getByTestId('username-input').fill('sam_kijkt')
        await page.getByTestId('display-name-input').fill('Sam')
        await expect(page.getByTestId('username-status')).toHaveText('Beschikbaar')
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase4-choose-username-390.png`, fullPage: true })
        await page.setViewportSize({ width: 1280, height: 900 })
        await settle(page)
        await page.screenshot({ path: `${SCRATCHPAD}/phase4-choose-username-1280.png`, fullPage: true })
    })
})
