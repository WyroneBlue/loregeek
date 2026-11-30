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

/**
 * 3D settings v3: axe on the settings sheet (390) and the three-column desktop
 * popover (1280) of the 3D timeline, plus the disabled transition control
 * under "Minder beweging". WebGL only, like every 3D view test.
 */
test.describe('axe on the 3D settings (v3)', () => {
    for (const width of [390, 1280]) {
        test(`settings at ${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
            await page.addInitScript(() => {
                if (sessionStorage.getItem('e2e-seeded')) return
                sessionStorage.setItem('e2e-seeded', '1')
                localStorage.clear()
                localStorage.setItem('loregeek:locale', '"nl"')
                localStorage.setItem('loregeek:timeline-view', '"3d"')
                localStorage.setItem('loregeek:reduced-motion', 'true')
            })
            await page.goto('/explore')
            const webgl = await page.evaluate(() => {
                const canvas = document.createElement('canvas')
                return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
            })
            test.skip(!webgl, 'no WebGL in this headless browser')
            await page.goto('/timeline')
            await expect(page.getByTestId('timeline-3d')).toBeVisible()
            await page.getByTestId(width === 390 ? 'view3d-settings-open' : 'view3d-settings-open-desktop').click()
            const settings = page.getByTestId('view3d-settings')
            await expect(settings).toBeVisible()
            await expect(settings).toHaveAttribute('data-layout', width === 390 ? 'stack' : 'columns')
            await settings.getByTestId('view3d-tab-motion').click()
            // "Minder beweging" forces Direct: the transition stays visible, disabled, with the reason.
            await expect(settings.getByTestId('view3d-transition')).toHaveAttribute('aria-disabled', 'true')
            await expect(settings.getByTestId('view3d-transition-reduced')).toBeVisible()
            await page.waitForTimeout(400)
            const { violations } = await new AxeBuilder({ page })
                .include('[data-testid="view3d-settings"]')
                .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
                .analyze()
            for (const violation of violations) {
                const targets = violation.nodes.slice(0, 3).map(node => node.target.join(' ')).join(' | ')
                console.log(`axe view3d-settings@${width}: ${violation.id} (${violation.impact}) x${violation.nodes.length} ${targets}`)
            }
            const blocking = violations
                .filter(violation => BLOCKING.has(violation.impact ?? ''))
                .map(violation => `${violation.id} (${violation.impact}): ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`)
            expect(blocking).toEqual([])
        })
    }
})

/**
 * Locations phase 2: axe on the location screen (Asgard from Thor, and a
 * place whose name is locked) at 390 and 1280. Runs with or without WebGL:
 * without it the panel is the page.
 */
test.describe('axe on the location screen', () => {
    const cases = [
        { name: 'open', path: '/location/asgard?from=thor' },
        { name: 'name-locked', path: '/location/the-void?from=loki' },
    ]
    for (const width of [390, 1280]) {
        for (const entry of cases) {
            test(`location ${entry.name} at ${width}`, async ({ page }) => {
                await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
                await page.addInitScript(() => {
                    if (sessionStorage.getItem('e2e-seeded')) return
                    sessionStorage.setItem('e2e-seeded', '1')
                    localStorage.clear()
                    localStorage.setItem('loregeek:locale', '"nl"')
                    localStorage.setItem('loregeek:reduced-motion', 'true')
                })
                await page.goto(entry.path)
                await expect(page.getByTestId('location-panel')).toBeVisible()
                await page.waitForTimeout(400)
                const { violations } = await new AxeBuilder({ page })
                    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
                    .analyze()
                for (const violation of violations) {
                    const targets = violation.nodes.slice(0, 3).map(node => node.target.join(' ')).join(' | ')
                    console.log(`axe location-${entry.name}@${width}: ${violation.id} (${violation.impact}) x${violation.nodes.length} ${targets}`)
                }
                const blocking = violations
                    .filter(violation => BLOCKING.has(violation.impact ?? ''))
                    .map(violation => `${violation.id} (${violation.impact}): ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`)
                expect(blocking).toEqual([])
            })
        }
    }
})

/**
 * Locations phase 4: axe on the title page with the Locations block in its
 * collapsed ("+N meer", Avengers: Infinity War) and locked ("Verborgen plek",
 * Loki) states, at 390 (after the summary) and 1280 (in the aside).
 */
test.describe('axe on the title page Locations block', () => {
    const cases = [
        { name: 'collapsed', path: '/title/avengers-infinity-war' },
        { name: 'locked', path: '/title/loki' },
    ]
    for (const width of [390, 1280]) {
        for (const entry of cases) {
            test(`locations ${entry.name} at ${width}`, async ({ page }) => {
                await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
                await page.addInitScript(() => {
                    if (sessionStorage.getItem('e2e-seeded')) return
                    sessionStorage.setItem('e2e-seeded', '1')
                    localStorage.clear()
                    localStorage.setItem('loregeek:locale', '"nl"')
                    localStorage.setItem('loregeek:reduced-motion', 'true')
                })
                await page.goto(entry.path)
                await expect(page.getByTestId('title-locations')).toBeVisible()
                await page.waitForTimeout(400)
                const { violations } = await new AxeBuilder({ page })
                    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
                    .analyze()
                for (const violation of violations) {
                    const targets = violation.nodes.slice(0, 3).map(node => node.target.join(' ')).join(' | ')
                    console.log(`axe title-locations-${entry.name}@${width}: ${violation.id} (${violation.impact}) x${violation.nodes.length} ${targets}`)
                }
                const blocking = violations
                    .filter(violation => BLOCKING.has(violation.impact ?? ''))
                    .map(violation => `${violation.id} (${violation.impact}): ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`)
                expect(blocking).toEqual([])
            })
        }
    }
})
