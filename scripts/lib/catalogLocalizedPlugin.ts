/**
 * Vite plugin (client build only, nuxt.config.ts): keeps the per-language
 * posters and synopses (`localized`, shared/catalog/localized.ts) out of the
 * entry bundle.
 *
 * The bundled catalogue (data/mcu-titles.json, data/multiverse-titles.json) is
 * imported by app/data/catalog.ts and so lands in the entry chunk. The
 * `localized` field of every title holds eight languages and is ~170 kB gzip,
 * while a visitor needs at most one of them. This plugin:
 * - strips `localized` from those two files when the client imports them, and
 * - serves `virtual:catalog-localized/<locale>`: slug -> poster/synopsis of one
 *   language, which stores/catalog.ts imports lazily (one chunk per language).
 *
 * Server code, scripts and unit tests read the JSON files directly and keep
 * the full data. vitest.config.ts registers the plugin with `stripBundled:
 * false`, so the store's lazy import also resolves there.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { LOCALIZED_TITLE_LOCALES, type LocalizedTitleText, type TitleLocalized } from '../../shared/catalog/localized'

const VIRTUAL_PREFIX = 'virtual:catalog-localized/'
const RESOLVED_PREFIX = `\0${VIRTUAL_PREFIX}`
const CATALOG_FILES = ['mcu-titles.json', 'multiverse-titles.json']
    .map(name => fileURLToPath(new URL(`../../data/${name}`, import.meta.url)))

interface CatalogRow {
    slug: string
    localized?: TitleLocalized
}

export function catalogLocalizedPlugin(options: { stripBundled?: boolean } = {}): Plugin {
    const stripBundled = options.stripBundled ?? true
    return {
        name: 'loregeek:catalog-localized',
        // Before vite:json, so the transform still sees the raw JSON text.
        enforce: 'pre',
        resolveId(id) {
            return id.startsWith(VIRTUAL_PREFIX) ? `\0${id}` : undefined
        },
        load(id) {
            if (!id.startsWith(RESOLVED_PREFIX)) return
            const locale = id.slice(RESOLVED_PREFIX.length)
            const known = LOCALIZED_TITLE_LOCALES.find(code => code === locale)
            if (!known) return this.error(`Unknown catalogue locale "${locale}"`)
            const texts: Record<string, LocalizedTitleText> = {}
            for (const file of CATALOG_FILES) {
                this.addWatchFile(file)
                const rows = JSON.parse(readFileSync(file, 'utf8')) as CatalogRow[]
                for (const row of rows) {
                    const text = row.localized?.[known]
                    if (text) texts[row.slug] = text
                }
            }
            return `export default ${JSON.stringify(texts)}`
        },
        transform(code, id) {
            if (!stripBundled || !CATALOG_FILES.includes(id.split('?')[0]!)) return
            const rows = JSON.parse(code) as CatalogRow[]
            for (const row of rows) delete row.localized
            return { code: JSON.stringify(rows), map: null }
        },
    }
}
