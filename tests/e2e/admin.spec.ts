import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Page, Request, Route } from '@playwright/test'
import { expect, test } from './fixtures'
import { EMAIL, freshDevice, stubSupabase, trackErrors } from './supabaseStub'

/**
 * Phase 14: admin. Supabase and every /api/admin route are stubbed; the
 * server decides admin access (/api/admin/me), so a non-admin is blocked
 * and never loads admin data. Dutch copy (the frames are Dutch).
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const NL = { 'loregeek:locale': '"nl"' }
const settle = (page: Page) => page.waitForTimeout(300)
const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

interface CatalogTitle {
    slug: string
    title: string
    type: string
    phase: string | null
    saga: string | null
    release_date: string
    release_status: string
    canon_level: string
    poster_url?: string | null
    backdrop_url?: string | null
    trailer_url?: string | null
    overview: string | null
    runtime_minutes: number | null
    tmdb_id: number
    chronology_index: number
    story_order: number
    story_year: string
    streaming_platform: string | null
    mcu_relevance_score: number
    retcon_notes: string | null
    universe_code?: string
}

const readTitles = (file: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, `../../data/${file}`), 'utf8')) as CatalogTitle[]

/** DB-shaped title rows (as GET /api/admin/titles returns them). */
function titleRows() {
    const titles = [...readTitles('mcu-titles.json'), ...readTitles('multiverse-titles.json')]
    return titles.map((title, index) => ({
        id: index + 1,
        franchise_id: 1,
        tmdb_id: title.tmdb_id,
        type: title.type,
        title: title.title,
        slug: title.slug,
        release_date: title.release_date,
        release_status: title.release_status,
        chronology_index: title.chronology_index,
        story_year: title.story_year,
        story_order: title.story_order,
        // Agent Carter as in the frame (lIdMV): 'Pre-Phase 1' is an editorial warning, not an error.
        phase: title.slug === 'agent-carter' ? 'Pre-Phase 1' : title.phase,
        saga: title.saga,
        universe_code: title.universe_code ?? null,
        series_key: null,
        season_number: null,
        poster_url: title.poster_url ?? null,
        backdrop_url: title.backdrop_url ?? null,
        trailer_url: title.trailer_url ?? null,
        streaming_url: null,
        streaming_platform: title.streaming_platform,
        overview: title.overview,
        runtime_minutes: title.runtime_minutes,
        canon_level: title.canon_level,
        mcu_relevance_score: title.mcu_relevance_score,
        retcon_notes: title.retcon_notes,
    }))
}

const TITLES = titleRows()
const idOf = (slug: string) => TITLES.find(title => title.slug === slug)!.id

const OVERVIEW = {
    counts: { titles: 95, mcuTitles: 68, multiverseTitles: 27, reviewsToCheck: 3, quizQuestions: 35, badges: 17, providers: 10 },
    attention: {
        reviewsFlaggedByAi: 2,
        reviewsReported: 1,
        titlesWithoutPoster: 34,
        mcuTitlesWithoutPoster: 7,
        multiverseTitlesWithoutPoster: 27,
        mcuTitlesWithRecap: 20,
        mcuTitlesWithoutRecap: 48,
        locationsWithoutSafeText: 49,
    },
    recentChanges: [
        { id: 2, entity: 'titles', entityId: '68', action: 'update', summary: 'update title avengers-doomsday', createdAt: new Date(Date.now() - 86_400_000).toISOString(), admin: 'admin' },
        { id: 1, entity: 'titles', entityId: '67', action: 'update', summary: 'update title thunderbolts', createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString(), admin: 'admin' },
    ],
}

const SUMMARIES = [
    { id: 1, title_id: idOf('thor'), status: 'published', summary_text: 'Thor wordt uit Asgard verbannen naar de Aarde nadat hij arrogant een oorlog dreigt te starten met de Frost Giants.', prerequisite_title_ids: null, key_characters: ['Thor', 'Loki'], key_events: ['Thor verliest zijn krachten en Mjolnir', 'Loki ontdekt dat hij een Frost Giant is'], spoiler_level: 'safe', updated_at: '2026-11-20T10:00:00Z', titles: { title: 'Thor' } },
    { id: 2, title_id: idOf('the-avengers'), status: 'published', summary_text: 'De Avengers komen samen.', prerequisite_title_ids: [idOf('thor')], key_characters: null, key_events: null, spoiler_level: 'safe', updated_at: '2026-11-20T10:00:00Z', titles: { title: 'The Avengers' } },
]

const CONFIG = [
    { key: 'features', value: { quizzes_enabled: true, leaderboard_enabled: true, friends_enabled: true, tickets_enabled: true, notifications_enabled: true }, description: 'Feature flags', updated_at: null },
    { key: 'experience_modes', value: { simple: { label: 'Kernfilms', description: 'Alleen de films die het grote verhaal vertellen' }, in_depth: { label: 'Hoofdverhaal', description: 'De films plus de series die ertoe doen' }, extreme: { label: 'Alles', description: 'Ook Agents of S.H.I.E.L.D. en de Netflix-series' } }, description: null, updated_at: null },
    { key: 'spoilerguard_download_url', value: '', description: null, updated_at: null },
    { key: 'theme', value: {}, description: null, updated_at: null },
    { key: 'badge_icons', value: {}, description: null, updated_at: null },
]

const REVIEWS = [
    { id: 11, user_id: 'u1', title_id: idOf('avengers-endgame'), body: 'Ik kan niet geloven dat Tony aan het eind [...]', locale: 'nl', status: 'flagged', contains_spoilers: true, moderation: { source: 'ai', reason: 'mogelijk ongepast taalgebruik' }, report_count: 0, created_at: '2026-11-25T10:00:00Z', titles: { title: 'Avengers: Endgame' }, profiles: { username: 'jesse', display_name: 'Jesse' } },
    { id: 12, user_id: 'u2', title_id: idOf('thor'), body: 'Kijk liever op mijn site www.[...]', locale: 'nl', status: 'pending', contains_spoilers: false, moderation: null, report_count: 1, created_at: '2026-11-25T09:00:00Z', titles: { title: 'Thor' }, profiles: { username: 'anoniem_42', display_name: null } },
]

interface AdminStub {
    writes: Array<{ method: string, path: string, body: unknown }>
    adminRequests: string[]
}

/** Stubs /api/admin/** (and the TMDB enrich route). `admin: false` makes /api/admin/me answer 403. */
async function stubAdminApi(page: Page, options: { admin?: boolean } = {}): Promise<AdminStub> {
    const stub: AdminStub = { writes: [], adminRequests: [] }
    const admin = options.admin ?? true
    await page.route(/\/api\/(admin|tmdb)\//, async (route) => {
        const request: Request = route.request()
        const url = new URL(request.url())
        const path = url.pathname
        const method = request.method()
        stub.adminRequests.push(`${method} ${path}`)
        if (path === '/api/admin/me') return admin ? json(route, 200, { isAdmin: true, id: 'admin', email: EMAIL }) : json(route, 403, { statusCode: 403, message: 'Forbidden' })
        if (!admin) return json(route, 403, { statusCode: 403, message: 'Forbidden' })
        if (method !== 'GET') {
            const body = request.postDataJSON() as Record<string, unknown> | null
            stub.writes.push({ method, path, body })
            if (path.startsWith('/api/admin/titles/')) {
                const row = TITLES.find(title => title.id === Number(path.split('/').pop()))
                return json(route, 200, { data: { ...row, ...body }, warnings: [] })
            }
            if (path === '/api/admin/recaps/draft') {
                return json(route, 200, { data: { ...SUMMARIES[0], id: 99, status: 'draft', summary_text: 'Concepttekst van de AI over Thor.', titles: undefined }, generated: true, warnings: [] })
            }
            if (path.startsWith('/api/admin/config/')) return json(route, 200, { data: { key: path.split('/').pop(), value: body?.value }, warnings: [] })
            return json(route, 200, { data: body ?? {}, warnings: [] })
        }
        const lists: Record<string, unknown> = {
            '/api/admin/overview': OVERVIEW,
            '/api/admin/titles': TITLES,
            '/api/admin/summaries': SUMMARIES,
            '/api/admin/config': CONFIG,
            '/api/admin/reviews': REVIEWS,
            '/api/admin/quizzes': [],
            '/api/admin/badges': [],
            '/api/admin/providers': [],
        }
        return json(route, 200, lists[path] ?? [])
    })
    return stub
}

/** Signs in through the login form, then lands on `redirect`. */
async function signIn(page: Page, redirect: string) {
    await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }), ...NL })
    await stubSupabase(page, { username: 'beheerder', profile: { display_name: 'Beheer' } })
    await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
    await page.getByLabel('E-mailadres').fill(EMAIL)
    await page.getByLabel('Wachtwoord', { exact: true }).fill('right-password')
    await page.getByTestId('login-submit').click()
}

test.describe('admin 1280', () => {
    test.use({ viewport: { width: 1280, height: 800 } })

    test('a guest is sent to login; a signed-in non-admin gets a 404 without admin data', async ({ page }) => {
        const errors = trackErrors(page)
        await freshDevice(page, NL)
        await page.goto('/admin')
        await expect(page).toHaveURL(/\/login\?redirect=(%2F|\/)admin$/)

        const stub = await stubAdminApi(page, { admin: false })
        await signIn(page, '/admin/titles')
        await expect(page.getByTestId('error-page')).toBeVisible()
        await expect(page.getByTestId('error-page')).toHaveAttribute('data-status', '404')
        await expect(page.getByTestId('admin-sidebar')).toHaveCount(0)
        await expect(page.getByTestId('admin-titles')).toHaveCount(0)
        expect(stub.adminRequests).toEqual(['GET /api/admin/me'])
        expect(errors).toEqual([])
    })

    test('overview and titles list match the frames', async ({ page }) => {
        const errors = trackErrors(page)
        await stubAdminApi(page)
        await signIn(page, '/admin')
        await expect(page.getByTestId('admin-attention')).toBeVisible()
        await expect(page.getByText('3 reviews wachten op controle')).toBeVisible()
        await expect(page.getByText('48 titels zonder recap')).toBeVisible()
        await expect(page.getByTestId('admin-nav-reviews')).toContainText('3')
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase14-overview-1280.png`, fullPage: true })

        await page.getByTestId('admin-nav-titles').click()
        await expect(page.getByTestId('admin-titles-table')).toBeVisible()
        await expect(page.getByTestId('admin-title-row-agent-carter')).toContainText('Fase klopt niet')
        await page.getByTestId('admin-titles-search').fill('agent')
        await expect(page.getByTestId('admin-title-row-iron-man')).toHaveCount(0)
        await page.getByTestId('admin-titles-search').fill('')
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase14-titles-1280.png`, fullPage: true })
        expect(errors).toEqual([])
    })

    test('title edit: a bad value is an inline error, an editorial rule only warns and still saves', async ({ page }) => {
        const errors = trackErrors(page)
        const stub = await stubAdminApi(page)
        const id = idOf('agent-carter')
        await signIn(page, `/admin/titles/${id}`)
        const form = page.getByTestId('admin-title-form')
        await expect(form).toBeVisible()

        // Editorial warning (Pre-Phase 1 for a 2015 release): banner + under the field, not blocking.
        await expect(page.getByTestId('admin-title-warning-banner')).toContainText('1 waarschuwing')
        await expect(form.locator('[data-field="phase"] [data-field-warning]')).toContainText('Release in 2015 valt meestal in Fase 2')
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase14-title-edit-1280.png`, fullPage: true })

        // Hard validation: a bad slug blocks saving and shows an inline error; nothing is sent.
        await form.getByLabel('Slug').fill('Agent Carter!')
        await page.getByTestId('admin-title-save').click()
        await expect(form.locator('[data-field="slug"] [data-field-error]')).toContainText('Alleen kleine letters')
        await expect(form.getByLabel('Slug')).toHaveAttribute('aria-invalid', 'true')
        await expect(page.getByTestId('admin-title-error-banner')).toBeVisible()
        expect(stub.writes).toEqual([])

        // Fix it: the save goes through with the warning still there.
        await form.getByLabel('Slug').fill('agent-carter')
        await page.getByTestId('admin-title-save').click()
        await expect.poll(() => stub.writes.length).toBe(1)
        expect(stub.writes[0]!.method).toBe('PUT')
        expect(stub.writes[0]!.path).toBe(`/api/admin/titles/${id}`)
        expect(stub.writes[0]!.body).toMatchObject({ slug: 'agent-carter', phase: 'Pre-Phase 1', title: 'Agent Carter' })
        await expect(page.getByText('Opgeslagen')).toBeVisible()
        await expect(page.getByTestId('admin-title-error-banner')).toHaveCount(0)
        expect(errors).toEqual([])
    })

    test('turning a feature flag off asks first and only then sends the request', async ({ page }) => {
        const errors = trackErrors(page)
        const stub = await stubAdminApi(page)
        await signIn(page, '/admin/settings')
        const quiz = page.getByTestId('admin-flag-toggle-quizzes_enabled')
        await expect(quiz).toHaveAttribute('aria-checked', 'true')
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase14-settings-1280.png`, fullPage: true })

        // Cancel: nothing is sent, the flag stays on.
        await quiz.click()
        const dialog = page.getByTestId('admin-flag-confirm')
        await expect(dialog).toBeVisible()
        await expect(dialog).toContainText('Quiz uitzetten voor iedereen?')
        await dialog.getByTestId('admin-confirm-cancel').click()
        await expect(dialog).toBeHidden()
        expect(stub.writes).toEqual([])
        await expect(quiz).toHaveAttribute('aria-checked', 'true')

        // Confirm: now the request goes out with the flag off.
        await quiz.click()
        await expect(dialog).toBeVisible()
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase14-settings-flag-dialog-1280.png`, fullPage: true })
        expect(stub.writes).toEqual([])
        await dialog.getByTestId('admin-confirm-ok').click()
        await expect.poll(() => stub.writes.length).toBe(1)
        expect(stub.writes[0]).toMatchObject({ method: 'PUT', path: '/api/admin/config/features', body: { value: { quizzes_enabled: false, leaderboard_enabled: true } } })
        await expect(quiz).toHaveAttribute('aria-checked', 'false')

        // Turning it back on needs no confirmation.
        await quiz.click()
        await expect.poll(() => stub.writes.length).toBe(2)
        await expect(dialog).toBeHidden()
        expect(errors).toEqual([])
    })

    test('recaps: "Concept laten schrijven" stores a draft', async ({ page }) => {
        const errors = trackErrors(page)
        const stub = await stubAdminApi(page)
        await signIn(page, '/admin/recaps')
        await page.getByTestId('admin-recap-item-thor').click()
        const editor = page.getByTestId('admin-recap-editor')
        await expect(editor).toContainText('Thor')
        await expect(page.getByTestId('admin-recap-status')).toHaveText('Gepubliceerd')
        await settle(page)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase14-recaps-1280.png`, fullPage: true })

        await page.getByTestId('admin-recap-draft').click()
        await expect.poll(() => stub.writes.length).toBe(1)
        expect(stub.writes[0]).toMatchObject({ method: 'POST', path: '/api/admin/recaps/draft', body: { title_id: idOf('thor'), status: 'draft' } })
        // Stored as a draft: the published version stays, the editor now shows the draft.
        await expect(page.getByTestId('admin-recap-status')).toHaveText('Concept')
        await expect(page.getByTestId('admin-recap-draft-note')).toBeVisible()
        await expect(page.getByTestId('admin-recap-publish')).toBeVisible()
        await expect(editor.getByLabel('Samenvatting')).toHaveValue('Concepttekst van de AI over Thor.')
        expect(errors).toEqual([])
    })

    test('reviews show contains_spoilers and moderate with approve/reject', async ({ page }) => {
        const errors = trackErrors(page)
        const stub = await stubAdminApi(page)
        await signIn(page, '/admin/reviews')
        await expect(page.getByTestId('admin-reviews-tab-toCheck')).toContainText('Te controleren · 2')
        await expect(page.getByTestId('admin-review-11').getByTestId('admin-review-spoilers')).toBeVisible()
        await expect(page.getByTestId('admin-review-12').getByTestId('admin-review-spoilers')).toHaveCount(0)
        await page.getByTestId('admin-review-approve-11').click()
        await expect.poll(() => stub.writes.length).toBe(1)
        expect(stub.writes[0]).toMatchObject({ method: 'PUT', path: '/api/admin/reviews/11', body: { status: 'approved' } })
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase14-reviews-1280.png`, fullPage: true })
        expect(errors).toEqual([])
    })
})

test.describe('admin 768', () => {
    test.use({ viewport: { width: 768, height: 1024 } })

    test('the admin stays usable on a tablet', async ({ page }) => {
        await stubAdminApi(page)
        await signIn(page, `/admin/titles/${idOf('agent-carter')}`)
        await expect(page.getByTestId('admin-sidebar')).toBeVisible()
        await expect(page.getByTestId('admin-title-save')).toBeVisible()
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow).toBeLessThanOrEqual(0)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase14-title-edit-768.png`, fullPage: true })
    })
})
