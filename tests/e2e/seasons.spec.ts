import { expect, test } from './fixtures'
import { freshDevice, stubSupabase, trackErrors } from './supabaseStub'

/** Shows with several seasons: one onboarding card with a chip per season, and season blocks in the timeline. */

const SCREENSHOTS = process.env.E2E_SCREENSHOT_DIR

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    test.describe(`seasons ${viewport.width}`, () => {
        test.use({ viewport })

        test('season 1 and 2 watched, season 3 open, also visible in the timeline', async ({ page }) => {
            const errors = trackErrors(page)
            await stubSupabase(page)
            await freshDevice(page)
            await page.goto('/onboarding?step=3')
            await page.getByTestId('phase-p4').click()

            const card = page.getByTestId('pick-what-if')
            await expect(card).toHaveAttribute('aria-pressed', 'false')
            const chips = page.getByTestId('seasons-what-if').getByRole('button')
            await expect(chips).toHaveText(['S1', 'S2', 'S3'])
            for (const chip of await chips.all()) {
                const box = await chip.boundingBox()
                expect(box?.width).toBeGreaterThanOrEqual(44)
                expect(box?.height).toBeGreaterThanOrEqual(44)
            }

            await page.getByTestId('season-what-if').click()
            await page.getByTestId('season-what-if-season-2').click()
            await expect(card).toHaveAttribute('aria-pressed', 'mixed')
            await expect(page.getByTestId('season-what-if-season-3')).toHaveAttribute('aria-pressed', 'false')
            await expect(page.getByTestId('picks-saved')).toContainText('2 picked')

            // No sideways scroll; the chips stay inside their card.
            expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
            if (SCREENSHOTS) {
                await page.getByTestId('seasons-what-if').scrollIntoViewIfNeeded()
                await page.screenshot({ path: `${SCREENSHOTS}/onboarding-${viewport.width}.png` })
            }

            // Phase 5 has season 2 and 3: still one card, with the same choices.
            await page.getByTestId('phase-p5').click()
            await expect(page.getByTestId('pick-what-if')).toHaveCount(1)
            await expect(page.getByTestId('season-what-if-season-2')).toHaveAttribute('aria-pressed', 'true')

            // The poster completes the show.
            await page.getByTestId('pick-what-if').click()
            await expect(page.getByTestId('pick-what-if')).toHaveAttribute('aria-pressed', 'true')
            await page.getByTestId('season-what-if-season-3').click()
            await expect(page.getByTestId('pick-what-if')).toHaveAttribute('aria-pressed', 'mixed')

            await page.goto('/timeline')
            const row = page.locator('[data-testid="title-row"][data-slug="what-if-season-3"]')
            await expect(row.getByTestId('row-season')).toContainText('Season 3 of 3')
            await expect(row.locator('[data-watched="true"]')).toHaveCount(2)
            await expect(row.locator('[data-watched="false"]')).toHaveCount(1)
            await expect(page.locator('[data-slug="wandavision"]').getByTestId('row-season')).toHaveCount(0)
            if (SCREENSHOTS) {
                await row.scrollIntoViewIfNeeded()
                await page.waitForTimeout(400)
                await page.screenshot({ path: `${SCREENSHOTS}/timeline-${viewport.width}.png` })
            }
            expect(errors).toEqual([])
        })

        test('a show with seven seasons fits its card and is ticked per season', async ({ page }) => {
            const errors = trackErrors(page)
            await stubSupabase(page)
            await freshDevice(page, { 'loregeek:mode': '"extreme"' })
            await page.goto('/onboarding?step=3')
            await page.getByTestId('phase-p1to5').click()

            const group = page.getByTestId('seasons-agents-of-shield')
            const chips = group.getByRole('button')
            await expect(chips).toHaveText(['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7'])
            const card = await page.getByTestId('pick-agents-of-shield').boundingBox()
            for (const chip of await chips.all()) {
                const box = await chip.boundingBox()
                expect(box!.width).toBeGreaterThanOrEqual(44)
                expect(box!.height).toBeGreaterThanOrEqual(44)
                expect(box!.x + box!.width).toBeLessThanOrEqual(card!.x + card!.width + 1)
            }
            await page.getByTestId('season-agents-of-shield').click()
            await page.getByTestId('season-agents-of-shield-season-2').click()
            await expect(page.getByTestId('pick-agents-of-shield')).toHaveAttribute('aria-pressed', 'mixed')
            await expect(page.getByTestId('picks-saved')).toContainText('2 picked')
            await page.waitForTimeout(400)
            if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/shield-${viewport.width}.png` })

            await page.goto('/timeline')
            const row = page.locator('[data-testid="title-row"][data-slug="agents-of-shield-season-3"]')
            await expect(row.getByTestId('row-season')).toContainText('Season 3 of 7')
            await expect(row.locator('[data-watched="true"]')).toHaveCount(2)
            // Label and blocks share one line.
            const label = await row.getByTestId('row-season-label').boundingBox()
            const line = await row.getByTestId('row-season').boundingBox()
            expect(line!.height).toBeLessThanOrEqual(label!.height + 1)
            expect(label!.height).toBeLessThan(28)
            if (SCREENSHOTS) {
                await row.scrollIntoViewIfNeeded()
                await page.waitForTimeout(400)
                await page.screenshot({ path: `${SCREENSHOTS}/shield-timeline-${viewport.width}.png` })
            }
            expect(errors).toEqual([])
        })
    })
}
