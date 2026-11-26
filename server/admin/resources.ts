/**
 * Admin CRUD definitions. Each route file under server/api/admin/** exports
 * one handler from here, so validation, auditing and warnings are identical
 * for every entity.
 */
import { createError } from 'h3'
import {
    adminBadgeCreateSchema,
    adminBadgeUpdateSchema,
    adminConfigBodySchema,
    adminProviderCreateSchema,
    adminProviderUpdateSchema,
    adminQuizCreateSchema,
    adminQuizUpdateSchema,
    adminReviewListQuerySchema,
    adminReviewUpdateSchema,
    adminSummaryCreateSchema,
    adminSummaryUpdateSchema,
    adminTitleCreateSchema,
    adminTitleUpdateSchema,
    codeSchema,
    CONFIG_VALUE_SCHEMAS,
    summaryEditorialWarnings,
    titleEditorialWarnings,
} from '../../shared/schemas'
import { dbError, defineAdminCrud, type AdminContext } from '../utils/adminCrud'
import { parseOrThrow } from '../utils/validate'

async function mcuFranchiseId(ctx: AdminContext): Promise<number> {
    const { data, error } = await ctx.db.from('franchises').select('id').eq('code', 'mcu').single()
    if (error) throw dbError(error)
    return data.id as number
}

export const adminTitles = defineAdminCrud({
    table: 'titles',
    order: { column: 'chronology_index', ascending: true },
    create: adminTitleCreateSchema,
    update: adminTitleUpdateSchema,
    prepareCreate: async (input, ctx) => ({ ...input, franchise_id: input.franchise_id ?? await mcuFranchiseId(ctx) }),
    warnings: row => titleEditorialWarnings(row as Parameters<typeof titleEditorialWarnings>[0]),
    summary: action => `${action} title {slug}`,
})

/** The admin API calls the answer column `answer_index`, so the column name never ships in client code. */
function toQuizRow<T extends { answer_index?: number }>(input: T): Omit<T, 'answer_index'> & { correct_index?: number } {
    const { answer_index, ...rest } = input
    return answer_index === undefined ? rest : { ...rest, correct_index: answer_index }
}

export const adminQuizzes = defineAdminCrud({
    table: 'quiz_questions',
    select: 'id, franchise_id, title_id, question, options, difficulty, correct_index, titles(title)',
    order: { column: 'id', ascending: true },
    create: adminQuizCreateSchema,
    update: adminQuizUpdateSchema,
    prepareCreate: async (input, ctx) => toQuizRow({ ...input, franchise_id: input.franchise_id ?? await mcuFranchiseId(ctx) }),
    prepareUpdate: input => toQuizRow(input),
    present: ({ correct_index, ...rest }) => ({ ...rest, answer_index: correct_index }),
    summary: action => `${action} quiz question {id} (title {title_id})`,
})

export const adminBadges = defineAdminCrud({
    table: 'badges',
    order: { column: 'sort_order', ascending: true },
    create: adminBadgeCreateSchema,
    update: adminBadgeUpdateSchema,
    summary: action => `${action} badge {code}`,
})

export const adminProviders = defineAdminCrud({
    table: 'ticket_providers',
    order: { column: 'name', ascending: true },
    create: adminProviderCreateSchema,
    update: adminProviderUpdateSchema,
    summary: action => `${action} ticket provider {code}`,
})

export const adminSummaries = defineAdminCrud({
    table: 'context_summaries',
    select: '*, titles(title)',
    order: { column: 'title_id', ascending: true },
    create: adminSummaryCreateSchema,
    update: adminSummaryUpdateSchema,
    warnings: row => summaryEditorialWarnings(row as Parameters<typeof summaryEditorialWarnings>[0]),
    summary: action => `${action} {status} recap for title {title_id}`,
})

export const adminConfig = defineAdminCrud({
    table: 'app_config',
    entity: 'app_config',
    key: { param: 'key', column: 'key', schema: codeSchema },
    order: { column: 'key', ascending: true },
    update: adminConfigBodySchema,
    upsertOnUpdate: true,
    prepareUpdate: (input, ctx) => {
        const valueSchema = CONFIG_VALUE_SCHEMAS[String(ctx.key)]
        const value = valueSchema ? parseOrThrow(valueSchema, input.value, 'Invalid config value') : input.value
        return {
            value,
            ...(input.description !== undefined ? { description: input.description } : {}),
            updated_at: new Date().toISOString(),
        }
    },
    summary: action => `${action} config {key}`,
})

export const adminReviews = defineAdminCrud({
    table: 'reviews',
    select: '*, titles(title), profiles(username, display_name)',
    order: { column: 'created_at', ascending: false },
    listQuery: adminReviewListQuerySchema,
    applyListQuery: (builder, query) => (query.status ? builder.eq('status', query.status) : builder),
    update: adminReviewUpdateSchema,
    prepareUpdate: async (input, ctx) => {
        const { data: existing, error } = await ctx.db.from('reviews').select('moderation').eq('id', ctx.key).maybeSingle()
        if (error) throw dbError(error)
        if (!existing) throw createError({ statusCode: 404, message: 'Review not found' })
        return {
            status: input.status,
            moderation: {
                ...((existing.moderation as Record<string, unknown> | null) ?? {}),
                source: 'admin',
                moderated_at: new Date().toISOString(),
            },
        }
    },
    summary: action => (action === 'update' ? 'update review {id} -> {status}' : `${action} review {id}`),
})
