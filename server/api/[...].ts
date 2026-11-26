/**
 * Catch-all for unknown API paths: a real 404 JSON error instead of the SPA
 * HTML with status 200, so clients and monitoring see the failure.
 */
export default defineEventHandler(() => {
    throw createError({ statusCode: 404, statusMessage: 'Not Found', data: { code: 'not_found' } })
})
