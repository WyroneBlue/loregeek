import AxeBuilder from '@axe-core/playwright'
import { SCREENS } from './coreScreens'
import { expect, test } from './fixtures'

/**
 * Phase 15 accessibility pass: axe on the ten core screens at 390 and 1280.
 * Serious and critical violations fail the test; minor and moderate ones are
 * logged ("axe ...") so the report can list them. Supabase and our TMDB
 * routes are stubbed; images and fonts are blocked by the fixture.
 */

const BLOCKING = new Set(['serious', 'critical'])

for (const width of [390, 1280]) {
    test.describe(`axe at ${width}`, () => {
        test.use({ viewport: { width, height: width === 390 ? 844 : 900 } })

        for (const screen of SCREENS) {
            test(`${screen.name}`, async ({ page }) => {
                await screen.open(page)
                // Let transitions (sheets, toasts) finish so colours are final.
                await page.waitForTimeout(400)
                const { violations } = await new AxeBuilder({ page })
                    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
                    .analyze()
                for (const violation of violations) {
                    const targets = violation.nodes.slice(0, 3).map(node => node.target.join(' ')).join(' | ')
                    console.log(`axe ${screen.name}@${width}: ${violation.id} (${violation.impact}) x${violation.nodes.length} ${targets}`)
                }
                const blocking = violations
                    .filter(violation => BLOCKING.has(violation.impact ?? ''))
                    .map(violation => `${violation.id} (${violation.impact}): ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`)
                expect(blocking).toEqual([])
            })
        }
    })
}
