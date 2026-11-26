/**
 * DELETE /api/account: permanently deletes the signed-in user (ukFQC).
 * Body { confirmation } must match the user's username (or e-mail when no
 * username is set), checked against the database, not the client. Deleting
 * the auth user cascades to profiles and every user table (ON DELETE CASCADE,
 * docs/build-plan.md section 8 SHOULD 4). The client then signs out locally
 * and clears its loregeek:* storage.
 */
import { deleteAccountBodySchema, isDeleteConfirmationValid } from '#shared/account'

export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const { confirmation } = await readZodBody(event, deleteAccountBodySchema)
    const db = adminClient()

    const { data: profile, error: profileError } = await db
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .maybeSingle()
    if (profileError) throw createError({ statusCode: 500, message: 'Could not delete account' })

    const account = { username: (profile?.username as string | null | undefined) ?? null, email: user.email ?? null }
    if (!isDeleteConfirmationValid(confirmation, account)) {
        throw createError({
            statusCode: 400,
            statusMessage: 'Confirmation does not match',
            message: 'Confirmation does not match',
            data: { fieldErrors: { confirmation: ['Does not match'] } },
        })
    }

    const { error } = await db.auth.admin.deleteUser(user.id)
    if (error) throw createError({ statusCode: 500, message: 'Could not delete account' })

    setResponseStatus(event, 200)
    return { deleted: true }
})
