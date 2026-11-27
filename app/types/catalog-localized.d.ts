/** Lazy per-language posters and synopses (scripts/lib/catalogLocalizedPlugin.ts). */
declare module 'virtual:catalog-localized/*' {
    const texts: import('#shared/catalog/localized').LocalizedTextsBySlug
    export default texts
}
