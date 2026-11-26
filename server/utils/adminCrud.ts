/**
 * One helper for every admin CRUD route: admin check, Zod validation of
 * params/query/body (400 with field errors), the write itself, an
 * admin_audit_log row for every write, and editorial warnings (which never
 * block a save) in the response.
 *
 *   export const adminTitles = defineAdminCrud({ table: 'titles', create: ..., update: ... })
 *   // server/api/admin/titles/index.post.ts
 *   export default adminTitles.create
 */
import type { PostgrestError, SupabaseClient, User } from '@supabase/supabase-js'
import { createError, defineEventHandler, type EventHandler, type H3Event } from 'h3'
import { z } from 'zod'
import type { EditorialWarning } from '../../shared/schemas/editorialWarnings'
import { adminClient, requireAdmin } from './admin'
import { getZodParams, getZodQuery, readZodBody } from './validate'

type Row = Record<string, unknown>
// The service-role client is untyped here; inputs are validated by the Zod schemas.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, 'public', any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FilterBuilder = any

export type AuditAction = 'create' | 'update' | 'delete'

export interface AdminContext {
    event: H3Event
    db: Db
    admin: User
}

export interface AdminKeyContext extends AdminContext {
    key: string | number
}

export interface AdminWriteResult {
    data: Row
    warnings: EditorialWarning[]
}

export interface AdminCrudConfig<
    TCreate extends z.ZodType = z.ZodType,
    TUpdate extends z.ZodType = z.ZodType,
    TQuery extends z.ZodType = z.ZodType,
> {
    table: string
    /** Audit entity name; defaults to the table. */
    entity?: string
    /** Route param and column that identify a row; defaults to a positive numeric `id`. */
    key?: { param: string, column: string, schema: z.ZodType<string | number> }
    select?: string
    order?: { column: string, ascending?: boolean }
    listQuery?: TQuery
    applyListQuery?: (builder: FilterBuilder, query: z.output<TQuery>) => FilterBuilder
    create?: TCreate
    update?: TUpdate
    /** PUT creates the row when the key does not exist yet (app_config). */
    upsertOnUpdate?: boolean
    prepareCreate?: (input: z.output<TCreate>, ctx: AdminContext) => Row | Promise<Row>
    prepareUpdate?: (input: z.output<TUpdate>, ctx: AdminKeyContext) => Row | Promise<Row>
    warnings?: (row: Row) => EditorialWarning[]
    summarize?: (row: Row, action: AuditAction) => string
}

export interface AdminCrudHandlers {
    list: EventHandler
    create: EventHandler
    update: EventHandler
    remove: EventHandler
}

const DEFAULT_KEY = { param: 'id', column: 'id', schema: z.coerce.number().int().positive() }

/** Maps Postgres errors to HTTP: unique 409, foreign key/check/not-null 400, rest 500. */
export function dbError(error: PostgrestError, fallbackStatus = 500) {
    const status = error.code === '23505'
        ? 409
        : ['23503', '23514', '23502', '22P02', '22007', '22023'].includes(error.code)
            ? 400
            : fallbackStatus
    return createError({ statusCode: status, statusMessage: 'Database error', message: error.message, data: { code: error.code } })
}

export interface AuditEntry {
    adminId: string
    entity: string
    entityId: string | number | null
    action: AuditAction
    summary?: string | null
}

/** Writes one admin_audit_log row. A failed audit insert is logged, never swallowed silently. */
export async function writeAdminAudit(db: Db, entry: AuditEntry): Promise<void> {
    const { error } = await db.from('admin_audit_log').insert({
        admin_id: entry.adminId,
        entity: entry.entity,
        entity_id: entry.entityId === null ? null : String(entry.entityId),
        action: entry.action,
        summary: entry.summary ?? null,
    })
    if (error) console.error(`admin_audit_log insert failed for ${entry.entity}/${entry.entityId}: ${error.message}`)
}

async function adminContext(event: H3Event): Promise<AdminContext> {
    const admin = await requireAdmin(event)
    return { event, db: adminClient() as Db, admin }
}

export function defineAdminCrud<
    TCreate extends z.ZodType = z.ZodType,
    TUpdate extends z.ZodType = z.ZodType,
    TQuery extends z.ZodType = z.ZodType,
>(config: AdminCrudConfig<TCreate, TUpdate, TQuery>): AdminCrudHandlers {
    const entity = config.entity ?? config.table
    const key = config.key ?? DEFAULT_KEY
    const keyParams = z.object({ [key.param]: key.schema })
    const select = config.select ?? '*'

    const readKey = (event: H3Event): string | number => getZodParams(event, keyParams)[key.param] as string | number
    const summarize = (row: Row, action: AuditAction): string =>
        config.summarize?.(row, action) ?? `${action} ${entity} ${String(row[key.column] ?? '')}`.trim()
    const warningsFor = (row: Row): EditorialWarning[] => config.warnings?.(row) ?? []

    const list = defineEventHandler(async (event) => {
        const { db } = await adminContext(event)
        const query = config.listQuery ? getZodQuery(event, config.listQuery) : undefined
        let builder: FilterBuilder = db.from(config.table).select(select)
        if (config.order) builder = builder.order(config.order.column, { ascending: config.order.ascending ?? true })
        if (config.applyListQuery && query !== undefined) builder = config.applyListQuery(builder, query)
        const { data, error } = await builder
        if (error) throw dbError(error)
        return data
    })

    const create = defineEventHandler(async (event): Promise<AdminWriteResult> => {
        if (!config.create) throw createError({ statusCode: 405, message: 'Method not allowed' })
        const ctx = await adminContext(event)
        const input = await readZodBody(event, config.create)
        const row = config.prepareCreate ? await config.prepareCreate(input, ctx) : (input as Row)
        const { data, error } = await ctx.db.from(config.table).insert(row).select().single()
        if (error) throw dbError(error, 400)
        await writeAdminAudit(ctx.db, {
            adminId: ctx.admin.id,
            entity,
            entityId: (data as Row)[key.column] as string | number,
            action: 'create',
            summary: summarize(data as Row, 'create'),
        })
        return { data: data as Row, warnings: warningsFor(data as Row) }
    })

    const update = defineEventHandler(async (event): Promise<AdminWriteResult> => {
        if (!config.update) throw createError({ statusCode: 405, message: 'Method not allowed' })
        const ctx = await adminContext(event)
        const keyValue = readKey(event)
        const input = await readZodBody(event, config.update)
        const row = config.prepareUpdate ? await config.prepareUpdate(input, { ...ctx, key: keyValue }) : (input as Row)
        const result = config.upsertOnUpdate
            ? await ctx.db.from(config.table).upsert({ ...row, [key.column]: keyValue }, { onConflict: key.column }).select().single()
            : await ctx.db.from(config.table).update(row).eq(key.column, keyValue).select().maybeSingle()
        if (result.error) throw dbError(result.error, 400)
        if (!result.data) throw createError({ statusCode: 404, message: `${entity} ${keyValue} not found` })
        const data = result.data as Row
        await writeAdminAudit(ctx.db, {
            adminId: ctx.admin.id,
            entity,
            entityId: keyValue,
            action: 'update',
            summary: summarize(data, 'update'),
        })
        return { data, warnings: warningsFor(data) }
    })

    const remove = defineEventHandler(async (event) => {
        const ctx = await adminContext(event)
        const keyValue = readKey(event)
        const { data, error } = await ctx.db.from(config.table).delete().eq(key.column, keyValue).select()
        if (error) throw dbError(error, 400)
        if (!data || data.length === 0) throw createError({ statusCode: 404, message: `${entity} ${keyValue} not found` })
        await writeAdminAudit(ctx.db, {
            adminId: ctx.admin.id,
            entity,
            entityId: keyValue,
            action: 'delete',
            summary: summarize(data[0] as Row, 'delete'),
        })
        return { deleted: true }
    })

    return { list, create, update, remove }
}
