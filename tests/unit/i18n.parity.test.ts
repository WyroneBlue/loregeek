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

const en = readLocale('en')
const nl = readLocale('nl')

describe('i18n en/nl parity', () => {
    it('has the same feature files', () => {
        expect([...nl.keys()]).toEqual([...en.keys()])
    })

    for (const [file, enMessages] of en) {
        it(`${file}: nl has exactly the en keys`, () => {
            const enKeys = flatten(enMessages).sort()
            const nlKeys = flatten(nl.get(file) ?? {}).sort()
            expect(nlKeys.filter(k => !enKeys.includes(k)), 'keys only in nl').toEqual([])
            expect(enKeys.filter(k => !nlKeys.includes(k)), 'keys missing in nl').toEqual([])
        })
    }

    it('feature files never define the same top-level key twice', () => {
        for (const locale of [en, nl]) {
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
        for (const locale of [en, nl]) {
            for (const messages of locale.values()) {
                const empty = flatten(messages).filter((key) => {
                    const value = key.split('.').reduce<string | Messages | undefined>(
                        (node, part) => (typeof node === 'object' ? node[part] : undefined),
                        messages,
                    )
                    return value === ''
                })
                expect(empty).toEqual([])
            }
        }
    })
})
