import type { Page, Route } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'

/**
 * Shared Supabase stubs for E2E (GoTrue session, profiles table and the
 * username RPC). No real backend is involved. Moved out of
 * auth-onboarding.spec.ts in phase 5 so the profile/settings specs reuse it.
 */

export const USER_ID = '00000000-0000-4000-8000-000000000042'
export const EMAIL = 'sam@example.com'

function base64url(value: unknown): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url')
}

export function fakeSession() {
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

export interface AuthStub {
    /** Rows written to profiles (PATCH bodies). */
    patches: Array<Record<string, unknown>>
    /** Names checked with fn_username_available. */
    checked: string[]
}

/**
 * Stubs GoTrue and the profiles table. `wrongPassword` makes the password
 * grant fail with invalid_credentials; `taken` names are unavailable.
 */
export async function stubSupabase(page: Page, options: { wrongPassword?: boolean, username?: string | null, taken?: string[], profile?: Record<string, unknown> } = {}): Promise<AuthStub> {
    const stub: AuthStub = { patches: [], checked: [] }
    const profile = {
        id: USER_ID,
        experience_mode: 'in_depth',
        spoiler_mode: 'smart',
        here_title_id: null,
        username: options.username ?? null,
        display_name: null,
        ...options.profile,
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
export async function freshDevice(page: Page, extra: Record<string, string> = {}) {
    await page.addInitScript((extra) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value)
    }, extra)
}

export function trackErrors(page: Page) {
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    return errors
}
