import { expect, test } from './fixtures'
import { freshDevice, stubSupabase, trackErrors } from './supabaseStub'

/** Shows with several seasons: onboarding shows only the seasons of the phase, the timeline has a block per season. */

const SCREENSHOTS = process.env.E2E_SCREENSHOT_DIR

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    test.describe(`seasons ${viewport.width}`, () => {
        test.use({ viewport })

        test('each phase shows only its own seasons, also visible in the timeline', async ({ page }) => {
            const errors = trackErrors(page)
            await stubSupabase(page)
            await freshDevice(page)
            await page.goto('/onboarding?step=3')
            await page.getByTestId('phase-p4').click()

            // Phase 4 has season 1 only: the card names it and needs no chips.
            const first = page.getByTestId('pick-what-if')
            await expect(first).toHaveAccessibleName(/What If.*Season 1/)
            await expect(page.getByTestId('seasons-what-if')).toHaveCount(0)
            await expect(page.getByTestId('season-label-wandavision')).toHaveCount(0)
            await first.click()
            await expect(first).toHaveAttribute('aria-pressed', 'true')

            // Phase 5 has season 2 and 3 on one card, without season 1.
            await page.getByTestId('phase-p5').click()
            await expect(page.getByTestId('pick-what-if')).toHaveCount(0)
            const card = page.getByTestId('pick-what-if-season-2')
            await expect(card).toHaveAttribute('aria-pressed', 'false')
            await expect(card).not.toContainText('Season')
            const chips = page.getByTestId('seasons-what-if-season-2').getByRole('button')
            await expect(chips).toHaveText(['S2', 'S3'])
            for (const chip of await chips.all()) {
                const box = await chip.boundingBox()
                expect(box?.width).toBeGreaterThanOrEqual(44)
                expect(box?.height).toBeGreaterThanOrEqual(44)
            }

            await page.getByTestId('season-what-if-season-2').click()
            await expect(card).toHaveAttribute('aria-pressed', 'mixed')
            await expect(page.getByTestId('season-what-if-season-3')).toHaveAttribute('aria-pressed', 'false')
            await expect(page.getByTestId('picks-saved')).toContainText('2 picked')

            // No sideways scroll; the chips stay inside their card.
            expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
            if (SCREENSHOTS) {
                await page.getByTestId('seasons-what-if-season-2').scrollIntoViewIfNeeded()
                await page.screenshot({ path: `${SCREENSHOTS}/onboarding-${viewport.width}.png` })
            }

            // The poster ticks the seasons of this phase only.
            await card.click()
            await expect(card).toHaveAttribute('aria-pressed', 'true')
            await expect(page.getByTestId('picks-saved')).toContainText('3 picked')
            await page.getByTestId('season-what-if-season-3').click()
            await expect(card).toHaveAttribute('aria-pressed', 'mixed')

            // Agent Carter: season 1 in phase 2, season 2 in phase 3.
            await page.getByTestId('phase-p2').click()
            await expect(page.getByTestId('pick-agent-carter')).toHaveAccessibleName('Agent Carter Season 1')
            await expect(page.getByTestId('pick-agent-carter-season-2')).toHaveCount(0)
            await page.getByTestId('phase-p3').click()
            await expect(page.getByTestId('pick-agent-carter-season-2')).toHaveAccessibleName('Agent Carter Season 2')
            await expect(page.getByTestId('pick-agent-carter')).toHaveCount(0)
            if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/carter-${viewport.width}.png` })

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
