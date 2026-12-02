import { expect, type Page, type Route } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { EMAIL, freshDevice, stubSupabase } from './supabaseStub'

/**
 * The ten core screens of the phase 15 passes (axe in a11y.spec.ts, the
 * real-font screenshots in fonts-screens.spec.ts), each with the steps that
 * open it. Supabase and our TMDB routes are stubbed per screen. `locale`
 * picks the interface language (English by default, like a fresh device).
 */

export type ScreenLocale = 'en' | 'nl'

const THREE_WATCHED = { 'iron-man': 'watched', 'the-incredible-hulk': 'watched', 'iron-man-2': 'watched' } as const
const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const localeKeys = (locale: ScreenLocale): Record<string, string> => (locale === 'en' ? {} : { 'loregeek:locale': JSON.stringify(locale) })

async function seedGuest(page: Page, locale: ScreenLocale) {
    const at = '2026-11-24T10:00:00.000Z'
    const entries = Object.fromEntries(Object.entries(THREE_WATCHED).map(([slug, status]) => [slug, { status, at }]))
    await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries, ticks: 0 }), ...localeKeys(locale) })
}

async function stubTmdb(page: Page) {
    await page.route('**/api/tmdb/*/credits**', route => json(route, 200, { directors: ['Kenneth Branagh'], cast: ['Chris Hemsworth', 'Natalie Portman'], episodeCount: null }))
    await page.route('**/api/tmdb/*/videos**', route => json(route, 200, { videos: [{ key: 'trailer0001', name: 'Official Trailer', site: 'YouTube', type: 'Trailer', official: true }] }))
}

/** Signs in through the login form with a profile that has a username and three watched titles. */
async function signIn(page: Page, redirect: string, locale: ScreenLocale) {
    await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }), ...localeKeys(locale) })
    await stubSupabase(page, { username: 'sam_kijkt', profile: { display_name: 'Sam', xp_total: 700, created_at: '2026-07-01T10:00:00Z' } })
    const ids = Object.keys(THREE_WATCHED).map((slug, index) => ({ id: index + 1, slug }))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/titles**`, route => json(route, 200, ids))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/progress**`, (route) => {
        if (route.request().method() !== 'GET') return route.fulfill({ status: 204, body: '' })
        return json(route, 200, ids.map(row => ({ title_id: row.id, status: 'watched', updated_at: '2026-11-20T10:00:00Z' })))
    })
    await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
    await page.getByLabel(locale === 'nl' ? 'E-mailadres' : 'Email address').fill(EMAIL)
    await page.getByLabel(locale === 'nl' ? 'Wachtwoord' : 'Password', { exact: true }).fill('right-password')
    await page.getByTestId('login-submit').click()
    await expect(page).toHaveURL(new RegExp(`${redirect.replace(/\//g, '\\/')}$`))
}

export interface Screen {
    name: string
    open: (page: Page, locale?: ScreenLocale) => Promise<void>
}

export const SCREENS: Screen[] = [
    {
        name: 'home',
        open: async (page, locale = 'en') => {
            await seedGuest(page, locale)
            await page.goto('/')
            await expect(page.getByTestId('next-up-title')).toBeVisible()
        },
    },
    {
        name: 'timeline',
        open: async (page, locale = 'en') => {
            await seedGuest(page, locale)
            await page.goto('/timeline')
            await expect(page.getByTestId('timeline-list')).toBeVisible()
        },
    },
    {
        name: 'title',
        open: async (page, locale = 'en') => {
            await seedGuest(page, locale)
            await stubTmdb(page)
            await page.goto('/title/thor')
            await expect(page.getByTestId('title-heading')).toHaveText('Thor')
        },
    },
    {
        name: 'recap',
        open: async (page, locale = 'en') => {
            await seedGuest(page, locale)
            await stubTmdb(page)
            await page.goto('/title/the-avengers')
            await page.getByTestId('open-recap').click()
            await expect(page.getByTestId('recap-items')).toBeVisible()
        },
    },
    {
        name: 'login',
        open: async (page, locale = 'en') => {
            await freshDevice(page, localeKeys(locale))
            await page.goto('/login')
            await expect(page.getByTestId('login-submit')).toBeVisible()
        },
    },
    {
        name: 'onboarding-2',
        open: async (page, locale = 'en') => {
            await freshDevice(page, localeKeys(locale))
            await page.goto('/onboarding?step=2')
            await expect(page.getByTestId('onboarding-step-2')).toBeVisible()
        },
    },
    {
        name: 'profile',
        open: async (page, locale = 'en') => {
            await signIn(page, '/profile', locale)
        },
    },
    {
        name: 'settings',
        open: async (page, locale = 'en') => {
            await signIn(page, '/settings', locale)
        },
    },
    {
        name: 'explore',
        open: async (page, locale = 'en') => {
            await seedGuest(page, locale)
            await page.goto('/explore')
            await expect(page.getByTestId('explore-hub')).toBeVisible()
        },
    },
    {
        name: 'search',
        open: async (page, locale = 'en') => {
            await seedGuest(page, locale)
            await page.goto('/search?q=iron')
            await expect(page.getByRole('main')).toContainText('Iron Man 3')
        },
    },
]
