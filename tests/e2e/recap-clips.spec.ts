import type { Page, Route } from '@playwright/test'
import { expect, test } from './fixtures'
import { freshDevice, trackErrors } from './supabaseStub'

/**
 * Key-moment clips (design: RECAP · CLIPS): official YouTube clips under the
 * titles in "Per titel" and as "Sleutelmomenten" on the title page. Nothing
 * loads from YouTube before a tap; one player at a time; the player goes away
 * when the sheet closes; offline the rows are disabled. youtube-nocookie is
 * stubbed. The story tab is covered in recap-story.spec.ts.
 */

const NL = { 'loregeek:locale': '"nl"' }
const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const SNAP = { label: 'Thanos knipt met zijn vingers', key: '8BLyXCJis_I' }

async function guest(page: Page, watched: readonly string[] = []) {
    const at = '2026-11-24T10:00:00.000Z'
    await freshDevice(page, { ...NL, 'loregeek:progress': JSON.stringify({ v: 1, entries: Object.fromEntries(watched.map(slug => [slug, { status: 'watched', at }])), ticks: 0 }) })
    await page.route('**/api/summary/status', route => json(route, 200, { available: false }))
    await page.route('**/api/tmdb/**', route => json(route, 200, { directors: [], cast: [], episodeCount: null, videos: [] }))
    const youtube: string[] = []
    await page.route(/youtube(-nocookie)?\.com/, (route) => {
        youtube.push(route.request().url())
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>clip</title>' })
    })
    return youtube
}

const recap = (page: Page) => page.getByTestId('recap-sheet')

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('per title: a clip row under Infinity War plays inline only after a tap and stops on close', async ({ page }) => {
        const errors = trackErrors(page)
        const youtube = await guest(page)
        await page.goto('/title/avengers-endgame')
        await page.getByTestId('open-recap').click()
        const sheet = recap(page)
        await expect(sheet).toHaveAttribute('data-tab', 'per_title')

        const row = sheet.getByRole('button', { name: `Speel clip: ${SNAP.label}` })
        await expect(row).toBeVisible()
        await expect(sheet.getByTestId('recap-note')).toContainText('Clips van officiële kanalen op YouTube.')
        expect(youtube).toEqual([])

        await row.click()
        const player = sheet.getByTestId('clip-player')
        await expect(player).toBeVisible()
        await expect(player.getByTestId('video-iframe')).toHaveAttribute('src', new RegExp(`^https://www\\.youtube-nocookie\\.com/embed/${SNAP.key}\\?`))
        await expect(player).toContainText('Officiële clip · Marvel Entertainment')
        await expect(player.getByTestId('clip-youtube-link')).toHaveAttribute('href', `https://www.youtube.com/watch?v=${SNAP.key}`)
        await expect(player.getByTestId('clip-youtube-link')).toHaveAttribute('target', '_blank')
        await expect.poll(() => youtube.length).toBeGreaterThan(0)

        await sheet.getByRole('button', { name: 'Klaar' }).click()
        await expect(page.getByTestId('video-iframe')).toHaveCount(0)
        await page.getByTestId('open-recap').click()
        await expect(recap(page).getByTestId('clip-player')).toHaveCount(0)
        expect(errors).toEqual([])
    })

    test('title page: Sleutelmomenten stay covered until watched or revealed', async ({ page }) => {
        await guest(page)
        await page.goto('/title/avengers-infinity-war')
        const section = page.getByTestId('moments-section')
        await expect(section).toContainText('Sleutelmomenten')
        await expect(section).toContainText('4 officiële clips')
        await expect(section.getByTestId('moments-cover')).toBeVisible()
        await expect(section.getByTestId('clip-row')).toHaveCount(0)

        await section.getByTestId('moments-cover').getByRole('button').click()
        await expect(section.getByRole('button', { name: `Speel clip: ${SNAP.label}` })).toBeVisible()
        await expect(page.getByTestId('synopsis')).toBeVisible()
    })

    test('title page: shown at once for a watched title; none for a title without clips', async ({ page }) => {
        await guest(page, ['avengers-infinity-war'])
        await page.goto('/title/avengers-infinity-war')
        await expect(page.getByTestId('moments-section').getByRole('button', { name: `Speel clip: ${SNAP.label}` })).toBeVisible()
        await page.goto('/title/iron-man')
        await expect(page.getByTestId('synopsis-cover').or(page.getByTestId('synopsis'))).toBeVisible()
        await expect(page.getByTestId('moments-section')).toHaveCount(0)
    })

    test('offline: clip rows are disabled with one line in the note', async ({ page, context }) => {
        await guest(page)
        await page.goto('/title/avengers-endgame')
        await page.getByTestId('open-recap').click()
        await expect(recap(page).getByRole('button', { name: `Speel clip: ${SNAP.label}` })).toBeEnabled()
        await context.setOffline(true)
        await expect(recap(page).getByRole('button', { name: `Speel clip: ${SNAP.label}` })).toBeDisabled()
        await expect(recap(page).getByTestId('clip-offline')).toHaveCount(0)
        await expect(recap(page).getByTestId('recap-note')).toContainText('Clips kijken kan alleen met internet.')
        await context.setOffline(false)
    })
})

test.describe('desktop 1280', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('the dialog plays the clip across the full text column', async ({ page }) => {
        await guest(page)
        await page.goto('/title/avengers-endgame')
        await page.getByTestId('open-recap').click()
        await expect(recap(page)).toHaveAttribute('data-variant', 'dialog')
        await recap(page).getByRole('button', { name: `Speel clip: ${SNAP.label}` }).click()
        const frame = recap(page).getByTestId('video-iframe')
        await expect(frame).toBeVisible()
        const box = await frame.boundingBox()
        expect(box!.width).toBeGreaterThan(400)
    })
})
