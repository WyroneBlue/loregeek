import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Page, Route } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { expect, test } from './fixtures'
import { EMAIL, freshDevice, stubSupabase, trackErrors } from './supabaseStub'

/**
 * "Jouw verhaal" (design: RECAP · JOUW VERHAAL): the AI story tab, the
 * per-title tab, the row on the title page and every state of the story.
 * /api/summary/status and /api/summary/generate are stubbed; the static e2e
 * build has no server routes. Example from the user: Infinity War with Age
 * of Ultron and Black Panther missed.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const NL = { 'loregeek:locale': '"nl"' }
const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const TITLES = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/mcu-titles.json'), 'utf8')) as Array<{ slug: string }>
const TITLE_ID = new Map(TITLES.map((title, i) => [title.slug, i + 1]))

const IW = 'avengers-infinity-war'
const MISSED = ['avengers-age-of-ultron', 'black-panther']
/** Infinity War's chain except the two missed titles. */
const WATCHED = ['iron-man', 'thor', 'captain-america-the-first-avenger', 'the-avengers', 'thor-the-dark-world', 'captain-america-the-winter-soldier', 'guardians-of-the-galaxy', 'ant-man', 'captain-america-civil-war', 'doctor-strange', 'thor-ragnarok']

const STORY = {
    status: 'ok',
    cached: false,
    story: {
        segments: [
            { kind: 'seen', slugs: ['the-avengers', 'captain-america-the-winter-soldier', 'guardians-of-the-galaxy'], text: 'Je weet nog hoe Loki New York aanviel.' },
            { kind: 'missed', slugs: ['avengers-age-of-ultron'], text: 'Tony bouwt Ultron, en uit de Mind Stone ontstaat Vision.' },
            { kind: 'seen', slugs: ['captain-america-civil-war', 'doctor-strange', 'thor-ragnarok'], text: 'De Sokovia Accords dreven de Avengers uit elkaar.' },
            { kind: 'missed', slugs: ['black-panther'], text: 'T\'Challa wordt koning van Wakanda.' },
        ],
        missed: MISSED,
        notCovered: [],
    },
}

interface StoryStub {
    bodies: Array<Record<string, unknown>>
    /** Responses in order; the last one repeats. */
    replies: Array<{ status: number, body: unknown }>
}

async function stubRecapApi(page: Page, available: boolean, replies: StoryStub['replies'] = [{ status: 200, body: STORY }]): Promise<StoryStub> {
    const stub: StoryStub = { bodies: [], replies }
    await page.route('**/api/summary/status', route => json(route, 200, { available }))
    await page.route('**/api/summary/generate', (route) => {
        stub.bodies.push(route.request().postDataJSON() as Record<string, unknown>)
        const reply = stub.replies.length > 1 ? stub.replies.shift()! : stub.replies[0]!
        return json(route, reply.status, reply.body)
    })
    return stub
}

async function signIn(page: Page, redirect: string) {
    await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }), ...NL })
    await stubSupabase(page, { username: 'sam_kijkt', profile: { display_name: 'Sam' } })
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/titles**`, route => json(route, 200, [...TITLE_ID].map(([slug, id]) => ({ id, slug }))))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/progress**`, (route) => {
        if (route.request().method() !== 'GET') return route.fulfill({ status: 201, body: '' })
        return json(route, 200, WATCHED.map(slug => ({ title_id: TITLE_ID.get(slug), status: 'watched', updated_at: '2026-11-20T10:00:00Z' })))
    })
    await page.route('**/api/badges/evaluate', route => json(route, 200, { awarded: [], earned: [] }))
    await page.route('**/api/tmdb/**', route => json(route, 200, { directors: [], cast: [], episodeCount: null, videos: [] }))
    await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
    await page.getByLabel('E-mailadres').fill(EMAIL)
    await page.getByLabel('Wachtwoord', { exact: true }).fill('right-password')
    await page.getByTestId('login-submit').click()
    await expect(page).toHaveURL(new RegExp(`${redirect.replace(/[/?]/g, '\\$&')}$`))
}

async function guest(page: Page, watched: readonly string[]) {
    const at = '2026-11-24T10:00:00.000Z'
    await freshDevice(page, { ...NL, 'loregeek:progress': JSON.stringify({ v: 1, entries: Object.fromEntries(watched.map(slug => [slug, { status: 'watched', at }])), ticks: 0 }) })
    await page.route('**/api/tmdb/**', route => json(route, 200, { directors: [], cast: [], episodeCount: null, videos: [] }))
}

const recap = (page: Page) => page.getByTestId('recap-sheet')
const shot = (page: Page, name: string) => (SCRATCHPAD ? page.screenshot({ path: `${SCRATCHPAD}/recap-${name}.png` }) : Promise.resolve())

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('signed in with AI: the row, the story with seen/missed chips, then per title; reopening starts on the story', async ({ page }) => {
        const errors = trackErrors(page)
        const stub = await stubRecapApi(page, true)
        await signIn(page, `/title/${IW}`)

        await expect(page.getByTestId('open-recap')).toContainText(/Jouw verhaal · 2 gemist · \d+ min/)
        await page.getByTestId('open-recap').click()
        const sheet = recap(page)
        await expect(sheet).toHaveAttribute('data-tab', 'story')
        await expect(sheet.getByRole('radio', { name: 'Jouw verhaal' })).toHaveAttribute('aria-checked', 'true')
        const story = sheet.getByTestId('recap-story')
        await expect(story.locator('section')).toHaveCount(4)
        await expect(story.locator('section').nth(1)).toHaveAttribute('data-kind', 'missed')
        await expect(story.locator('section').nth(1)).toContainText('Gemist')
        await expect(story.locator('section').nth(1)).toContainText('Avengers: Age of Ultron')
        await expect(story.locator('section').nth(0)).toContainText('Gezien')
        await expect(story).toContainText('Bevat spoilers van 2 titels die je nog niet zag: Avengers: Age of Ultron en Black Panther.')
        await expect(sheet.getByTestId('recap-note')).toContainText('Geschreven met AI op basis van onze recaps.')
        expect(stub.bodies).toEqual([{ slug: IW, locale: 'nl' }])
        await shot(page, 'story-390')

        await sheet.getByRole('radio', { name: 'Per titel' }).click()
        await expect(sheet).toHaveAttribute('data-tab', 'per_title')
        await sheet.getByRole('button', { name: /Alleen gemist · 2/ }).click()
        await expect(sheet.getByTestId('recap-items').getByRole('heading')).toHaveText(['Avengers: Age of Ultron', 'Black Panther'])

        await sheet.getByRole('button', { name: 'Klaar' }).click()
        await page.getByTestId('open-recap').click()
        await expect(recap(page)).toHaveAttribute('data-tab', 'story')
        expect(errors).toEqual([])
    })

    test('AI off: no tabs, only the per-title list; the row says so', async ({ page }) => {
        const stub = await stubRecapApi(page, false)
        await signIn(page, `/title/${IW}`)
        await expect(page.getByTestId('open-recap')).toContainText(/Per titel · \d+ recaps · \d+ min/)
        await page.getByTestId('open-recap').click()
        await expect(recap(page)).toHaveAttribute('data-tab', 'per_title')
        await expect(recap(page).getByTestId('recap-tabs')).toHaveCount(0)
        await expect(recap(page).getByTestId('recap-items')).toBeVisible()
        expect(stub.bodies).toEqual([])
    })

    test('guest with AI on: the story tab asks to sign in, per title still works', async ({ page }) => {
        const stub = await stubRecapApi(page, true)
        await guest(page, WATCHED)
        await page.goto(`/title/${IW}`)
        await page.getByTestId('open-recap').click()
        const sheet = recap(page)
        await expect(sheet.getByTestId('recap-story-guest')).toContainText('Log in voor jouw verhaal')
        await expect(sheet.getByRole('link', { name: 'Inloggen' })).toHaveAttribute('href', /\/login\?redirect=/)
        await shot(page, 'guest-390')
        await sheet.getByTestId('recap-to-per-title').click()
        await expect(sheet).toHaveAttribute('data-tab', 'per_title')
        expect(stub.bodies).toEqual([])
    })

    test('a failed story offers a retry; the daily limit does not', async ({ page }) => {
        await stubRecapApi(page, true, [
            { status: 502, body: { statusCode: 502, data: { code: 'ai_failed' } } },
            { status: 200, body: STORY },
        ])
        await signIn(page, `/title/${IW}`)
        await page.getByTestId('open-recap').click()
        const failed = recap(page).getByTestId('recap-story-failed')
        await expect(failed).toContainText('Je verhaal lukt nu even niet')
        await failed.getByRole('button', { name: 'Opnieuw proberen' }).click()
        await expect(recap(page).getByTestId('recap-story').locator('section')).toHaveCount(4)

        await page.unroute('**/api/summary/generate')
        await page.route('**/api/summary/generate', route => json(route, 429, { statusCode: 429, data: { code: 'ai_quota_exceeded' } }))
        await recap(page).getByRole('button', { name: 'Klaar' }).click()
        await page.getByTestId('open-recap').click()
        const quota = recap(page).getByTestId('recap-story-quota')
        await expect(quota).toContainText('Je verhalen voor vandaag zijn op')
        await expect(quota.getByRole('button', { name: 'Opnieuw proberen' })).toHaveCount(0)
    })

    test('offline: the story saved on this device, with its date', async ({ page, context }) => {
        await stubRecapApi(page, true)
        await signIn(page, `/title/${IW}`)
        await page.getByTestId('open-recap').click()
        await expect(recap(page).getByTestId('recap-story')).toBeVisible()
        await recap(page).getByRole('button', { name: 'Klaar' }).click()

        await context.setOffline(true)
        await page.getByTestId('open-recap').click()
        await expect(recap(page).getByTestId('recap-story').locator('section')).toHaveCount(4)
        await expect(recap(page).getByTestId('recap-note')).toContainText('Bewaard verhaal van')
        await context.setOffline(false)
    })
})

test.describe('clips in the story', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('a missed segment shows its official clip; a segment without clips shows none', async ({ page }) => {
        await stubRecapApi(page, true, [{ status: 200, body: { ...STORY, story: {
            segments: [
                { kind: 'seen', slugs: ['the-avengers'], text: 'Je weet nog hoe Loki New York aanviel.' },
                { kind: 'missed', slugs: ['avengers-infinity-war'], text: 'Thanos verzamelt de Stones en knipt.' },
            ],
            missed: ['avengers-infinity-war'],
            notCovered: [],
        } } }])
        await page.route(/youtube-nocookie\.com/, route => route.fulfill({ status: 200, contentType: 'text/html', body: '' }))
        await signIn(page, '/title/avengers-endgame')
        await page.getByTestId('open-recap').click()
        const story = recap(page).getByTestId('recap-story')
        await expect(story.locator('section').nth(0).getByTestId('clip-list')).toHaveCount(0)
        const missed = story.locator('section').nth(1)
        await missed.getByRole('button', { name: 'Speel clip: Thanos knipt met zijn vingers' }).click()
        await expect(missed.getByTestId('video-iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/8BLyXCJis_I/)
        await expect(recap(page).getByTestId('recap-note')).toContainText('Clips van officiële kanalen op YouTube.')

        await recap(page).getByRole('radio', { name: 'Per titel' }).click()
        await expect(recap(page).getByTestId('video-iframe')).toHaveCount(0)
    })
})

test.describe('desktop 1280', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('the story in the dialog', async ({ page }) => {
        await stubRecapApi(page, true)
        await signIn(page, `/title/${IW}`)
        await page.getByTestId('open-recap').click()
        await expect(recap(page)).toHaveAttribute('data-variant', 'dialog')
        await expect(recap(page).getByTestId('recap-story').locator('section')).toHaveCount(4)
        await shot(page, 'story-1280')
    })
})
