import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { expect, test } from '@playwright/test'
import { E2E_OUTPUT_DIR } from '../../playwright.config'

/**
 * Phase 9 acceptance (build plan): the client build contains no
 * "correct_index" and no quiz answer data. Runs against this lane's static
 * build (.output-e2e-<lane>/public), which the web server built before the
 * first test. Quiz questions only ever come from the database; there is no
 * quiz JSON in the bundle at all, so no question text may appear either.
 */
const ROOT = resolve(import.meta.dirname, '../..')
const PUBLIC_DIR = join(ROOT, E2E_OUTPUT_DIR, 'public')
const TEXT_FILES = /\.(m?js|css|html|json|webmanifest|txt|map)$/

interface QuizRow { question: string, options: string[], correct_index: number }
const questions = JSON.parse(readFileSync(join(ROOT, 'data/quiz-questions.json'), 'utf8')) as QuizRow[]

function textFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((entry) => {
        const path = join(dir, entry)
        if (statSync(path).isDirectory()) return textFiles(path)
        return TEXT_FILES.test(entry) ? [path] : []
    })
}

test('client build output has no correct_index and no quiz answer data', () => {
    const files = textFiles(PUBLIC_DIR)
    expect(files.length, `no build output in ${PUBLIC_DIR}`).toBeGreaterThan(10)

    const withColumn: string[] = []
    const withQuestions: string[] = []
    for (const file of files) {
        const text = readFileSync(file, 'utf8')
        if (text.includes('correct_index')) withColumn.push(file)
        if (questions.some(q => text.includes(q.question))) withQuestions.push(file)
    }
    console.log(`bundle check: ${files.length} files in ${E2E_OUTPUT_DIR}/public, ${withColumn.length} with "correct_index", ${withQuestions.length} with quiz question text`)
    expect(withColumn).toEqual([])
    expect(withQuestions).toEqual([])
})

/**
 * Phase 15 bundle budget: the entry script plus every chunk it imports
 * statically (what the browser must download before the app starts) stays
 * under ENTRY_GZIP_BUDGET_KB gzipped, and three.js / gsap are never part of
 * it (the 3D views load them lazily). Measured at phase 15: 240 kB gzip
 * (758 kB raw; mostly the bundled catalogue data, Vue, Pinia, i18n and
 * supabase-js). Budget = that + ~15%. Raise it only on purpose.
 */
const ENTRY_GZIP_BUDGET_KB = 276

/** Static import graph of the entry chunk (dynamic import() edges are lazy and excluded). */
function staticChunks(entry: string): string[] {
    const seen = new Set<string>()
    const queue = [entry]
    while (queue.length > 0) {
        const file = queue.shift()!
        if (seen.has(file) || !existsSync(file)) continue
        seen.add(file)
        const code = readFileSync(file, 'utf8')
        for (const match of code.matchAll(/(?:\bfrom|\bimport)\s*["']\.\/([^"']+\.js)["']/g)) {
            queue.push(join(file, '..', match[1]!))
        }
    }
    return [...seen]
}

test('entry JS stays under the gzip budget and has no three.js or gsap', () => {
    const html = readFileSync(join(PUBLIC_DIR, '200.html'), 'utf8')
    const entrySrc = html.match(/<script[^>]+type="module"[^>]+src="\/([^"]+\.js)"/)?.[1]
        ?? html.match(/<script[^>]+src="\/([^"]+\.js)"[^>]+type="module"/)?.[1]
    expect(entrySrc, 'entry script in 200.html').toBeTruthy()

    const chunks = staticChunks(join(PUBLIC_DIR, entrySrc!))
    let raw = 0
    let gzip = 0
    const offenders: string[] = []
    for (const file of chunks) {
        const code = readFileSync(file)
        raw += code.length
        gzip += gzipSync(code, { level: 9 }).length
        const text = code.toString('utf8')
        if (text.includes('__THREE__') || text.includes('THREE.WebGLRenderer') || /\bgsap\b/.test(text)) offenders.push(file)
    }
    const gzipKb = gzip / 1024
    console.log(`bundle budget: entry ${entrySrc} + ${chunks.length - 1} static chunks = ${(raw / 1024).toFixed(1)} kB raw, ${gzipKb.toFixed(1)} kB gzip (budget ${ENTRY_GZIP_BUDGET_KB} kB)`)
    expect(offenders, 'three.js / gsap in the entry').toEqual([])
    expect(gzipKb).toBeLessThanOrEqual(ENTRY_GZIP_BUDGET_KB)
})
