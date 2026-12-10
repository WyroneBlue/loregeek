import type { Page } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { expect, test } from './fixtures'

/**
 * Phase 14: admin edits in the `titles` table show in the app after a reload.
 * The bundled data renders first and stays the fallback. Supabase is stubbed:
 * page routes win over the fixture's catch-all stub.
 */

const EDITED_SYNOPSIS = 'Edited by an admin: a brand new synopsis.'
const OVERLAY_HOST = `${SUPABASE_STUB_URL}/rest/v1/titles**`

async function freshDevice(page: Page) {
    await page.addInitScript(() => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
    })
}

function trackErrors(page: Page) {
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    return errors
}

test.describe('catalog DB overlay', () => {
    test('an admin edit (synopsis, runtime) shows after reload, behind the spoiler cover', async ({ page }) => {
        const errors = trackErrors(page)
        await freshDevice(page)
        let requests = 0
        await page.route(OVERLAY_HOST, (route) => {
            requests++
            return route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify([{ slug: 'iron-man-2', overview: EDITED_SYNOPSIS, runtime_minutes: 177 }]),
            })
        })
        await page.goto('/title/iron-man-2')
        await expect(page.getByTestId('synopsis-cover')).toContainText('You haven\'t watched 2 earlier titles yet.')
        // The edited synopsis is still not in the DOM while the title is spoiler-covered.
        await expect(page.getByTestId('synopsis')).toHaveCount(0)
        expect(await page.content()).not.toContain(EDITED_SYNOPSIS)

        await page.reload()
        await expect(page.getByTestId('synopsis-cover')).toBeVisible()
        await expect(page.getByTestId('synopsis')).toHaveCount(0)
        await expect(page.getByText(/2h\s?57/).first()).toBeVisible()
        await page.getByTestId('synopsis-cover').getByRole('button', { name: 'Show anyway' }).click()
        await expect(page.getByTestId('synopsis')).toHaveText(EDITED_SYNOPSIS)
        expect(requests).toBeGreaterThanOrEqual(2)
        expect(errors).toEqual([])
    })

    test('an invalid DB row falls back to the bundled title', async ({ page }) => {
        await freshDevice(page)
        await page.route(OVERLAY_HOST, route => route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify([{ slug: 'iron-man-2', overview: EDITED_SYNOPSIS, release_date: 'not-a-date' }]),
        }))
        await page.goto('/title/iron-man-2')
        await page.getByTestId('synopsis-cover').getByRole('button', { name: 'Show anyway' }).click()
        await expect(page.getByTestId('synopsis')).toBeVisible()
        await expect(page.getByTestId('synopsis')).not.toHaveText(EDITED_SYNOPSIS)
    })

    test('offline (request aborted) uses the bundled data', async ({ page }) => {
        const errors = trackErrors(page)
        await freshDevice(page)
        await page.route(OVERLAY_HOST, route => route.abort('internetdisconnected'))
        await page.goto('/title/iron-man-2')
        await page.getByTestId('synopsis-cover').getByRole('button', { name: 'Show anyway' }).click()
        await expect(page.getByTestId('synopsis')).toContainText('Tony Stark')
        expect(errors).toEqual([])
    })
})
