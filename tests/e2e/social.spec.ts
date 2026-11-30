import type { Page, Route } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { expect, test } from './fixtures'
import { EMAIL, freshDevice, stubSupabase, trackErrors, USER_ID } from './supabaseStub'

/**
 * Phase 8: badges (dcwhr / kEP3S), notifications (papEw / QNmlV / qp6sb),
 * notification settings (IQRAc), friends (QwKCf), ranking (nj606), the
 * level-up toast (PoPDJ) and sign-out on a shared device. Supabase and
 * /api/badges/evaluate are stubbed.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const NL = { 'loregeek:locale': '"nl"' }
const LOKI_POSTER = '/nKUiJk5g9BEuFj2jJjbWheBpEWR.jpg'
const PANTHER_POSTER = '/uxzzxijgPIY7slzFvMotPv8wjKA.jpg'
const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const settle = (page: Page) => page.waitForTimeout(300)

const WATCHED = ['iron-man', 'the-incredible-hulk', 'iron-man-2']
const FRIEND_ID = '00000000-0000-4000-8000-000000000077'
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString()

interface Social {
    notifications?: Array<Record<string, unknown>>
    friends?: Array<Record<string, unknown>>
    ranking?: { friends?: Array<Record<string, unknown>>, global?: Array<Record<string, unknown>> }
    earned?: Array<{ code: string, awarded_at: string }>
    preferences?: Record<string, unknown> | null
    profile?: Record<string, unknown>
    /** xp_total returned once a progress write arrived (level-up refetch). */
    xpAfterWrite?: number
    /** Codes the stubbed /api/badges/evaluate awards on its first call. */
    awarded?: string[]
}

interface SocialStub {
    notificationPatches: Array<{ url: string, body: Record<string, unknown> }>
    preferenceWrites: Array<Record<string, unknown>>
    progressWrites: number
}

/** Account rows for the signed-in user: progress, badges, notifications, friends, ranking, preferences. */
async function stubSocial(page: Page, social: Social): Promise<SocialStub> {
    const stub: SocialStub = { notificationPatches: [], preferenceWrites: [], progressWrites: 0 }
    const profile = {
        id: USER_ID,
        experience_mode: 'in_depth',
        spoiler_mode: 'smart',
        here_title_id: null,
        username: 'sam_kijkt',
        display_name: 'Sam',
        avatar_url: LOKI_POSTER,
        xp_total: 700,
        created_at: '2026-07-01T10:00:00Z',
        show_in_global_ranking: false,
        share_progress_with_friends: true,
        ...social.profile,
    }
    const ids = [...WATCHED, 'thor', 'captain-america-the-first-avenger'].map((slug, index) => ({ id: index + 1, slug }))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/titles**`, route => json(route, 200, ids))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/progress**`, (route) => {
        if (route.request().method() !== 'GET') {
            stub.progressWrites++
            return route.fulfill({ status: 201, body: '' })
        }
        return json(route, 200, WATCHED.map((slug, index) => ({ title_id: index + 1, status: 'watched', updated_at: minutesAgo(60 * (index + 1)) })))
    })
    // Registered after stubSupabase(): this one answers profile reads.
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/profiles**`, (route) => {
        const method = route.request().method()
        if (method === 'GET') {
            const xp = social.xpAfterWrite !== undefined && stub.progressWrites > 0 ? social.xpAfterWrite : profile.xp_total
            return json(route, 200, [{ ...profile, xp_total: xp }])
        }
        if (method === 'PATCH') {
            Object.assign(profile, route.request().postDataJSON())
            return route.fulfill({ status: 204, body: '' })
        }
        return route.fulfill({ status: 201, body: '' })
    })
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/user_badges**`, route => json(route, 200, (social.earned ?? []).map(row => ({ awarded_at: row.awarded_at, badges: { code: row.code } }))))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/recap_reads**`, route => json(route, 200, []))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/easter_egg_discoveries**`, route => json(route, 200, []))
    // Copies: the PATCH handler below marks rows read without touching the shared fixtures.
    const notifications = (social.notifications ?? []).map(row => ({ ...row }))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/notifications**`, (route) => {
        if (route.request().method() === 'PATCH') {
            const body = route.request().postDataJSON() as Record<string, unknown>
            stub.notificationPatches.push({ url: route.request().url(), body })
            // Like the server: a later refetch returns the rows as read.
            const ids = /id=in\.%28([\d%C]+)%29/.exec(route.request().url())?.[1]?.split('%2C').map(Number) ?? []
            for (const row of notifications) if (ids.includes(Number(row.id)) && typeof body.read === 'boolean') row.read = body.read
            return route.fulfill({ status: 204, body: '' })
        }
        return json(route, 200, notifications)
    })
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/rpc/fn_friend_profiles`, route => json(route, 200, social.friends ?? []))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/rpc/fn_leaderboard`, (route) => {
        const { p_scope: scope } = route.request().postDataJSON() as { p_scope: 'friends' | 'global' }
        return json(route, 200, social.ranking?.[scope] ?? [])
    })
    let preferences = social.preferences ?? null
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/notification_preferences**`, (route) => {
        if (route.request().method() === 'GET') return json(route, 200, preferences ? [preferences] : [])
        const body = route.request().postDataJSON() as Record<string, unknown>
        stub.preferenceWrites.push(body)
        preferences = { ...preferences, ...body }
        return route.fulfill({ status: 201, body: '' })
    })
    let awarded = social.awarded ?? []
    await page.route('**/api/badges/evaluate', (route) => {
        const now = new Date().toISOString()
        const earned = [...(social.earned ?? []).map(row => ({ code: row.code, awardedAt: row.awarded_at })), ...awarded.map(code => ({ code, awardedAt: now }))]
        const body = { awarded, earned }
        awarded = []
        return json(route, 200, body)
    })
    return stub
}

/** Signs in through the login form (Dutch) and lands on `redirect`. */
async function signIn(page: Page, social: Social = {}, redirect = '/profile'): Promise<SocialStub> {
    await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }), ...NL })
    await stubSupabase(page, { username: 'sam_kijkt' })
    const stub = await stubSocial(page, social)
    await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
    await page.getByLabel('E-mailadres').fill(EMAIL)
    await page.getByLabel('Wachtwoord', { exact: true }).fill('right-password')
    await page.getByTestId('login-submit').click()
    await expect(page).toHaveURL(new RegExp(`${redirect.replace(/[/?]/g, '\\$&')}$`))
    return stub
}

/**
 * Like minutesAgo(), but never before local midnight (+ `order` seconds), so a
 * "today" row stays in the "Vandaag" group when the suite runs just after
 * midnight. A larger `order` keeps the row newer, so the list order holds.
 */
function todayMinutesAgo(n: number, order: number): string {
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    return new Date(Math.max(now.getTime() - n * 60_000, midnight + order * 1000)).toISOString()
}

/** Built per test, so the "today" rows are relative to when the test runs. */
const notificationRows = () => [
    { id: 1, type: 'friend', data: { kind: 'request', user_id: FRIEND_ID }, read: false, created_at: todayMinutesAgo(10, 2), title: null },
    { id: 2, type: 'badge', data: { badge_code: 'watcher_found' }, read: false, created_at: todayMinutesAgo(180, 1), title: null },
    { id: 3, type: 'new_release', data: { slug: 'avengers-doomsday', days_until: 23 }, read: true, created_at: minutesAgo(60 * 24 * 3), title: null },
    { id: 4, type: 'ticket_available', data: { slug: 'avengers-doomsday' }, read: true, created_at: minutesAgo(60 * 24 * 4), title: null },
    { id: 5, type: 'level_up', data: { level: 2, previous_level: 1 }, read: true, created_at: minutesAgo(60 * 24 * 5), title: null },
]
const PENDING_FRIEND = { friend_id: FRIEND_ID, username: 'mila', display_name: 'Mila', avatar_url: PANTHER_POSTER, status: 'pending', incoming: true, created_at: minutesAgo(10), level_int: null, xp_total: null, experience_mode: null, watched_slugs: null }

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('badges page and badge sheet (guest): progress, next title, spoiler-safe sets', async ({ page }) => {
        const errors = trackErrors(page)
        const at = '2026-11-24T10:00:00.000Z'
        await freshDevice(page, { ...NL, 'loregeek:progress': JSON.stringify({ v: 1, entries: Object.fromEntries(WATCHED.map(slug => [slug, { status: 'watched', at }])), ticks: 3 }) })
        await page.goto('/profile')
        await page.getByTestId('profile-badges-all').click()
        await expect(page).toHaveURL(/\/profile\/badges$/)
        await expect(page.getByTestId('badges-title')).toHaveText('Badges · 1 van 17')
        await expect(page.getByTestId('badge-group-artifact').getByRole('heading')).toHaveText('Voorwerpen · 0 van 10')
        await expect(page.getByTestId('badge-group-milestone').getByRole('heading')).toHaveText('Mijlpalen · 1 van 7')
        await expect(page.getByTestId('badges-guest')).toBeVisible()
        const shield = page.locator('[data-testid="badge-tile"][data-code="caps_shield"]')
        await expect(shield).toContainText('3 van 6 · Fase 1')

        await shield.click()
        const sheet = page.getByTestId('badge-sheet')
        await expect(sheet).toBeVisible()
        await expect(sheet.getByRole('heading', { name: 'Het schild van Cap' })).toBeVisible()
        await expect(sheet.getByTestId('badge-status')).toHaveText('Op slot')
        await expect(sheet.getByTestId('badge-how')).toHaveText('Kijk alle 6 titels uit Fase 1.')
        await expect(sheet.getByTestId('badge-progress')).toHaveText('3 van 6 gezien')
        await expect(sheet.getByTestId('badge-next')).toHaveText(/Volgende: Thor/)
        await expect(sheet.getByTestId('badge-watched')).toContainText('Iron Man')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase8-badge-sheet-390.png` })
        await sheet.getByRole('button', { name: 'Sluiten' }).last().click()
        await expect(sheet).toBeHidden()

        // Darkhold: the sheet never names the titles of the set.
        await page.locator('[data-testid="badge-tile"][data-code="darkhold"]').click()
        await expect(sheet.getByTestId('badge-how')).toHaveText('Kijk de 2 titels waarin dit boek opduikt.')
        await expect(sheet.getByTestId('badge-next')).toHaveCount(0)
        await expect(sheet).not.toContainText('WandaVision')
        expect(errors).toEqual([])
    })

    test('signed in: earned badges show their date', async ({ page }) => {
        await signIn(page, { earned: [{ code: 'first_watch', awarded_at: '2026-11-24T10:00:00Z' }, { code: 'watcher_found', awarded_at: '2026-11-25T10:00:00Z' }] }, '/profile/badges')
        await expect(page.getByTestId('badges-title')).toHaveText('Badges · 2 van 17')
        await expect(page.locator('[data-testid="badge-tile"][data-code="first_watch"]')).toContainText('24 nov')
        await expect(page.locator('[data-testid="badge-tile"][data-code="watcher_found"]')).toContainText('25 nov')
        // Earned: no longer a secret.
        await expect(page.locator('[data-testid="badge-tile"][data-code="watcher_found"]')).toContainText('De Watcher')
        await expect(page.getByTestId('badges-guest')).toHaveCount(0)
    })

    test('the easter egg badge stays a secret until it is earned', async ({ page }) => {
        await signIn(page, { earned: [] }, '/profile/badges')
        const tile = page.locator('[data-testid="badge-tile"][data-code="watcher_found"]')
        await expect(tile).toContainText('Nog geheim')
        await expect(page.getByTestId('badges-page')).not.toContainText('Watcher')
        await tile.click()
        const sheet = page.getByTestId('badge-sheet')
        await expect(sheet.getByTestId('badge-how')).toHaveText('Een verborgen verrassing. Ontdek hem zelf.')
        await expect(sheet).toContainText('Nog geheim')
        await expect(sheet).not.toContainText(/Watcher|kijkt mee|tijdlijn/)
    })

    test('notifications: empty state (QNmlV) links to the settings', async ({ page }) => {
        const errors = trackErrors(page)
        await signIn(page, { notifications: [] }, '/notifications')
        const empty = page.getByTestId('notifications-empty')
        await expect(empty).toBeVisible()
        await expect(empty.getByRole('heading', { name: 'Je bent bij' })).toBeVisible()
        await expect(page.getByTestId('notifications-mark-all')).toHaveCount(0)
        await empty.getByRole('link', { name: 'Meldingsinstellingen' }).click()
        await expect(page).toHaveURL(/\/settings\/notifications$/)
        expect(errors).toEqual([])
    })

    test('notifications: list rendered from type + data, grouped, mark all read', async ({ page }) => {
        const stub = await signIn(page, { notifications: notificationRows(), friends: [PENDING_FRIEND] }, '/notifications')
        const rows = page.getByTestId('notification-row')
        await expect(rows).toHaveCount(5)
        await expect(rows.nth(0)).toContainText('Mila wil je vriend worden')
        await expect(rows.nth(0)).toContainText('Bekijk verzoek')
        await expect(rows.nth(1)).toContainText('Badge verdiend: De Watcher · +200 XP')
        await expect(page.getByText('Avengers: Doomsday komt over 23 dagen uit')).toBeVisible()
        await expect(page.getByText('Kaartjes voor Avengers: Doomsday zijn te koop')).toBeVisible()
        await expect(page.getByText('Level 2 bereikt · nog 300 XP tot level 3')).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Vandaag' })).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Deze week' })).toBeVisible()
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase8-notifications-390.png`, fullPage: true })
        await page.getByTestId('notifications-mark-all').click()
        await expect(page.getByTestId('notifications-mark-all')).toHaveCount(0)
        await expect.poll(() => stub.notificationPatches.length).toBe(1)
        expect(stub.notificationPatches.at(-1)?.body).toEqual({ read: true })
        expect(stub.notificationPatches.at(-1)?.url).toContain('id=in.%281%2C2%29')
    })

    test('friends: empty state (QwKCf) offers to share the username', async ({ page }) => {
        const errors = trackErrors(page)
        await signIn(page, { friends: [] }, '/friends')
        const empty = page.getByTestId('friends-empty')
        await expect(empty).toBeVisible()
        await expect(empty.getByRole('heading', { name: 'Nog geen vrienden' })).toBeVisible()
        await expect(empty).toContainText('@sam_kijkt')
        await expect(empty.getByRole('button', { name: 'Deel mijn gebruikersnaam' })).toBeVisible()
        await page.getByTestId('friend-add').click()
        await expect(page.getByTestId('friend-add-message')).toHaveText('Vul een gebruikersnaam in')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase8-friends-empty-390.png` })
        expect(errors).toEqual([])
    })

    test('notification settings: a toggle and quiet hours persist (stubbed)', async ({ page }) => {
        const stub = await signIn(page, { preferences: null }, '/settings')
        await page.getByTestId('settings-notifications').click()
        await expect(page).toHaveURL(/\/settings\/notifications$/)
        const quiz = page.getByTestId('toggle-quiz')
        await expect(quiz).toHaveAttribute('aria-checked', 'false')
        await expect(page.getByTestId('toggle-new_release')).toHaveAttribute('aria-checked', 'true')
        await quiz.click()
        await expect(quiz).toHaveAttribute('aria-checked', 'true')
        await expect.poll(() => stub.preferenceWrites.at(-1)?.quiz).toBe(true)
        expect(stub.preferenceWrites.at(-1)?.user_id).toBe(USER_ID)

        await page.getByTestId('quiet-hours-row').click()
        await page.getByTestId('quiet-start').fill('22:00')
        await page.getByTestId('quiet-end').fill('08:00')
        await page.getByTestId('quiet-save').click()
        await expect(page.getByTestId('quiet-hours-row')).toContainText('22:00–08:00')
        await expect.poll(() => stub.preferenceWrites.at(-1)?.quiet_hours_start).toBe('22:00')

        await page.reload()
        await expect(page.getByTestId('toggle-quiz')).toHaveAttribute('aria-checked', 'true')
        await expect(page.getByTestId('quiet-hours-row')).toContainText('22:00–08:00')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase8-notification-settings-390.png`, fullPage: true })
    })

    test('ranking: "Iedereen" explains the opt-in to a user who did not opt in', async ({ page }) => {
        await signIn(page, {
            ranking: {
                friends: [
                    { rank: 1, user_id: FRIEND_ID, username: 'lotte', display_name: 'Lotte', avatar_url: PANTHER_POSTER, xp_total: 5800, level_int: 12, is_self: false },
                    { rank: 2, user_id: USER_ID, username: 'sam_kijkt', display_name: 'Sam', avatar_url: LOKI_POSTER, xp_total: 700, level_int: 2, is_self: true },
                ],
                global: [{ rank: 1, user_id: FRIEND_ID, username: 'lotte', display_name: 'Lotte', avatar_url: PANTHER_POSTER, xp_total: 5800, level_int: 12, is_self: false }],
            },
        }, '/leaderboard')
        await expect(page.getByTestId('ranking-row')).toHaveCount(2)
        await expect(page.locator('[data-testid="ranking-row"][data-self="true"]')).toContainText('Jij')
        await expect(page.getByTestId('ranking-row').first()).toContainText('5.800 XP')
        await expect(page.getByTestId('ranking-note')).toBeVisible()
        await expect(page.getByTestId('ranking-optin')).toHaveCount(0)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase8-ranking-390.png`, fullPage: true })

        await page.getByRole('radio', { name: 'Iedereen' }).click()
        const optin = page.getByTestId('ranking-optin')
        await expect(optin).toBeVisible()
        await expect(page.getByRole('radio', { name: 'Iedereen' })).toHaveAttribute('aria-checked', 'true')
        await expect(optin).toContainText('Je staat niet in deze lijst')
        await expect(page.getByTestId('ranking-row')).toHaveCount(1)
        await expect(page.locator('[data-testid="ranking-row"][data-self="true"]')).toHaveCount(0)
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase8-ranking-global-390.png`, fullPage: true })
        await page.getByTestId('ranking-optin-link').click()
        await expect(page).toHaveURL(/\/settings$/)
        await expect(page.getByTestId('toggle-ranking-public')).toBeVisible()
    })

    test('level-up toast when the refetched XP reaches a higher level', async ({ page }) => {
        const errors = trackErrors(page)
        await signIn(page, { profile: { xp_total: 450 }, xpAfterWrite: 550 }, '/timeline')
        await expect(page.getByTestId('watched-count')).toHaveText('3')
        await page.locator('[data-testid="title-row"][data-slug="thor"] button[aria-pressed]').click()
        const toast = page.locator('[role="status"][aria-live="polite"]')
        await expect(toast.getByText('Level 2 · nog 450 XP tot level 3')).toBeVisible({ timeout: 8000 })
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase8-level-up-390.png` })
        expect(errors).toEqual([])
    })

    test('badge earned (DXUky): the celebration opens once when the server awards a badge', async ({ page }) => {
        const errors = trackErrors(page)
        await signIn(page, { awarded: ['caps_shield'] }, '/profile')
        const earned = page.getByTestId('badge-earned')
        await expect(earned).toBeVisible({ timeout: 8000 })
        await expect(earned.getByRole('heading', { name: 'Het schild van Cap' })).toBeVisible()
        await expect(earned).toContainText('Badge verdiend · +200 XP')
        await expect(earned).toContainText('Je keek alle 6 titels uit Fase 1.')
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase8-badge-earned-390.png` })
        await earned.getByRole('button', { name: 'Verder kijken' }).click()
        await expect(earned).toBeHidden()
        // The badge now counts as earned on the profile.
        await expect(page.locator('[data-testid="profile-badges"] li[data-code="caps_shield"]')).toHaveAttribute('data-earned', 'true')
        expect(errors).toEqual([])
    })

    test('badge earned: after two dismissals the rest can be skipped at once', async ({ page }) => {
        const errors = trackErrors(page)
        await signIn(page, { awarded: ['first_watch', 'ten_rings', 'caps_shield', 'mjolnir', 'half_way'] }, '/profile')
        const earned = page.getByTestId('badge-earned')
        const skipAll = earned.getByTestId('badge-skip-all')
        const next = earned.getByRole('button', { name: 'Verder kijken' })
        await expect(earned).toBeVisible({ timeout: 8000 })
        await expect(skipAll).toHaveCount(0)
        await next.click()
        await expect(skipAll).toHaveCount(0)
        await next.click()
        await expect(earned.getByRole('heading', { name: 'Het schild van Cap' })).toBeVisible()
        await expect(skipAll).toHaveText('Alles overslaan (3)')
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/badge-skip-all-390.png` })
        await skipAll.click()
        await expect(earned).toBeHidden()
        // Skipped badges still count as earned.
        await expect(page.locator('[data-testid="profile-badges"] li[data-code="caps_shield"]')).toHaveAttribute('data-earned', 'true')
        expect(errors).toEqual([])
    })

    test('sign-out: the timeline shows the guest state and the account cache is gone', async ({ page }) => {
        await signIn(page, {}, '/timeline')
        await expect(page.getByTestId('watched-count')).toHaveText('3')
        expect(await page.evaluate(id => localStorage.getItem(`loregeek:progress:${id}`), USER_ID)).not.toBeNull()
        await page.goto('/settings')
        await page.getByTestId('settings-sign-out').click()
        await expect(page).toHaveURL(/\/login/)
        await page.goto('/timeline')
        await expect(page.getByTestId('watched-count')).toHaveText('0')
        const keys = await page.evaluate(() => Object.keys(localStorage))
        expect(keys.filter(key => key.endsWith(`:${'00000000-0000-4000-8000-000000000042'}`))).toEqual([])
        expect(keys).toContain('loregeek:locale')
    })
})

test.describe('desktop 1280', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('badge earned: after two dismissals the rest can be skipped at once (dialog)', async ({ page }) => {
        const errors = trackErrors(page)
        await signIn(page, { awarded: ['first_watch', 'ten_rings', 'caps_shield', 'mjolnir', 'half_way'] }, '/profile')
        const earned = page.getByTestId('badge-earned')
        const skipAll = earned.getByTestId('badge-skip-all')
        const next = earned.getByRole('button', { name: 'Verder kijken' })
        await expect(earned).toBeVisible({ timeout: 8000 })
        await expect(skipAll).toHaveCount(0)
        await next.click()
        await expect(skipAll).toHaveCount(0)
        await next.click()
        await expect(earned.getByRole('heading', { name: 'Het schild van Cap' })).toBeVisible()
        await expect(skipAll).toHaveText('Alles overslaan (3)')
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/badge-skip-all-1280.png` })
        await skipAll.click()
        await expect(earned).toBeHidden()
        // Skipped badges still count as earned.
        await expect(page.locator('[data-testid="profile-badges"] li[data-code="caps_shield"]')).toHaveAttribute('data-earned', 'true')
        expect(errors).toEqual([])
    })

    test('notifications dropdown (qp6sb) marks an item read and opens it', async ({ page }) => {
        const errors = trackErrors(page)
        const stub = await signIn(page, { notifications: notificationRows(), friends: [PENDING_FRIEND] }, '/profile')
        await expect(page.getByTestId('notifications-dot')).toBeVisible()
        await page.getByTestId('notifications-bell').click()
        const menu = page.getByTestId('notifications-menu')
        await expect(menu).toBeVisible()
        await expect(menu.getByTestId('notification-row')).toHaveCount(4)
        await expect(menu.getByTestId('notification-row').first()).toContainText('Mila wil je vriend worden')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase8-notifications-dropdown-1280.png` })

        await menu.getByTestId('notification-row').nth(1).click()
        await expect(page).toHaveURL(/\/profile\/badges$/)
        await expect(menu).toBeHidden()
        await expect.poll(() => stub.notificationPatches.length).toBe(1)
        expect(stub.notificationPatches[0]!.body).toEqual({ read: true })
        expect(stub.notificationPatches[0]!.url).toContain('id=in.%282%29')
        // One unread left (the friend request): the dot stays.
        await page.getByTestId('notifications-bell').click()
        await expect(menu.locator('[data-testid="notification-row"][data-read="false"]')).toHaveCount(1)
        await page.keyboard.press('Escape')
        await expect(menu).toBeHidden()
        expect(errors).toEqual([])
    })
})

test.describe('screenshots', () => {
    test.skip(!SCRATCHPAD, 'set E2E_SCREENSHOT_DIR to write the comparison screenshots')

    const FRIENDS = [
        PENDING_FRIEND,
        { friend_id: '00000000-0000-4000-8000-000000000081', username: 'lotte', display_name: 'Lotte', avatar_url: PANTHER_POSTER, status: 'accepted', incoming: false, created_at: minutesAgo(9000), level_int: 12, xp_total: 5800, experience_mode: 'in_depth', watched_slugs: ['iron-man', 'thor', 'the-avengers', 'black-panther', 'avengers-endgame'] },
        { friend_id: '00000000-0000-4000-8000-000000000082', username: 'noor', display_name: 'Noor', avatar_url: null, status: 'accepted', incoming: false, created_at: minutesAgo(9000), level_int: 7, xp_total: 3200, experience_mode: 'simple', watched_slugs: ['iron-man', 'thor'] },
        { friend_id: '00000000-0000-4000-8000-000000000083', username: 'daan', display_name: 'Daan', avatar_url: null, status: 'accepted', incoming: false, created_at: minutesAgo(9000), level_int: null, xp_total: null, experience_mode: null, watched_slugs: null },
    ]
    const RANKING = {
        friends: [
            { rank: 1, user_id: FRIENDS[1]!.friend_id, username: 'lotte', display_name: 'Lotte', avatar_url: PANTHER_POSTER, xp_total: 5800, level_int: 12, is_self: false },
            { rank: 2, user_id: FRIENDS[2]!.friend_id, username: 'noor', display_name: 'Noor', avatar_url: null, xp_total: 3200, level_int: 7, is_self: false },
            { rank: 3, user_id: USER_ID, username: 'sam_kijkt', display_name: 'Sam', avatar_url: LOKI_POSTER, xp_total: 700, level_int: 2, is_self: true },
        ],
    }
    const EARNED = [{ code: 'first_watch', awarded_at: '2026-11-24T10:00:00Z' }, { code: 'watcher_found', awarded_at: '2026-11-25T10:00:00Z' }]

    for (const width of [390, 1280]) {
        test(`phase 8 screens ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            await signIn(page, { notifications: notificationRows(), friends: FRIENDS, ranking: RANKING, earned: EARNED }, '/profile/badges')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase8-badges-${width}.png`, fullPage: true })
            await page.locator('[data-testid="badge-tile"][data-code="caps_shield"]').click()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase8-badge-sheet-${width}.png` })
            await page.keyboard.press('Escape')
            await page.goto('/notifications')
            await expect(page.getByTestId('notification-row').first()).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase8-notifications-${width}.png`, fullPage: true })
            await page.goto('/friends')
            await expect(page.getByTestId('friend-row').first()).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase8-${width === 390 ? 'friends' : 'community'}-${width}.png`, fullPage: true })
            await page.goto('/leaderboard')
            await expect(page.getByTestId('ranking-row').first()).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase8-ranking-${width}.png`, fullPage: true })
            await page.goto('/settings/notifications')
            await expect(page.getByTestId('toggle-quiz')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase8-notification-settings-${width}.png`, fullPage: true })
            await page.goto('/profile')
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase8-profile-${width}.png`, fullPage: true })
        })

        test(`phase 8 empty states ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            await signIn(page, { notifications: [], friends: [] }, '/notifications')
            await expect(page.getByTestId('notifications-empty')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase8-notifications-empty-${width}.png` })
            await page.goto('/friends')
            await expect(page.getByTestId('friends-empty')).toBeVisible()
            await settle(page)
            await page.screenshot({ path: `${SCRATCHPAD}/phase8-friends-empty-${width}.png` })
        })
    }

})
