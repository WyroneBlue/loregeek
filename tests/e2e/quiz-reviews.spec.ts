import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Page, Route } from '@playwright/test'
import { SUPABASE_STUB_URL } from '../../playwright.config'
import { expect, test } from './fixtures'
import { EMAIL, freshDevice, stubSupabase, trackErrors, USER_ID } from './supabaseStub'

/**
 * Phase 9: quiz hub (soeRZ), question (qTbjQ / igbwv), answer (lcvex),
 * result (huoq6); reviews on the title page (Jka4F) and the write-review
 * sheet (DuUq6). Supabase, fn_answer_quiz and /api/reviews are stubbed. The
 * stubbed RPC behaves like the real one: the first answer per question is
 * recorded, XP only for a correct first attempt.
 */

const SCRATCHPAD = process.env.E2E_SCREENSHOT_DIR
const NL = { 'loregeek:locale': '"nl"' }
const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

interface QuizRow { id: number, title_slug: string, question: string, options: string[], correct_index: number, difficulty: string }
const QUIZ = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/quiz-questions.json'), 'utf8')) as QuizRow[]
const SLUGS = [...new Set(QUIZ.map(q => q.title_slug)), 'iron-man-2']
const TITLE_ID = new Map(SLUGS.map((slug, i) => [slug, i + 1]))

interface QuizStub {
    /** Every quiz_questions request URL (select columns are checked). */
    selects: string[]
    answers: Array<{ id: number, answer: number, xp: number, first: boolean }>
}

/** quiz_questions (explicit columns only, like the real column grant) and fn_answer_quiz. */
async function stubQuiz(page: Page, watched: readonly string[], previous: ReadonlyArray<{ id: number, correct: boolean }> = []): Promise<QuizStub> {
    const stub: QuizStub = { selects: [], answers: [] }
    const firstAnswers = new Map<number, number>()
    for (const p of previous) {
        const q = QUIZ.find(entry => entry.id === p.id)!
        firstAnswers.set(p.id, p.correct ? q.correct_index : (q.correct_index + 1) % q.options.length)
    }
    // Read-own first attempts: the hub totals and "never answered first" in Alle fases.
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/quiz_answers**`, route => json(route, 200, [...firstAnswers].map(([id, answer]) => ({
        question_id: id,
        first_correct: answer === QUIZ.find(q => q.id === id)!.correct_index,
    }))))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/quiz_questions**`, (route) => {
        const url = new URL(route.request().url())
        stub.selects.push(url.search)
        const select = url.searchParams.get('select') ?? ''
        // The real grant: select=* or the answer column fails with 42501.
        if (select.includes('*') || select.includes('correct')) return json(route, 401, { code: '42501', message: 'permission denied for table quiz_questions' })
        const ids = url.searchParams.get('id')?.match(/\d+/g)?.map(Number)
        const rows = QUIZ.filter(q => !ids || ids.includes(q.id)).map(q => select.includes('question')
            ? { id: q.id, title_id: TITLE_ID.get(q.title_slug), question: q.question, options: q.options, difficulty: q.difficulty, titles: { slug: q.title_slug } }
            : { id: q.id, title_id: TITLE_ID.get(q.title_slug), titles: { slug: q.title_slug } })
        return json(route, 200, rows)
    })
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/rpc/fn_answer_quiz`, (route) => {
        const { p_question_id: id, p_answer: answer } = route.request().postDataJSON() as { p_question_id: number, p_answer: number }
        const question = QUIZ.find(q => q.id === id)!
        if (!watched.includes(question.title_slug)) return json(route, 403, { code: '42501', message: 'title_not_watched' })
        const first = !firstAnswers.has(id)
        if (first) firstAnswers.set(id, answer)
        const correct = answer === question.correct_index
        const xp = first && correct ? 25 : 0
        stub.answers.push({ id, answer, xp, first })
        return json(route, 200, { correct, correct_option: question.correct_index, first_attempt: first, xp_awarded: xp })
    })
    return stub
}

/** Signed-in account: titles id map, watched progress, ratings, badge evaluation. */
async function stubAccount(page: Page, watched: readonly string[]) {
    await stubSupabase(page, { username: 'sam_kijkt', profile: { display_name: 'Sam', xp_total: 300 } })
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/titles**`, route => json(route, 200, SLUGS.map(slug => ({ id: TITLE_ID.get(slug), slug }))))
    await page.route(`${SUPABASE_STUB_URL}/rest/v1/progress**`, (route) => {
        if (route.request().method() !== 'GET') return route.fulfill({ status: 201, body: '' })
        return json(route, 200, watched.map(slug => ({ title_id: TITLE_ID.get(slug), status: 'watched', updated_at: '2026-11-20T10:00:00Z' })))
    })
    await page.route('**/api/badges/evaluate', route => json(route, 200, { awarded: [], earned: [] }))
}

async function signIn(page: Page, watched: readonly string[], redirect: string) {
    await freshDevice(page, { 'loregeek:progress': JSON.stringify({ v: 1, entries: {}, ticks: 0 }), ...NL })
    await stubAccount(page, watched)
    await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
    await page.getByLabel('E-mailadres').fill(EMAIL)
    await page.getByLabel('Wachtwoord', { exact: true }).fill('right-password')
    await page.getByTestId('login-submit').click()
    await expect(page).toHaveURL(new RegExp(`${redirect.replace(/[/?]/g, '\\$&')}$`))
}

function guestProgress(watched: readonly string[]) {
    const at = '2026-11-24T10:00:00.000Z'
    return { ...NL, 'loregeek:progress': JSON.stringify({ v: 1, entries: Object.fromEntries(watched.map(slug => [slug, { status: 'watched', at }])), ticks: 0 }) }
}

/** The visible part of the heading (mobile and desktop texts differ). */
const heading = (page: Page) => page.getByTestId('quiz-heading').locator('span:visible')
const phaseCard = (page: Page, n: number) => page.locator(`[data-testid="quiz-phase"][data-phase="${n}"]`)
const question = (id: number) => QUIZ.find(q => q.id === id)!

/** Answers the current question: right or wrong, by its id from the stub data. */
async function answer(page: Page, correct: boolean) {
    const text = await page.getByTestId('quiz-question').textContent()
    const q = QUIZ.find(entry => entry.question === text?.trim())!
    const index = correct ? q.correct_index : (q.correct_index + 1) % q.options.length
    await page.locator(`[data-testid="quiz-option"][data-index="${index}"]`).click()
    await expect(page.getByTestId('quiz-feedback')).toBeVisible()
    return q
}

// ---------- reviews ----------

const HULK_REVIEWS = {
    title_id: 2,
    total: 128,
    stats: { avg: 4.1, count: 2340 },
    reviews: [
        { id: 11, title_id: 2, body: 'Norton maakt van Banner een man op de vlucht. Het gevecht in Harlem is nog steeds indrukwekkend.', locale: 'nl', created_at: new Date(Date.now() - 14 * 86_400_000).toISOString(), updated_at: new Date(Date.now() - 14 * 86_400_000).toISOString(), contains_spoilers: false, rating: 4, reviewer: { display_name: 'Noor', username: 'noor', avatar_url: null } },
        { id: 12, title_id: 2, body: 'Na de credits zie je Tony Stark al met Ross praten over een team.', locale: 'nl', created_at: new Date(Date.now() - 32 * 86_400_000).toISOString(), updated_at: new Date(Date.now() - 32 * 86_400_000).toISOString(), contains_spoilers: true, rating: 5, reviewer: { display_name: 'Daan', username: 'daan', avatar_url: null } },
    ],
}

async function stubReviews(page: Page, list = HULK_REVIEWS) {
    const posts: Array<Record<string, unknown>> = []
    let current = list
    // The own review comes from the server route (clients cannot read the reviews table).
    await page.route(url => url.pathname === '/api/reviews/mine', route => json(route, 200, { review: null }))
    await page.route(url => url.pathname === '/api/reviews', (route) => {
        if (route.request().method() !== 'POST') return json(route, 200, current)
        const body = route.request().postDataJSON() as Record<string, unknown>
        posts.push(body)
        const review = { id: 99, title_id: list.title_id, body: body.body, locale: 'nl', status: 'approved', contains_spoilers: body.contains_spoilers === true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
        current = { ...current, total: current.total + 1, reviews: [{ ...review, rating: 4, reviewer: { display_name: 'Sam', username: 'sam_kijkt', avatar_url: null } }, ...current.reviews] }
        return json(route, 200, { review, status: 'approved' })
    })
    await page.route('**/api/tmdb/**', route => json(route, 200, { directors: [], cast: [], episodeCount: null, videos: [] }))
    return posts
}

test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('quiz hub (guest): only watched-title phases open, "Kijk eerst …" for locked, explicit columns', async ({ page }) => {
        const errors = trackErrors(page)
        await freshDevice(page, guestProgress(['iron-man', 'the-incredible-hulk']))
        const quiz = await stubQuiz(page, [])
        await page.goto('/quiz')

        await expect(phaseCard(page, 1)).toHaveAttribute('data-state', 'open')
        await expect(phaseCard(page, 1).getByTestId('quiz-phase-status')).toHaveText('3 van 8 vragen vrij')
        await expect(phaseCard(page, 2)).toHaveAttribute('data-state', 'locked')
        await expect(phaseCard(page, 2).getByTestId('quiz-phase-status')).toHaveText('0 van 6 vrij · Kijk eerst Iron Man 3')
        await expect(phaseCard(page, 3).getByTestId('quiz-phase-status')).toHaveText('0 van 12 vrij · Kijk eerst Captain America: Civil War')
        await expect(phaseCard(page, 6).getByTestId('quiz-phase-status')).toHaveText('Nog geen vragen')
        await expect(page.getByTestId('quiz-start')).toHaveCount(1)
        await expect(page.getByTestId('quiz-guest')).toBeVisible()
        // Only the one unlocking title per locked phase is named; never other unwatched titles.
        await expect(page.getByTestId('quiz-hub')).not.toContainText('Thor')
        await expect(page.getByTestId('quiz-hub')).not.toContainText('Captain America: The First Avenger')
        // A guest's Start goes to sign-in (fn_answer_quiz needs an account).
        await expect(page.getByTestId('quiz-start')).toHaveAttribute('href', /\/login\?redirect=(%2F|\/)quiz(%2F|\/)1$/)
        // "Alle fases": open for a guest too, Start goes to sign-in; no totals without an account.
        await expect(page.getByTestId('quiz-all')).toHaveAttribute('data-state', 'open')
        await expect(page.getByTestId('quiz-all-status')).toHaveText('3 vragen door elkaar uit alles wat je zag')
        await expect(page.getByTestId('quiz-all-start')).toHaveAttribute('href', /\/login\?redirect=(%2F|\/)quiz(%2F|\/)all$/)
        await expect(page.getByTestId('quiz-totals')).toHaveCount(0)
        expect(quiz.selects.length).toBeGreaterThan(0)
        for (const search of quiz.selects) {
            expect(search).not.toContain('*')
            expect(search).not.toContain('correct')
        }
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-quiz-hub-390.png`, fullPage: true })
        expect(errors).toEqual([])
    })

    test('quiz round (account): answer flow, result, and "Opnieuw" gives no XP', async ({ page }) => {
        const errors = trackErrors(page)
        const watched = ['iron-man', 'the-incredible-hulk']
        const quiz = await stubQuiz(page, watched)
        await signIn(page, watched, '/quiz')
        await expect(phaseCard(page, 1).getByTestId('quiz-phase-status')).toHaveText('3 van 8 vragen vrij')
        await phaseCard(page, 1).getByTestId('quiz-start').click()
        await expect(page).toHaveURL(/\/quiz\/1$/)

        await expect(heading(page)).toHaveText('Vraag 1 van 3')
        await expect(page.getByTestId('quiz-context')).toHaveText('Over Iron Man · Fase 1')
        await expect(page.getByTestId('quiz-option')).toHaveCount(4)
        await expect(page.locator('nav[data-nav="bottom"]')).toHaveCount(0)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-quiz-question-390.png`, fullPage: true })

        // Question texts are fetched for unlocked questions only, with explicit columns.
        const textSelect = decodeURIComponent(quiz.selects.find(search => search.includes('question'))!)
        expect(textSelect).toContain('id=in.(1,2,3)')

        // Q1 correct: Goed! +25 XP.
        await answer(page, true)
        await expect(page.getByTestId('quiz-feedback')).toHaveAttribute('data-correct', 'true')
        await expect(page.getByTestId('quiz-feedback')).toContainText('Goed!')
        await expect(page.getByTestId('quiz-xp')).toHaveText('+25 XP')
        await expect(page.locator('[data-testid="quiz-option"][data-result="correct"]')).toHaveCount(1)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-quiz-answer-390.png` })
        await page.getByTestId('quiz-next').click()

        // Q2 wrong: Fout + the right answer, no XP line.
        const q2 = await answer(page, false)
        await expect(page.getByTestId('quiz-feedback')).toHaveAttribute('data-correct', 'false')
        await expect(page.getByTestId('quiz-right-answer')).toHaveText(`Goed antwoord: ${q2.options[q2.correct_index]}`)
        await expect(page.getByTestId('quiz-xp')).toHaveCount(0)
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-quiz-wrong-390.png` })
        await page.getByTestId('quiz-next').click()

        // Q3 correct, then the result.
        await answer(page, true)
        await expect(page.getByTestId('quiz-next')).toHaveText('Bekijk je score')
        await page.getByTestId('quiz-next').click()
        await expect(page.getByTestId('quiz-score')).toHaveText('2 van 3')
        await expect(page.getByTestId('quiz-score-xp')).toHaveText('goed · +50 XP')
        await expect(page.getByTestId('quiz-result-item')).toHaveCount(3)
        await expect(page.locator('[data-testid="quiz-result-item"][data-correct="false"]')).toContainText(`Goed: ${q2.options[q2.correct_index]}`)
        await expect(page.getByTestId('quiz-unlock-next')).toHaveText('Kijk Thor om de volgende vraag van Fase 1 vrij te spelen.')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-quiz-result-390.png`, fullPage: true })

        // "Opnieuw": even a correct answer gives no XP now.
        await page.getByTestId('quiz-again').click()
        await expect(heading(page)).toHaveText('Vraag 1 van 3')
        await answer(page, true)
        await expect(page.getByTestId('quiz-xp')).toHaveCount(0)
        await expect(page.getByTestId('quiz-no-xp')).toHaveText('Geen XP: alleen je eerste poging telt')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-quiz-retry-390.png` })
        await page.getByTestId('quiz-next').click()
        await answer(page, true)
        await page.getByTestId('quiz-next').click()
        await answer(page, true)
        await page.getByTestId('quiz-next').click()
        await expect(page.getByTestId('quiz-score')).toHaveText('3 van 3')
        await expect(page.getByTestId('quiz-score-xp')).toHaveText('goed · geen nieuwe XP')

        expect(quiz.answers.filter(a => a.xp > 0).map(a => a.id)).toEqual([question(1).id, question(3).id])
        expect(quiz.answers.slice(3).every(a => !a.first && a.xp === 0)).toBe(true)
        expect(errors).toEqual([])
    })

    test('quiz "Alle fases" (account): totals, unanswered first, mixed phases, no XP on retry', async ({ page }) => {
        const errors = trackErrors(page)
        const watched = ['iron-man', 'the-incredible-hulk', 'iron-man-3']
        const quiz = await stubQuiz(page, watched, [{ id: 1, correct: true }])
        await signIn(page, watched, '/quiz')

        // Totals count first attempts from quiz_answers.
        await expect(page.getByTestId('quiz-total-answered')).toContainText('1')
        await expect(page.getByTestId('quiz-total-correct')).toContainText('1')
        await expect(page.getByTestId('quiz-total-score')).toContainText('100%')
        await expect(page.getByTestId('quiz-all-status')).toHaveText('4 vragen door elkaar. Eerst de 3 die je nog niet beantwoordde.')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/quiz-all-hub-390.png`, fullPage: true })

        await page.getByTestId('quiz-all-start').click()
        await expect(page).toHaveURL(/\/quiz\/all$/)
        await expect(heading(page)).toHaveText('Vraag 1 van 4')

        // Only unlocked questions are fetched; the one answered before comes last.
        const textSelect = decodeURIComponent(quiz.selects.find(search => search.includes('question'))!)
        expect(textSelect).toMatch(/id=in\.\((?:\d+,){3}\d+\)/)
        const contexts: string[] = []
        const seen: number[] = []
        for (let i = 0; i < 4; i++) {
            contexts.push((await page.getByTestId('quiz-context').textContent()) ?? '')
            const q = await answer(page, true)
            seen.push(q.id)
            await page.getByTestId('quiz-next').click()
        }
        expect(seen.at(-1)).toBe(1)
        expect(contexts.some(c => c.includes('Fase 1'))).toBe(true)
        expect(contexts).toContain('Over Iron Man 3 · Fase 2')

        // Result: question 1 was answered before, so it earns nothing; the hub names one title.
        await expect(page.getByTestId('quiz-score')).toHaveText('4 van 4')
        await expect(page.getByTestId('quiz-score-xp')).toHaveText('goed · +75 XP')
        await expect(page.getByTestId('quiz-unlock-next')).toHaveText('Kijk Thor om nieuwe vragen vrij te spelen.')
        expect(quiz.answers.find(a => a.id === 1)).toMatchObject({ first: false, xp: 0 })
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/quiz-all-result-390.png`, fullPage: true })
        expect(errors).toEqual([])
    })

    test('title page reviews (guest, unwatched title): one line instead of rating card and write button, spoiler review collapsed until "Toon"', async ({ page }) => {
        const errors = trackErrors(page)
        await freshDevice(page, guestProgress(['iron-man']))
        await stubReviews(page)
        await page.goto('/title/the-incredible-hulk')

        const block = page.getByTestId('title-reviews')
        await expect(block.getByTestId('reviews-heading')).toHaveText('Reviews · 128')
        await expect(block.getByTestId('reviews-watch-first')).toHaveText('Markeer als gezien om een cijfer of review te geven')
        await expect(block.getByTestId('title-rating')).toHaveCount(0)
        await expect(block.getByTestId('reviews-write')).toHaveCount(0)

        const spoiler = block.locator('[data-testid="review-card"][data-review-id="12"]')
        await expect(spoiler).toHaveAttribute('data-collapsed', 'true')
        await expect(spoiler.getByTestId('review-spoiler')).toContainText('Bevat spoilers over latere titels')
        await expect(spoiler.getByTestId('review-body')).toHaveCount(0)
        expect(await page.content()).not.toContain('Tony Stark al met Ross')
        await expect(block.locator('[data-review-id="11"]').getByTestId('review-body')).toBeVisible()
        await block.scrollIntoViewIfNeeded()
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-reviews-guest-390.png`, fullPage: true })

        await spoiler.getByRole('button', { name: 'Toon de review van Daan' }).click()
        await expect(spoiler.getByTestId('review-body')).toHaveText(/Tony Stark al met Ross/)
        expect(errors).toEqual([])
    })

    test('write a review with the spoiler switch (account)', async ({ page }) => {
        const errors = trackErrors(page)
        const watched = ['iron-man', 'the-incredible-hulk', 'thor']
        const ratingWrites: Array<Record<string, unknown>> = []
        await page.route(`${SUPABASE_STUB_URL}/rest/v1/ratings**`, (route) => {
            if (route.request().method() === 'GET') return json(route, 200, [])
            ratingWrites.push(route.request().postDataJSON() as Record<string, unknown>)
            return route.fulfill({ status: 201, body: '' })
        })
        const posts = await stubReviews(page, { ...HULK_REVIEWS, title_id: 3, total: 0, stats: null, reviews: [] })
        // Clients have no grants on the reviews table: nothing may query it directly.
        const directReviewQueries: string[] = []
        page.on('request', (request) => {
            if (request.url().startsWith(`${SUPABASE_STUB_URL}/rest/v1/reviews`)) directReviewQueries.push(request.url())
        })
        await signIn(page, watched, '/title/thor')

        const block = page.getByTestId('title-reviews')
        await expect(block.getByTestId('reviews-empty')).toHaveText('Nog geen reviews. Schrijf de eerste.')
        await expect(block.getByTestId('title-rating')).toContainText('+25 XP')
        await block.getByTestId('reviews-write').click()
        const sheet = page.getByTestId('review-sheet')
        await expect(sheet).toBeVisible()
        await expect(sheet.getByRole('heading', { name: 'Review voor Thor' })).toBeVisible()
        await expect(sheet.getByTestId('review-sheet-post')).toBeDisabled()
        await sheet.getByRole('radio', { name: '4 sterren' }).click()
        await sheet.getByTestId('review-sheet-body').fill('Hemsworth is perfect gecast. De scènes op aarde zijn grappiger dan ik dacht.')
        await sheet.getByRole('switch', { name: 'Bevat spoilers over latere titels' }).click()
        await expect(sheet.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-review-sheet-390.png` })
        await sheet.getByTestId('review-sheet-post').click()

        await expect(sheet).toBeHidden()
        await expect(page.getByText('Je review staat online')).toBeVisible()
        expect(posts).toHaveLength(1)
        expect(posts[0]).toMatchObject({ slug: 'thor', contains_spoilers: true, locale: 'nl' })
        expect(ratingWrites.some(row => row.rating === 4 && row.title_id === 3 && row.user_id === USER_ID)).toBe(true)
        await expect(block.getByTestId('reviews-heading')).toHaveText('Reviews · 1')
        // The own review never collapses for its author.
        await expect(block.locator('[data-review-id="99"]').getByTestId('review-body')).toBeVisible()

        // After a reload the account is restored: the stars, not the sign-in link.
        await page.reload()
        await expect(block.getByTestId('title-rating-stars')).toBeVisible()
        expect(directReviewQueries).toEqual([])
        expect(errors).toEqual([])
    })
})

test.describe('desktop 1280', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('quiz hub, question with keys 1–4 and result', async ({ page }) => {
        const errors = trackErrors(page)
        const watched = ['iron-man', 'the-incredible-hulk']
        await stubQuiz(page, watched)
        await signIn(page, watched, '/quiz')
        await expect(phaseCard(page, 2).getByTestId('quiz-phase-status')).toHaveText('0 van 6 vrij · Kijk eerst Iron Man 3')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-quiz-hub-1280.png`, fullPage: true })
        await phaseCard(page, 1).getByTestId('quiz-start').click()
        await expect(heading(page)).toHaveText('Fase 1 · Vraag 1 van 3')
        await expect(page.getByText('Esc om te stoppen')).toBeVisible()
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-quiz-question-1280.png`, fullPage: true })

        const q1 = question(1)
        await page.keyboard.press(String(q1.correct_index + 1))
        await expect(page.getByTestId('quiz-xp')).toHaveText('+25 XP')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-quiz-answer-1280.png`, fullPage: true })
        await page.getByTestId('quiz-next').click()
        await answer(page, true)
        await page.getByTestId('quiz-next').click()
        await answer(page, false)
        await page.getByTestId('quiz-next').click()
        await expect(page.getByTestId('quiz-score')).toHaveText('2 van 3')
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-quiz-result-1280.png`, fullPage: true })
        await page.getByTestId('quiz-done').click()
        await expect(page).toHaveURL(/\/quiz$/)
        expect(errors).toEqual([])
    })

    test('title page reviews (guest, watched title): rating card with sign-in link and write button', async ({ page }) => {
        await freshDevice(page, guestProgress(['iron-man', 'the-incredible-hulk']))
        await stubReviews(page)
        await page.goto('/title/the-incredible-hulk')
        const block = page.getByTestId('title-reviews')
        await expect(block.getByTestId('reviews-watch-first')).toHaveCount(0)
        await expect(block.getByTestId('title-rating-average')).toHaveText('Gemiddeld 4,1 uit 2.340 beoordelingen')
        await expect(block.getByTestId('title-rating-sign-in')).toHaveText('Log in om een cijfer te geven')
        await expect(block.getByTestId('reviews-write')).toHaveAttribute('href', /\/login\?redirect=/)
        await expect(block.locator('[data-review-id="12"]')).toHaveAttribute('data-collapsed', 'true')
        await block.scrollIntoViewIfNeeded()
        if (SCRATCHPAD) await page.screenshot({ path: `${SCRATCHPAD}/phase9-reviews-guest-1280.png`, fullPage: true })
    })
})
