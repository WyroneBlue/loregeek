import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const GALLERY = '/dev/components'

const VIEWPORTS = [
    { name: 'mobile', width: 390, height: 844, nav: 'bottom' },
    { name: 'tablet', width: 768, height: 1024, nav: 'tablet' },
    { name: 'desktop', width: 1280, height: 900, nav: 'desktop' },
] as const

const INTERACTIVE = 'a[href], button, input, select, textarea, [role="switch"], [role="radio"], [tabindex="0"]'

async function openGallery(page: Page) {
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    await page.goto(GALLERY)
    await expect(page.getByTestId('component-gallery')).toBeVisible()
    return errors
}

for (const vp of VIEWPORTS) {
    test.describe(`${vp.name} ${vp.width}px`, () => {
        test.use({ viewport: { width: vp.width, height: vp.height } })

        test('gallery renders without errors', async ({ page }) => {
            const errors = await openGallery(page)
            await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
            expect(await page.locator('[data-testid="component-gallery"] section').count()).toBeGreaterThan(10)
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
            expect(overflow, 'no horizontal page scroll').toBeLessThanOrEqual(0)
            expect(errors).toEqual([])
        })

        test(`shows only the ${vp.nav} nav`, async ({ page }) => {
            await openGallery(page)
            for (const nav of ['bottom', 'tablet', 'desktop']) {
                const locator = page.locator(`[data-nav="${nav}"]`)
                if (nav === vp.nav) await expect(locator).toBeVisible()
                else await expect(locator).toBeHidden()
            }
            // Four labelled tabs in the visible nav.
            const links = page.locator(`[data-nav="${vp.nav}"] nav a, nav[data-nav="${vp.nav}"] a`)
            await expect(links).toHaveCount(4)
        })

        test('every interactive element is at least 44x44', async ({ page }) => {
            await openGallery(page)
            const scopes = [`[data-testid="component-gallery"]`, `[data-nav="${vp.nav}"]`]
            const tooSmall: string[] = []
            for (const scope of scopes) {
                const elements = page.locator(`${scope} :is(${INTERACTIVE})`)
                const count = await elements.count()
                expect(count).toBeGreaterThan(0)
                for (let i = 0; i < count; i++) {
                    const el = elements.nth(i)
                    if (!(await el.isVisible())) continue
                    const box = await el.boundingBox()
                    if (!box) continue
                    if (box.width < 44 - 0.5 || box.height < 44 - 0.5) {
                        const label = await el.evaluate(n => `${n.tagName.toLowerCase()} "${(n.getAttribute('aria-label') ?? n.textContent ?? '').trim().slice(0, 40)}"`)
                        tooSmall.push(`${label} ${Math.round(box.width)}x${Math.round(box.height)}`)
                    }
                }
            }
            expect(tooSmall).toEqual([])
        })
    })
}

test.describe('keyboard focus', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('focus ring is a visible 2px accent outline with 2px offset', async ({ page }) => {
        await openGallery(page)
        // First Tab: keyboard modality, focuses the skip link.
        await page.keyboard.press('Tab')
        const skip = page.locator('a[href="#main"]')
        await expect(skip).toBeFocused()
        await expect(skip).toBeVisible()

        const targets = [
            page.getByRole('button', { name: /start watching|begin met kijken/i }).first(),
            page.locator('[data-testid="component-gallery"] button[aria-pressed]').first(),
            page.getByRole('switch').first(),
            page.getByRole('radio').first(),
            page.locator('[data-testid="component-gallery"] input[type="email"]').first(),
            page.locator('[data-nav="desktop"] a').first(),
        ]
        const accent = await page.evaluate(() => {
            const probe = document.createElement('span')
            probe.style.color = 'var(--lg-accent)'
            document.body.append(probe)
            const color = getComputedStyle(probe).color
            probe.remove()
            return color
        })

        for (const target of targets) {
            // After a keyboard interaction, programmatic focus keeps :focus-visible.
            await target.evaluate((el: HTMLElement) => el.focus())
            const ring = await target.evaluate((el) => {
                const style = getComputedStyle(el)
                return {
                    focusVisible: el.matches(':focus-visible'),
                    style: style.outlineStyle,
                    width: style.outlineWidth,
                    color: style.outlineColor,
                    offset: style.outlineOffset,
                }
            })
            expect(ring).toEqual({ focusVisible: true, style: 'solid', width: '2px', color: accent, offset: '2px' })
        }
    })

    test('tab order reaches gallery controls with a visible ring', async ({ page }) => {
        await openGallery(page)
        let found = false
        for (let i = 0; i < 40 && !found; i++) {
            await page.keyboard.press('Tab')
            found = await page.evaluate(() => {
                const el = document.activeElement
                return !!el?.closest('[data-testid="component-gallery"]') && getComputedStyle(el).outlineStyle === 'solid'
            })
        }
        expect(found).toBe(true)
    })
})

test.describe('component behaviour', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('spoiler cover does not render its content until revealed', async ({ page }) => {
        await openGallery(page)
        await expect(page.getByTestId('spoiler-content')).toHaveCount(0)
        await page.getByRole('button', { name: /show anyway|toch tonen/i }).click()
        await expect(page.getByTestId('spoiler-content')).toBeVisible()
    })

    test('sheet is modal, closes on Escape and returns focus', async ({ page }) => {
        await openGallery(page)
        const opener = page.getByTestId('open-sheet')
        await opener.click()
        const sheet = page.locator('dialog[open]')
        await expect(sheet).toBeVisible()
        expect(await sheet.evaluate(el => el.matches(':modal'))).toBe(true)
        await page.keyboard.press('Escape')
        await expect(page.locator('dialog[open]')).toHaveCount(0)
        await expect(opener).toBeFocused()
    })

    test('toast appears in the status region above the bottom nav', async ({ page }) => {
        await openGallery(page)
        await page.getByTestId('show-toast').click()
        const region = page.locator('[role="status"][aria-live="polite"]')
        await expect(region.getByText(/Thor/)).toBeVisible()
        // Measure once the 250 ms enter (8px up + fade) has finished.
        const toast = region.locator('> *').first()
        await expect.poll(() => toast.evaluate(el => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/)
        const toastBox = await toast.boundingBox()
        const navBox = await page.locator('[data-nav="bottom"]').boundingBox()
        expect(toastBox!.y + toastBox!.height).toBeLessThanOrEqual(navBox!.y)
    })
})
