import { aiRecapsAvailable } from '../../utils/recapAi'

/**
 * GET /api/summary/status: whether "Jouw verhaal" can be used. Never exposes
 * the key itself. The app hides the story tab when `available` is false; an
 * unreachable endpoint means offline, not "off".
 */
export default defineEventHandler(() => {
    return { available: aiRecapsAvailable(useRuntimeConfig()) }
})
