import { applyCors, corsAllowedOrigins } from '../utils/cors'

/**
 * CORS allowlist for /api/* (server/utils/cors.ts). Runs before the rate
 * limit middleware (alphabetical order), so a preflight never counts.
 */
export default defineEventHandler((event) => {
    const config = useRuntimeConfig(event)
    const allowed = corsAllowedOrigins({ webOrigin: config.webOrigin, apiBase: config.public.apiBase })
    // A handled preflight ends here with an empty body.
    if (applyCors(event, allowed)) return ''
})
