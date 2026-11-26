/**
 * Server-side admin check for the admin route middleware: 401 without a
 * session, 403 when profiles.is_admin is not true. is_admin is never read
 * by the client itself.
 */
export default defineEventHandler(async (event) => {
    const admin = await requireAdmin(event)
    return { isAdmin: true as const, id: admin.id, email: admin.email ?? null }
})
