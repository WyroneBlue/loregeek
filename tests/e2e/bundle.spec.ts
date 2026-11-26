import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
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
