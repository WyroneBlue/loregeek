import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Restored on the title page (docs/restore-six-features.md): retcon links in
 * the "Later aangepast" card and the cast with photos and roles. Guest
 * progress is seeded in localStorage; TMDB goes through stubbed /api/tmdb/*.
 */

type Seed = Record<string, 'watched' | 'queued' | 'skipped'>

async function seed(page: Page, entries: Seed) {
    await page.clock.setFixedTime(new Date('2026-11-26T12:00:00'))
    await page.addInitScript((entries) => {
        if (sessionStorage.getItem('e2e-seeded')) return
        sessionStorage.setItem('e2e-seeded', '1')
        localStorage.clear()
        const at = '2026-11-24T10:00:00.000Z'
        const data = Object.fromEntries(Object.entries(entries).map(([slug, status]) => [slug, { status, at }]))
        localStorage.setItem('loregeek:progress', JSON.stringify({ v: 1, entries: data, ticks: 0 }))
    }, entries)
}

const PEOPLE = [
    { name: 'Tom Hiddleston', character: 'Loki', profile_path: '/hiddleston.jpg' },
    { name: 'Owen Wilson', character: 'Mobius', profile_path: null },
    { name: 'Sophia Di Martino', character: 'Sylvie', profile_path: '/dimartino.jpg' },
    { name: 'Gugu Mbatha-Raw', character: 'Ravonna Renslayer', profile_path: null },
    { name: 'Wunmi Mosaku', character: 'Hunter B-15', profile_path: null },
    { name: 'Eugene Cordero', character: 'Casey', profile_path: null },
]

async function stubCredits(page: Page) {
    await page.route('**/api/tmdb/*/credits**', route => route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ directors: ['Kate Herron'], cast: PEOPLE.slice(0, 5).map(p => p.name), people: PEOPLE, episodeCount: 6 }),
    }))
    await page.route('**/api/tmdb/*/videos**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ videos: [] }) }))
    // Photos are aborted by the fixture; the initials placeholder must take over.
}

function trackErrors(page: Page) {
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    return errors
}

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('retcon link shows only when both titles are watched', async ({ page }) => {
        const errors = trackErrors(page)
        await seed(page, { 'spider-man-homecoming': 'watched' })
        await stubCredits(page)
        await page.goto('/title/spider-man-homecoming')
        await expect(page.getByTestId('title-heading')).toBeVisible()
        // Homecoming has no own note: without No Way Home watched there is no card at all.
        await expect(page.getByTestId('retcon-note')).toHaveCount(0)
        await expect(page.getByTestId('retcon-link')).toHaveCount(0)
        expect(errors).toEqual([])
    })

    test('"Changed by" links to the source title with a translated description', async ({ page }) => {
        const errors = trackErrors(page)
        await seed(page, { 'spider-man-homecoming': 'watched', 'spider-man-no-way-home': 'watched' })
        await stubCredits(page)
        await page.goto('/title/spider-man-homecoming')
        const card = page.getByTestId('retcon-note')
        await expect(card).toBeVisible()
        await expect(card.getByTestId('retcon-note-text')).toHaveCount(0)
        await expect(card.getByTestId('retcon-changed-by')).toContainText('Changed by')
        await expect(card.getByTestId('retcon-link')).toHaveAttribute('href', '/title/spider-man-no-way-home')
        await expect(card).toContainText('the whole world forgets who Peter Parker is')
        await expect(card).toContainText('You see this because you\'ve watched both titles.')
        expect(errors).toEqual([])
    })

    test('the own retcon note is translated (English interface)', async ({ page }) => {
        const errors = trackErrors(page)
        await seed(page, { 'the-incredible-hulk': 'watched', 'the-avengers': 'watched' })
        await stubCredits(page)
        await page.goto('/title/the-incredible-hulk')
        await expect(page.getByTestId('retcon-note-text')).toHaveText('Edward Norton was replaced by Mark Ruffalo as Hulk from The Avengers onward.')
        expect(errors).toEqual([])
    })

    test('cast with roles once watched; names only on the here title', async ({ page }) => {
        const errors = trackErrors(page)
        await seed(page, { 'loki': 'watched' })
        await stubCredits(page)
        await page.goto('/title/loki')
        const cast = page.getByTestId('cast-list')
        await expect(cast).toHaveAttribute('data-detail', 'full')
        await expect(cast.getByTestId('cast-member')).toHaveCount(6)
        await expect(cast.getByTestId('cast-role').first()).toHaveText('Loki')
        await expect(page.getByTestId('cast-roles-hidden')).toHaveCount(0)
        expect(errors).toEqual([])
    })

    test('the here title shows five names and no roles', async ({ page }) => {
        const errors = trackErrors(page)
        // Nothing watched: the first title is "Hier ben je".
        await seed(page, {})
        await stubCredits(page)
        await page.goto('/')
        const here = await page.getByTestId('next-up-title').textContent()
        await page.getByTestId('next-up-details').click()
        await expect(page.getByTestId('title-heading')).toHaveText(here!.trim())
        const cast = page.getByTestId('cast-list')
        await expect(cast).toHaveAttribute('data-detail', 'names')
        await expect(cast.getByTestId('cast-member')).toHaveCount(5)
        await expect(cast.getByTestId('cast-role')).toHaveCount(0)
        await expect(cast).not.toContainText('Sylvie')
        await expect(page.getByTestId('cast-roles-hidden')).toHaveText('You\'ll see the roles once you\'ve watched this title.')
        expect(errors).toEqual([])
    })
})
