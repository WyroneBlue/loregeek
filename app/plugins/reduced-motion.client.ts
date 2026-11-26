/**
 * Mirrors "Minder beweging" onto <html data-reduced-motion="true|false">.
 * An explicit choice overrides the OS preference in both directions; without
 * one the attribute is absent and prefers-reduced-motion applies (main.css).
 */
export default defineNuxtPlugin(() => {
    const settings = useSettingsStore()
    if (!settings.hydrated) settings.hydrate()
    watchEffect(() => {
        const root = document.documentElement
        if (settings.reducedMotion === null) delete root.dataset.reducedMotion
        else root.dataset.reducedMotion = String(settings.reducedMotion)
    })
})
