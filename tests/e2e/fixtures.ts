import { test as base, expect } from '@playwright/test'

const BLOCKED_RESOURCES = new Set(['image', 'font', 'media'])

/**
 * Shared E2E fixture:
 * - aborts images, fonts and media (keeps runs light),
 * - stubs every Supabase request with an empty JSON response,
 * - aborts any other non-local request so tests never hit the network.
 */
export const test = base.extend({
    context: async ({ context }, use) => {
        await context.route('**/*', async (route) => {
            const request = route.request()
            const url = new URL(request.url())
            if (BLOCKED_RESOURCES.has(request.resourceType())) return route.abort()
            if (url.hostname.includes('supabase')) {
                const body = request.method() === 'GET' ? '[]' : '{}'
                return route.fulfill({ status: 200, contentType: 'application/json', body })
            }
            if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return route.abort()
            return route.continue()
        })
        await use(context)
    },
})

export { expect }
