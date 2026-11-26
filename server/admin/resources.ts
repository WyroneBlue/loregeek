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
    summarize: (row, action) => `${action} title ${String(row.slug)}`,
})

export const adminQuizzes = defineAdminCrud({
    table: 'quiz_questions',
    order: { column: 'id', ascending: true },
    create: adminQuizCreateSchema,
    update: adminQuizUpdateSchema,
    prepareCreate: async (input, ctx) => ({ ...input, franchise_id: input.franchise_id ?? await mcuFranchiseId(ctx) }),
    summarize: (row, action) => `${action} quiz question ${String(row.id)} (title ${String(row.title_id)})`,
})

export const adminBadges = defineAdminCrud({
    table: 'badges',
    order: { column: 'sort_order', ascending: true },
    create: adminBadgeCreateSchema,
    update: adminBadgeUpdateSchema,
    summarize: (row, action) => `${action} badge ${String(row.code)}`,
})

export const adminProviders = defineAdminCrud({
    table: 'ticket_providers',
    order: { column: 'name', ascending: true },
    create: adminProviderCreateSchema,
    update: adminProviderUpdateSchema,
    summarize: (row, action) => `${action} ticket provider ${String(row.code)}`,
})

export const adminSummaries = defineAdminCrud({
    table: 'context_summaries',
    select: '*, titles(title)',
    order: { column: 'title_id', ascending: true },
    create: adminSummaryCreateSchema,
    update: adminSummaryUpdateSchema,
    warnings: row => summaryEditorialWarnings(row as Parameters<typeof summaryEditorialWarnings>[0]),
    summarize: (row, action) => `${action} ${String(row.status)} recap for title ${String(row.title_id)}`,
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
    summarize: (row, action) => `${action} config ${String(row.key)}`,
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
    summarize: (row, action) => `${action} review ${String(row.id)}${action === 'update' ? ` -> ${String(row.status)}` : ''}`,
})
