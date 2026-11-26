/**
 * Opens "Reis voltooid" (/journey-complete) once, right after the tick that
 * completes Hoofdverhaal on this device. Rule and reasoning:
 * shared/catalog/journey.ts. The baseline resets whenever progress is not
 * settled (boot, account sync), so a sync that brings in a finished journey
 * never opens it.
 */
import { isJourneyComplete, shouldOpenJourneyComplete } from '#shared/catalog'
import { getStorage, readJson, STORAGE_KEYS } from '~/utils/storage'

export default defineNuxtPlugin(() => {
    const catalog = useCatalogStore()
    const progress = useProgressStore()
    const router = useRouter()

    const complete = computed(() => isJourneyComplete(catalog.titles, progress.statusMap))
    let baseline: boolean | null = null

    watch([() => progress.ready, complete], ([ready, isComplete]) => {
        if (!ready) {
            baseline = null
            return
        }
        const wasComplete = baseline
        baseline = isComplete
        const alreadyShown = readJson<unknown>(getStorage(), STORAGE_KEYS.journeyShown, false) === true
        if (shouldOpenJourneyComplete({ wasComplete, isComplete, alreadyShown })) {
            void router.push('/journey-complete')
        }
    }, { immediate: true })
})
