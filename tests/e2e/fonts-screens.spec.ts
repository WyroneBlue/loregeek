import { test as base, expect } from '@playwright/test'
import { SCREENS } from './coreScreens'

/**
 * Phase 15 real-font pass: the core screens at 390 and 1280 with the
 * self-hosted fonts loaded (the shared fixture blocks fonts to keep runs
 * light). Writes phase15-fonts-<screen>-<width>.png to E2E_SCREENSHOT_DIR and
 * checks for horizontal overflow and clipped text. Dutch, the longest copy.
 * Skipped unless E2E_SCREENSHOT_DIR is set.
 */
const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR

const test = base.extend({
    context: async ({ context }, use) => {
        await context.route('**/*', async (route) => {
            const request = route.request()
            const url = new URL(request.url())
            // Fonts load for real; images and media stay blocked.
            if (request.resourceType() === 'image' || request.resourceType() === 'media') return route.abort()
            if (url.hostname.includes('supabase')) {
                return route.fulfill({ status: 200, contentType: 'application/json', body: request.method() === 'GET' ? '[]' : '{}' })
            }
            if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return route.abort()
            return route.continue()
        })
        await use(context)
    },
})

test.describe('real fonts', () => {
    test.skip(!SCRATCHPAD, 'set E2E_SCREENSHOT_DIR to write the real-font screenshots')

    for (const width of [390, 1280]) {
        for (const screen of SCREENS) {
            test(`${screen.name} ${width}`, async ({ page }) => {
                await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
                await screen.open(page, 'nl')
                await page.evaluate(() => document.fonts.ready)
                await page.waitForTimeout(400)
                const fonts = await page.evaluate(() => [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family))
                expect(fonts.length, 'self-hosted fonts loaded').toBeGreaterThan(0)

                const report = await page.evaluate(() => {
                    const doc = document.documentElement
                    const clipped: string[] = []
                    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
                        if (!el.childNodes.length || el.closest('[aria-hidden="true"], .sr-only, canvas, svg')) continue
                        const ownText = [...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
                        if (!ownText) continue
                        const style = getComputedStyle(el)
                        if (style.textOverflow === 'ellipsis' || style.display === 'none' || style.visibility === 'hidden') continue
                        // Visually hidden helpers (route announcer, sr-only text) are 1px boxes on purpose.
                        if (el.clientWidth <= 1 || el.clientHeight <= 1) continue
                        const hides = ['hidden', 'clip'].includes(style.overflowX) || ['hidden', 'clip'].includes(style.overflowY)
                        if (hides && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) {
                            clipped.push(`${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 3).join('.')} "${el.textContent?.trim().slice(0, 40)}"`)
                        }
                    }
                    return { overflowX: doc.scrollWidth - doc.clientWidth, clipped }
                })
                console.log(`fonts ${screen.name}@${width}: overflowX=${report.overflowX}px, clipped=${report.clipped.length}${report.clipped.length ? ` ${report.clipped.slice(0, 5).join(' | ')}` : ''}`)
                await page.screenshot({ path: `${SCRATCHPAD}/phase15-fonts-${screen.name}-${width}.png`, fullPage: true })
                expect(report.overflowX, 'horizontal page overflow').toBeLessThanOrEqual(0)
            })
        }
    }
})
