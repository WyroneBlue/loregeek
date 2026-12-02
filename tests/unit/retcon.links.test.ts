import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hasVisibleRetcon, retconLinkKey, retconNoteKey, visibleRetconLinks } from '#shared/catalog'
import { mcuTitles, multiverseTitles, retcons } from '~/data/catalog'

const ROOT = resolve(import.meta.dirname, '../..')
const LOCALES = ['nl', 'en', 'es', 'pt', 'it', 'tr', 'ja', 'zh', 'ar']
const slugs = new Set([...mcuTitles, ...multiverseTitles].map(title => title.slug))
const homecoming = mcuTitles.find(title => title.slug === 'spider-man-homecoming')!

describe('retcon data', () => {
    it('points at existing titles and never at itself', () => {
        expect(retcons.length).toBeGreaterThan(0)
        for (const link of retcons) {
            expect(slugs.has(link.source_slug), link.source_slug).toBe(true)
            expect(slugs.has(link.affected_slug), link.affected_slug).toBe(true)
            expect(link.source_slug).not.toBe(link.affected_slug)
        }
    })

    it('has a translated description for every link in every locale', () => {
        for (const locale of LOCALES) {
            const messages = JSON.parse(readFileSync(resolve(ROOT, `i18n/locales/${locale}/components.json`), 'utf8'))
            const items = messages.components.retconLinks.items as Record<string, string>
            for (const link of retcons) expect(items[retconLinkKey(link)], `${locale} ${retconLinkKey(link)}`).toBeTruthy()
            expect(Object.keys(items)).toHaveLength(retcons.length)
        }
    })
})

describe('retcon notes', () => {
    it('have a translation for every title note in every locale', () => {
        const noted = [...mcuTitles, ...multiverseTitles].filter(title => title.retcon_notes !== null)
        expect(noted.length).toBeGreaterThan(0)
        for (const locale of LOCALES) {
            const messages = JSON.parse(readFileSync(resolve(ROOT, `i18n/locales/${locale}/components.json`), 'utf8'))
            const notes = messages.components.retconNotes as Record<string, string>
            for (const title of noted) expect(notes[retconNoteKey(title.slug)], `${locale} ${title.slug}`).toBeTruthy()
            expect(Object.keys(notes)).toHaveLength(noted.length)
        }
    })
})

describe('visibleRetconLinks', () => {
    it('shows a link only when both titles are watched', () => {
        const both = new Set(['spider-man-homecoming', 'spider-man-no-way-home'])
        expect(visibleRetconLinks('spider-man-homecoming', retcons, both).changedBy.map(l => l.source_slug)).toEqual(['spider-man-no-way-home'])
        expect(visibleRetconLinks('spider-man-no-way-home', retcons, both).changes.map(l => l.affected_slug)).toEqual(['spider-man-homecoming'])

        const one = new Set(['spider-man-homecoming'])
        expect(visibleRetconLinks('spider-man-homecoming', retcons, one)).toEqual({ changedBy: [], changes: [] })
    })

    it('works for multiverse titles', () => {
        const watched = new Set(['deadpool-and-wolverine', 'logan-fox'])
        expect(visibleRetconLinks('logan-fox', retcons, watched).changedBy).toHaveLength(1)
        expect(visibleRetconLinks('deadpool-and-wolverine', retcons, watched).changes.map(l => l.affected_slug)).toEqual(['logan-fox'])
    })

    it('never treats a self-reference as a link', () => {
        const self = [{ source_slug: 'ms-marvel', affected_slug: 'ms-marvel' }]
        expect(visibleRetconLinks('ms-marvel', self, new Set(['ms-marvel']))).toEqual({ changedBy: [], changes: [] })
    })
})

describe('hasVisibleRetcon (row tag)', () => {
    it('follows the same rule as the links', () => {
        expect(hasVisibleRetcon(homecoming, retcons, new Set(['spider-man-homecoming']))).toBe(homecoming.retcon_notes !== null && (homecoming.retcon_mention_slugs ?? []).length === 0)
        expect(hasVisibleRetcon(homecoming, retcons, new Set(['spider-man-homecoming', 'spider-man-no-way-home']))).toBe(true)
        expect(hasVisibleRetcon(homecoming, retcons, new Set())).toBe(false)
    })
})
