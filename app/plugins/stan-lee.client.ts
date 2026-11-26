/**
 * Stan Lee cameo (EeSbg): about one visit in twenty he drops by a few seconds
 * after the app opens. A toast says so; every visit counts in
 * easter_egg_discoveries.count. Nothing happens with "Verborgen extra's" off.
 */
export const STAN_LEE_CHANCE = 0.05
export const STAN_LEE_DELAY_MS = 3000

export default defineNuxtPlugin((nuxtApp) => {
    const { discover } = useEasterEggs()
    nuxtApp.hook('app:mounted', () => {
        if (Math.random() >= STAN_LEE_CHANCE) return
        setTimeout(() => void discover('stan_lee'), STAN_LEE_DELAY_MS)
    })
})
