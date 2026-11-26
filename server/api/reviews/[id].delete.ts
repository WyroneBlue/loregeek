import { serverFailure } from '../../utils/errors'

/**
 * DELETE /api/reviews/:id: deletes the signed-in user's own review. Only the
 * author's row matches; another user's id deletes nothing (204 either way, so
 * the route does not reveal which ids exist). The review_submissions log is
 * untouched, so deleting does not reset the submission rate limit.
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = Number(getRouterParam(event, 'id'))
    if (!Number.isInteger(id) || id <= 0) {
        throw createError({ statusCode: 400, message: 'Invalid review id' })
    }

    const { error } = await adminClient()
        .from('reviews')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id)
    if (error) throw serverFailure('reviews.delete', error)

    setResponseStatus(event, 204)
    return null
})
