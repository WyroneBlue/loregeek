import { createHash } from 'node:crypto'
import type { Page } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { buildContentSecurityPolicy, inlineScriptBodies } from '../../shared/securityHeaders'
import { expect, test } from './fixtures'

/**
 * Phase 15: the Content-Security-Policy from shared/securityHeaders.ts must
 * not break the app. The static E2E server sends no headers, so every HTML
 * document is fetched here and served with the exact header that
 * server/plugins/security-headers.ts adds on the web deploy (inline script
 * hashes + the Supabase origin). Any `securitypolicyviolation` fails the test,
 * including on the 3D screens (three.js / Tres must work without
 * 'unsafe-eval').
 */

async function withCsp(page: Page) {
    await page.route('**/*', async (route) => {
        const request = route.request()
        if (request.resourceType() !== 'document') return route.fallback()
        const response = await route.fetch()
        const body = await response.text()
        const scriptHashes = inlineScriptBodies(body).map(script => createHash('sha256').update(script, 'utf8').digest('base64'))
        const csp = buildContentSecurityPolicy({ supabaseUrl: SUPABASE_STUB_URL, scriptHashes })
        return route.fulfill({ response, body, headers: { ...response.headers(), 'content-security-policy': csp } })
    })
    await page.addInitScript(() => {
        const store = window as unknown as { __cspViolations: string[] }
        store.__cspViolations = []
        document.addEventListener('securitypolicyviolation', (event) => {
            store.__cspViolations.push(`${event.violatedDirective} ${event.blockedURI || '(inline)'} ${event.sourceFile}:${event.lineNumber}:${event.columnNumber}`)
        })
    })
}

async function violations(page: Page): Promise<string[]> {
    return page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations)
}

async function seed(page: Page, extra: Record<string, string> = {}) {
    await page.addInitScript((extra) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const at = '2026-11-26T00:00:00.000Z'
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries: { 'iron-man': { status: 'watched', at } }, ticks: 0 }))
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value)
    }, extra)
}

test.describe('Content-Security-Policy', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    const PAGES: Array<{ path: string, ready: string }> = [
        { path: '/', ready: 'next-up-title' },
        { path: '/timeline', ready: 'timeline-list' },
        { path: '/title/thor', ready: 'title-heading' },
        { path: '/login', ready: 'login-submit' },
        { path: '/explore', ready: 'explore-hub' },
    ]

    for (const { path, ready } of PAGES) {
        test(`${path} runs without CSP violations`, async ({ page }) => {
            const errors: string[] = []
            page.on('pageerror', err => errors.push(err.message))
            await withCsp(page)
            await seed(page)
            await page.goto(path)
            await expect(page.getByTestId(ready)).toBeVisible()
            await page.waitForTimeout(300)
            expect(await violations(page)).toEqual([])
            expect(errors).toEqual([])
        })
    }

    test('3D views (three.js) run without CSP violations', async ({ page }) => {
        await withCsp(page)
        await seed(page, { 'loregeek:timeline-view': '"3d"', 'loregeek:locale': '"nl"' })
        await page.goto('/explore')
        const webgl = await page.evaluate(() => {
            const canvas = document.createElement('canvas')
            return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
        })
        test.skip(!webgl, 'no WebGL in this headless browser: the three.js chunk never loads')
        await page.goto('/timeline')
        await expect(page.getByTestId('timeline-3d')).toBeVisible()
        await expect(page.locator('canvas')).toHaveCount(1)
        await page.waitForTimeout(1500)
        expect(await violations(page)).toEqual([])
        // Werelden is gone: a world and the globe render on the location screens.
        await page.goto('/location/asgard?from=thor')
        await expect(page.getByTestId('location-screen')).toHaveAttribute('data-scene', 'world')
        await expect(page.locator('canvas')).toHaveCount(1)
        await page.waitForTimeout(1500)
        expect(await violations(page)).toEqual([])
        await page.goto('/location/new-york-sanctum?from=the-avengers')
        await expect(page.getByTestId('location-screen')).toHaveAttribute('data-scene', 'earth')
        await expect(page.locator('canvas')).toHaveCount(1)
        await page.waitForTimeout(1500)
        expect(await violations(page)).toEqual([])
    })
})
