/**
 * Mirrors the in-app "reduced motion" setting onto <html data-reduced-motion>.
 * When the setting is off the attribute is removed, so the OS preference
 * (prefers-reduced-motion) applies. See main.css.
 */
export default defineNuxtPlugin(() => {
    const { settings } = useSettings()
    watchEffect(() => {
        const root = document.documentElement
        if (settings.reducedMotion) root.dataset.reducedMotion = 'true'
        else delete root.dataset.reducedMotion
    })
})
