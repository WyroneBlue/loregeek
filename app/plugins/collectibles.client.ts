import { getStorage } from '~/utils/storage'

/**
 * Loads the collectibles once per app session (stores/collectibles.ts: the
 * server's list, else the cached one, else the built-in MCU set), without
 * blocking the start, and keeps the store on the active franchise and
 * interface language.
 *
 * Dev and automated test builds also get `data-hunt` on <html>: whatever
 * hidden collectible is on screen right now, as `code@area:slot`. It only
 * exposes; nothing is ever forced by it.
 */
export default defineNuxtPlugin((nuxtApp) => {
    const collectibles = useCollectiblesStore()
    const { key } = useFranchise()
    const { api } = useApi()
    const config = useRuntimeConfig()
    const i18n = nuxtApp.$i18n as { locale: { value: string }, t: (key: string) => string, te: (key: string) => boolean }

    watch(key, franchise => collectibles.setFranchise(franchise), { immediate: true })
    watch(() => i18n.locale.value, code => collectibles.setLocale(code), { immediate: true })
    // The built-in stones have translated names in the locale files; the admin's own names win.
    collectibles.setLocaleNames((code) => {
        const key = `extras.stones.${code}.name`
        return i18n.te(key) ? i18n.t(key) : null
    })

    void collectibles.load(async () => {
        if (!navigator.onLine) throw new Error('offline')
        return api<unknown>('/api/collectibles', { auth: 'none' })
    }, getStorage())

    if (import.meta.dev || config.public.nativeStub === true) {
        const { shownLabels } = useCollectibleHunt()
        watch(shownLabels, (labels) => {
            if (labels.length > 0) document.documentElement.dataset.hunt = labels.join(',')
            else delete document.documentElement.dataset.hunt
        }, { immediate: true })
    }
})
