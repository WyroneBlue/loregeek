import type { LocaleObject } from '@nuxtjs/i18n'

/**
 * The settings store (`loregeek:locale`) owns the interface language; this
 * plugin applies it to vue-i18n and keeps <html lang/dir> in sync, so Arabic
 * flips the layout to right-to-left.
 */
export default defineNuxtPlugin(async (nuxtApp) => {
    const i18n = nuxtApp.$i18n as {
        locale: { value: string }
        locales: { value: LocaleObject[] }
        setLocale: (locale: string) => Promise<void>
    }
    const settings = useSettingsStore()
    if (!settings.hydrated) settings.hydrate()
    // Posters and synopses follow the interface language (shared/catalog/localized.ts).
    const catalog = useCatalogStore()

    // With strategy 'no_prefix' and the locale applied client-side, Nuxt i18n's
    // head handling does not update these attributes itself.
    const applyHtmlAttrs = (code: string) => {
        const meta = i18n.locales.value.find(l => l.code === code)
        document.documentElement.lang = code
        document.documentElement.dir = meta?.dir ?? 'ltr'
    }

    // setLocale (not a raw locale.value assignment) so the lazy-loaded message
    // bundle is fetched; always called because the active locale can already
    // match while its bundle is not loaded yet.
    // The catalogue's posters and synopses of a non-English language are a lazy
    // chunk; loading it alongside the messages avoids an English-poster flash.
    await Promise.all([i18n.setLocale(settings.locale), catalog.setLocale(settings.locale)])
    applyHtmlAttrs(settings.locale)

    watch(() => settings.locale, async (code) => {
        if (i18n.locale.value !== code) await i18n.setLocale(code)
        applyHtmlAttrs(code)
        void catalog.setLocale(code)
    })
})
