/**
 * One helper for every admin CRUD route: admin check, Zod validation of
 * params/query/body (400 with field errors), the write plus its
 * admin_audit_log row in ONE transaction (fn_admin_write), and editorial
 * warnings (which never block a save) in the response.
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

/** Tables fn_admin_write accepts (it checks the same list). */
export type AdminTable = 'titles' | 'quiz_questions' | 'badges' | 'ticket_providers' | 'context_summaries' | 'app_config' | 'reviews' | 'collectibles'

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
    table: AdminTable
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
    /** Shapes rows in list and write responses (e.g. rename columns for the client). */
    present?: (row: Row) => Row
    warnings?: (row: Row) => EditorialWarning[]
    /** Audit summary; {column} placeholders are filled from the written row in the database. */
    summary?: (action: AuditAction) => string
}

export interface AdminCrudHandlers {
    list: EventHandler
    create: EventHandler
    update: EventHandler
    remove: EventHandler
}

const DEFAULT_KEY = { param: 'id', column: 'id', schema: z.coerce.number().int().positive() }

/** Maps Postgres errors to HTTP: unique 409, foreign key/check/not-null/format 400, rest 500. */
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

/**
 * Standalone audit row, for admin actions that are not a single-row write
 * (TMDB enrich). Throws on failure so the request fails instead of going unaudited.
 */
export async function writeAdminAudit(db: Db, entry: AuditEntry): Promise<void> {
    const { error } = await db.from('admin_audit_log').insert({
        admin_id: entry.adminId,
        entity: entry.entity,
        entity_id: entry.entityId === null ? null : String(entry.entityId),
        action: entry.action,
        summary: entry.summary ?? null,
    })
    if (error) throw dbError(error)
}

interface AdminWriteArgs {
    table: AdminTable
    entity: string
    action: AuditAction
    keyColumn: string
    key: string | number | null
    row?: Row
    summary: string | null
    upsert?: boolean
}

/** The write and its audit row commit or fail together (fn_admin_write). */
export async function adminWrite(ctx: AdminContext, args: AdminWriteArgs): Promise<Row | null> {
    const { data, error } = await ctx.db.rpc('fn_admin_write', {
        p_admin_id: ctx.admin.id,
        p_entity: args.entity,
        p_table: args.table,
        p_action: args.action,
        p_key_column: args.keyColumn,
        p_key: args.key === null ? null : String(args.key),
        p_row: args.row ?? {},
        p_summary: args.summary,
        p_upsert: args.upsert ?? false,
    })
    if (error) throw dbError(error, 400)
    return (data as Row | null) ?? null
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
    const present = config.present ?? ((row: Row) => row)

    const readKey = (event: H3Event): string | number => getZodParams(event, keyParams)[key.param] as string | number
    const summaryFor = (action: AuditAction): string =>
        config.summary?.(action) ?? `${action} ${entity} {${key.column}}`
    const warningsFor = (row: Row): EditorialWarning[] => config.warnings?.(row) ?? []
    const notFound = (keyValue: string | number) => createError({ statusCode: 404, message: `${entity} ${keyValue} not found` })

    const list = defineEventHandler(async (event) => {
        const { db } = await adminContext(event)
        const query = config.listQuery ? getZodQuery(event, config.listQuery) : undefined
        let builder: FilterBuilder = db.from(config.table).select(select)
        if (config.order) builder = builder.order(config.order.column, { ascending: config.order.ascending ?? true })
        if (config.applyListQuery && query !== undefined) builder = config.applyListQuery(builder, query)
        const { data, error } = await builder
        if (error) throw dbError(error)
        return (data as Row[]).map(present)
    })

    const create = defineEventHandler(async (event): Promise<AdminWriteResult> => {
        if (!config.create) throw createError({ statusCode: 405, message: 'Method not allowed' })
        const ctx = await adminContext(event)
        const input = await readZodBody(event, config.create)
        const row = config.prepareCreate ? await config.prepareCreate(input, ctx) : (input as Row)
        const data = await adminWrite(ctx, {
            table: config.table, entity, action: 'create', keyColumn: key.column, key: null, row, summary: summaryFor('create'),
        })
        if (!data) throw createError({ statusCode: 500, message: `${entity} was not created` })
        return { data: present(data), warnings: warningsFor(data) }
    })

    const update = defineEventHandler(async (event): Promise<AdminWriteResult> => {
        if (!config.update) throw createError({ statusCode: 405, message: 'Method not allowed' })
        const ctx = await adminContext(event)
        const keyValue = readKey(event)
        const input = await readZodBody(event, config.update)
        const row = config.prepareUpdate ? await config.prepareUpdate(input, { ...ctx, key: keyValue }) : (input as Row)
        const data = await adminWrite(ctx, {
            table: config.table,
            entity,
            action: 'update',
            keyColumn: key.column,
            key: keyValue,
            row: config.upsertOnUpdate ? { ...row, [key.column]: keyValue } : row,
            summary: summaryFor('update'),
            upsert: config.upsertOnUpdate,
        })
        if (!data) throw notFound(keyValue)
        return { data: present(data), warnings: warningsFor(data) }
    })

    const remove = defineEventHandler(async (event) => {
        const ctx = await adminContext(event)
        const keyValue = readKey(event)
        const data = await adminWrite(ctx, {
            table: config.table, entity, action: 'delete', keyColumn: key.column, key: keyValue, summary: summaryFor('delete'),
        })
        if (!data) throw notFound(keyValue)
        return { deleted: true }
    })

    return { list, create, update, remove }
}
