import { franchiseFromHost } from '~/theme/franchises'

/**
 * Sets data-franchise on <html> from the subdomain (mcu.loregeek.com -> mcu)
 * so the themed CSS tokens apply. Defaults to mcu.
 */
export default defineNuxtPlugin(() => {
    const { key } = useFranchise()
    key.value = franchiseFromHost(window.location.hostname)
    document.documentElement.dataset.franchise = key.value
})
