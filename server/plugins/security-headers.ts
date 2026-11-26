import { createHash } from 'node:crypto'
import { BASE_SECURITY_HEADERS, buildContentSecurityPolicy, inlineScriptBodies } from '../../shared/securityHeaders'

/**
 * Adds the Content-Security-Policy (and the base security headers) to every
 * HTML document Nitro renders on the web deploy. Static files get the base
 * headers through routeRules in nuxt.config.ts. See shared/securityHeaders.ts.
 */
export default defineNitroPlugin((nitroApp) => {
    nitroApp.hooks.hook('render:response', (response, { event }) => {
        if (typeof response.body !== 'string') return
        const contentType = String(response.headers?.['content-type'] ?? '')
        if (contentType && !contentType.includes('text/html')) return

        const config = useRuntimeConfig(event)
        const scriptHashes = inlineScriptBodies(response.body)
            .map(body => createHash('sha256').update(body, 'utf8').digest('base64'))

        response.headers = {
            ...response.headers,
            ...BASE_SECURITY_HEADERS,
            'Content-Security-Policy': buildContentSecurityPolicy({
                supabaseUrl: config.public.supabase?.url,
                apiBase: config.public.apiBase,
                scriptHashes,
            }),
        }
    })
})
