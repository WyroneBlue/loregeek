/**
 * Posters and synopses per interface language: TMDB extraction, the overlay
 * keeping bundled translations, and the catalog store following the locale.
 */
import { fileURLToPath } from 'node:url'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { localizeTitle } from '#shared/catalog/localized'
import { overlayTitle } from '#shared/catalog/overlay'
import { mcuTitleSchema } from '#shared/schemas'
import { catalogLocalizedPlugin } from '../../scripts/lib/catalogLocalizedPlugin'
import { extractTmdbLocalized } from '../../shared/tmdbLocalized'
import { mcuTitles } from '~/data/catalog'
import { useCatalogStore } from '~/stores/catalog'

const thor = mcuTitles.find(title => title.slug === 'thor')!
const localizedThor = {
    ...thor,
    poster_url: 'https://image.tmdb.org/t/p/w500/en.jpg',
    overview: 'English synopsis.',
    localized: {
        nl: { poster_url: 'https://image.tmdb.org/t/p/w500/nl.jpg', overview: 'Nederlandse samenvatting.' },
        ja: { overview: '日本語のあらすじ。' },
    },
}

beforeEach(() => {
    setActivePinia(createPinia())
})

describe('localizeTitle', () => {
    it('swaps in the poster and synopsis of the locale', () => {
        const nl = localizeTitle(localizedThor, 'nl')
        expect(nl.poster_url).toBe('https://image.tmdb.org/t/p/w500/nl.jpg')
        expect(nl.overview).toBe('Nederlandse samenvatting.')
    })

    it('falls back to the English poster when only the synopsis is translated', () => {
        const ja = localizeTitle(localizedThor, 'ja')
        expect(ja.poster_url).toBe('https://image.tmdb.org/t/p/w500/en.jpg')
        expect(ja.overview).toBe('日本語のあらすじ。')
    })

    it('returns the same object for English and for languages without a translation', () => {
        expect(localizeTitle(localizedThor, 'en')).toBe(localizedThor)
        expect(localizeTitle(localizedThor, 'tr')).toBe(localizedThor)
    })

    it('uses the lazily loaded texts when the title carries no localized (client bundle)', () => {
        const { localized: _, ...bare } = localizedThor
        const texts = { thor: { overview: 'Uit de taalchunk.' } }
        expect(localizeTitle(bare, 'nl', texts).overview).toBe('Uit de taalchunk.')
        expect(localizeTitle(localizedThor, 'nl', texts).overview).toBe('Nederlandse samenvatting.')
        expect(localizeTitle(bare, 'en', texts)).toBe(bare)
    })

    it('passes the title schema', () => {
        expect(mcuTitleSchema.safeParse(localizedThor).success).toBe(true)
    })
})

describe('extractTmdbLocalized', () => {
    const details = {
        poster_path: '/en.jpg',
        overview: 'English synopsis.',
        images: {
            posters: [
                { file_path: '/nl-low.jpg', iso_639_1: 'nl', vote_average: 4, vote_count: 3 },
                { file_path: '/nl-best.jpg', iso_639_1: 'nl', vote_average: 5.4, vote_count: 2 },
                { file_path: '/textless.jpg', iso_639_1: null, vote_average: 9, vote_count: 9 },
                { file_path: '/en.jpg', iso_639_1: 'es', vote_average: 5, vote_count: 1 },
            ],
        },
        translations: {
            translations: [
                { iso_639_1: 'pt', iso_3166_1: 'PT', data: { overview: 'Sinopse PT.' } },
                { iso_639_1: 'pt', iso_3166_1: 'BR', data: { overview: 'Sinopse BR.' } },
                { iso_639_1: 'it', iso_3166_1: 'IT', data: { overview: '' } },
                { iso_639_1: 'en', iso_3166_1: 'US', data: { overview: 'English synopsis.' } },
            ],
        },
    }

    it('keeps the English poster and synopsis as the default', () => {
        const result = extractTmdbLocalized(details)
        expect(result.poster_url).toBe('https://image.tmdb.org/t/p/w500/en.jpg')
        expect(result.overview).toBe('English synopsis.')
    })

    it('picks the best-rated poster per language and the main-region synopsis', () => {
        const { localized } = extractTmdbLocalized(details)
        expect(localized.nl).toEqual({ poster_url: 'https://image.tmdb.org/t/p/w500/nl-best.jpg' })
        expect(localized.pt).toEqual({ overview: 'Sinopse BR.' })
    })

    it('leaves out languages that only repeat the English poster or have an empty synopsis', () => {
        const { localized } = extractTmdbLocalized(details)
        expect(localized.es).toBeUndefined()
        expect(localized.it).toBeUndefined()
        expect(Object.keys(localized).sort()).toEqual(['nl', 'pt'])
    })
})

describe('overlay and store', () => {
    it('keeps the bundled translations when the DB row has localized null', () => {
        const merged = overlayTitle(localizedThor, { slug: 'thor', localized: null })
        expect(merged?.localized).toEqual(localizedThor.localized)
    })

    it('takes the DB translations when the row has them', () => {
        const fromDb = { nl: { overview: 'Uit de DB.' } }
        const merged = overlayTitle(localizedThor, { slug: 'thor', localized: fromDb })
        expect(merged?.localized).toEqual({ nl: { overview: 'Uit de DB.' } })
    })

    it('serves the poster and synopsis of the active locale', () => {
        const store = useCatalogStore()
        store.applyOverlay([{ slug: 'thor', poster_url: localizedThor.poster_url, overview: localizedThor.overview, localized: localizedThor.localized }])
        expect(store.title('thor')?.overview).toBe('English synopsis.')

        store.setLocale('nl')
        expect(store.title('thor')?.poster_url).toBe('https://image.tmdb.org/t/p/w500/nl.jpg')
        expect(store.title('thor')?.overview).toBe('Nederlandse samenvatting.')

        store.setLocale('en')
        expect(store.title('thor')?.overview).toBe('English synopsis.')
    })
})

describe('catalogLocalizedPlugin (keeps eight languages out of the entry bundle)', () => {
    type Hook = (this: { addWatchFile: () => void, error: (message: string) => never }, ...args: string[]) => unknown
    const plugin = catalogLocalizedPlugin()
    const context = { addWatchFile: () => {}, error: (message: string): never => { throw new Error(message) } }
    const mcuPath = fileURLToPath(new URL('../../data/mcu-titles.json', import.meta.url))

    it('strips localized from the bundled catalogue files only', () => {
        const json = JSON.stringify([{ slug: 'thor', overview: 'x', localized: { nl: { overview: 'y' } } }])
        const stripped = (plugin.transform as Hook).call(context, json, mcuPath) as { code: string }
        expect(JSON.parse(stripped.code)).toEqual([{ slug: 'thor', overview: 'x' }])
        expect((plugin.transform as Hook).call(context, json, '/elsewhere/other.json')).toBeUndefined()
    })

    it('serves one language per virtual module, keyed by slug', () => {
        const id = (plugin.resolveId as Hook).call(context, 'virtual:catalog-localized/nl') as string
        const code = (plugin.load as Hook).call(context, id) as string
        const texts = JSON.parse(code.replace(/^export default /, '')) as Record<string, { overview?: string }>
        const withNl = mcuTitles.filter(title => title.localized?.nl)
        expect(withNl.length).toBeGreaterThan(0)
        for (const title of withNl) expect(texts[title.slug]).toEqual(title.localized!.nl)
        expect(() => (plugin.load as Hook).call(context, '\0virtual:catalog-localized/xx')).toThrow('Unknown catalogue locale')
    })
})
