import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const LOCALES_DIR = resolve(import.meta.dirname, '../../i18n/locales')

type Messages = { [key: string]: string | Messages }

function flatten(messages: Messages, prefix = ''): string[] {
    return Object.entries(messages).flatMap(([key, value]) =>
        typeof value === 'string' ? [`${prefix}${key}`] : flatten(value, `${prefix}${key}.`),
    )
}

function readLocale(code: string): Map<string, Messages> {
    const dir = join(LOCALES_DIR, code)
    const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort()
    return new Map(files.map(f => [f, JSON.parse(readFileSync(join(dir, f), 'utf8')) as Messages]))
}

function getValue(messages: Messages, key: string): string | undefined {
    const value = key.split('.').reduce<string | Messages | undefined>(
        (node, part) => (typeof node === 'object' ? node[part] : undefined),
        messages,
    )
    return typeof value === 'string' ? value : undefined
}

function placeholders(message: string): string {
    return [...new Set([...message.matchAll(/\{(\w+)\}/g)].map(m => m[1]!))].sort().join(',')
}

const en = readLocale('en')
const LOCALES = ['nl', 'es', 'pt', 'it', 'tr', 'ar', 'zh', 'ja']
// admin and dev are internal and stay English: only en and nl ship them, the
// other locales fall back to en (see nuxt.config.ts).
const INTERNAL_FILES = ['admin.json', 'dev.json']
const locales = new Map(LOCALES.map(code => [code, readLocale(code)]))

function expectedFiles(code: string): string[] {
    return [...en.keys()].filter(f => code === 'nl' || !INTERNAL_FILES.includes(f))
}

describe.each(LOCALES)('i18n en/%s parity', (code) => {
    const locale = locales.get(code)!

    it('has the expected feature files', () => {
        expect([...locale.keys()]).toEqual(expectedFiles(code))
    })

    for (const file of expectedFiles(code)) {
        const enMessages = en.get(file)!
        it(`${file}: has exactly the en keys`, () => {
            const enKeys = flatten(enMessages).sort()
            const keys = flatten(locale.get(file) ?? {}).sort()
            expect(keys.filter(k => !enKeys.includes(k)), `keys only in ${code}`).toEqual([])
            expect(enKeys.filter(k => !keys.includes(k)), `keys missing in ${code}`).toEqual([])
        })

        it(`${file}: placeholders match en per key`, () => {
            const messages = locale.get(file) ?? {}
            const mismatches = flatten(enMessages).filter((key) => {
                const value = getValue(messages, key)
                return value !== undefined && placeholders(value) !== placeholders(getValue(enMessages, key)!)
            })
            expect(mismatches).toEqual([])
        })
    }
})

describe('i18n locale files', () => {
    it('feature files never define the same top-level key twice', () => {
        for (const locale of [en, ...locales.values()]) {
            const seen = new Map<string, string>()
            for (const [file, messages] of locale) {
                for (const key of Object.keys(messages)) {
                    expect(seen.get(key), `${key} in ${file} and ${seen.get(key)}`).toBeUndefined()
                    seen.set(key, file)
                }
            }
        }
    })

    it('has no empty strings', () => {
        for (const locale of [en, ...locales.values()]) {
            for (const messages of locale.values()) {
                const empty = flatten(messages).filter(key => getValue(messages, key) === '')
                expect(empty).toEqual([])
            }
        }
    })
})
