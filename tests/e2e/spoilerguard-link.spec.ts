import type { Page } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { expect, test } from './fixtures'

/**
 * SpoilerGuard is a link to its website (user decision 2026-11-27): one block
 * on every platform, behind the settings row "Spoilers buiten Loregeek", and
 * one secondary line in onboarding step 4. The URL comes from
 * app_config.spoilerguard_url; empty means "Binnenkort beschikbaar".
 * Set E2E_SCREENSHOT_DIR to write sglink-settings-<width>.png.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const WEBSITE = 'https://spoilerguard.example/'

interface Setup {
    url?: string
    width?: number
    platform?: 'android' | 'ios'
}

async function setup(page: Page, { url = '', width = 390, platform }: Setup = {}) {
    await page.setViewportSize({ width, height: width >= 1200 ? 900 : 844 })
    if (SCRATCHPAD) await page.route('**/*.woff2', route => route.continue())
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/app_config**`, route => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(url ? [{ value: url }] : []),
    }))
    await page.addInitScript(({ platform }) => {
        if (platform) window.__LOREGEEK_NATIVE_STUB__ = { platform, calls: [] }
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        localStorage.setItem('loregeek:locale', JSON.stringify('nl'))
        localStorage.setItem('loregeek:onboarding', JSON.stringify({ step: 5, completed: true }))
    }, { platform: platform ?? null })
}

async function openSheet(page: Page) {
    await page.goto('/settings')
    const row = page.getByTestId('settings-spoilerguard')
    await expect(row).toContainText('Spoilers buiten Loregeek')
    await row.click()
    const sheet = page.getByTestId('spoilerguard-sheet')
    await expect(sheet.getByRole('heading', { name: 'Spoilers buiten Loregeek' })).toBeVisible()
    return sheet
}

async function shot(page: Page, name: string) {
    if (!SCRATCHPAD) return
    await page.evaluate(() => document.fonts.ready)
    // Let the sheet / dialog finish its enter animation.
    await page.waitForTimeout(450)
    await page.screenshot({ path: `${SCRATCHPAD}/sglink-${name}.png` })
}

test.describe('settings', () => {
    test('without a URL: the block says "Binnenkort beschikbaar" and has no button', async ({ page }) => {
        await setup(page)
        const sheet = await openSheet(page)
        await expect(sheet).toContainText('SpoilerGuard blokkeert spoilers in je hele browser of op je Android-telefoon. Kies op de website wat bij je past: browserextensie of Android-app.')
        await expect(sheet.getByTestId('spoilerguard-soon')).toHaveText('Binnenkort beschikbaar')
        await expect(sheet.getByTestId('spoilerguard-open')).toHaveCount(0)
        await shot(page, 'settings-soon-390')
    })

    for (const width of [390, 1280]) {
        test(`with a URL: one secondary link to the website in a new tab (${width})`, async ({ page }) => {
            await setup(page, { url: WEBSITE, width })
            const sheet = await openSheet(page)
            const link = sheet.getByTestId('spoilerguard-open')
            await expect(link).toContainText('Naar SpoilerGuard')
            await expect(link).toHaveAttribute('href', WEBSITE)
            await expect(link).toHaveAttribute('target', '_blank')
            await expect(link).toHaveAttribute('rel', /noopener/)
            await expect(link).toHaveAttribute('data-variant', 'secondary')
            await expect(sheet.getByTestId('spoilerguard-soon')).toHaveCount(0)
            await shot(page, `settings-${width}`)
        })
    }

    for (const platform of ['android', 'ios'] as const) {
        test(`shows the same block on ${platform}`, async ({ page }) => {
            await setup(page, { url: WEBSITE, platform })
            const sheet = await openSheet(page)
            await expect(sheet.getByTestId('spoilerguard-open')).toHaveAttribute('href', WEBSITE)
        })
    }
})

test('title page has no SpoilerGuard row', async ({ page }) => {
    await setup(page, { platform: 'android' })
    await page.goto('/title/avengers-doomsday')
    await expect(page.getByTestId('title-page')).toBeVisible()
    await expect(page.getByText('Spoilers op je telefoon')).toHaveCount(0)
    await expect(page.getByText('SpoilerGuard')).toHaveCount(0)
})

test.describe('onboarding step 4', () => {
    test('one secondary line with the link; the filter choice stays the decision', async ({ page }) => {
        await setup(page, { url: WEBSITE })
        await page.goto('/onboarding?step=4')
        const line = page.getByTestId('onboarding-spoilerguard')
        await expect(line).toContainText('Ook spoilers buiten Loregeek blokkeren, in je browser of op Android? Dat doet SpoilerGuard.')
        const link = page.getByTestId('onboarding-spoilerguard-link')
        await expect(link).toHaveAttribute('href', WEBSITE)
        await expect(link).toHaveAttribute('target', '_blank')
        await expect(link).toHaveAttribute('rel', /noopener/)
        await expect(page.getByRole('switch')).toHaveCount(0)
        await expect(page.getByTestId('onboarding-next')).toBeVisible()
    })

    test('without a URL: "Binnenkort beschikbaar", no link', async ({ page }) => {
        await setup(page)
        await page.goto('/onboarding?step=4')
        await expect(page.getByTestId('onboarding-spoilerguard-soon')).toHaveText('Binnenkort beschikbaar')
        await expect(page.getByTestId('onboarding-spoilerguard-link')).toHaveCount(0)
    })
})
