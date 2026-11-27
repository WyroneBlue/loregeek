/**
 * Admin CRUD for collectibles. Not built with defineAdminCrud: the API speaks
 * the contract shape (shared/schemas/collectible.ts, franchise as a code)
 * instead of the table row, and a delete is refused while discoveries exist.
 * The admin check, Zod validation and the write plus its admin_audit_log row
 * in one transaction (fn_admin_write) are the same as for every other entity.
 */
import { createError, defineEventHandler, type H3Event } from 'h3'
import { z } from 'zod'
import { adminCollectibleSchema, codeSchema, type Collectible } from '../../shared/schemas'
import { adminClient, requireAdmin } from '../utils/admin'
import { adminWrite, dbError, type AdminContext, type AdminWriteResult } from '../utils/adminCrud'
import {
    COLLECTIBLE_COLUMNS,
    collectibleDeleteConflict,
    collectibleFromRow,
    collectibleToRow,
    type CollectibleRow,
} from '../utils/collectibles'
import { getZodParams, readZodBody } from '../utils/validate'

const TABLE = 'collectibles'
const codeParams = z.object({ code: codeSchema.max(40) })

async function adminContext(event: H3Event): Promise<AdminContext> {
    const admin = await requireAdmin(event)
    return { event, db: adminClient() as AdminContext['db'], admin }
}

/** Same body as a Zod failure, for rules that need the database or the route. */
function fieldError(field: string, message: string) {
    return createError({ statusCode: 400, statusMessage: 'Invalid body', message: 'Invalid body', data: { fieldErrors: { [field]: [message] } } })
}

async function franchiseCodes(ctx: AdminContext): Promise<Map<number, string>> {
    const { data, error } = await ctx.db.from('franchises').select('id, code')
    if (error) throw dbError(error)
    return new Map((data as { id: number, code: string }[]).map(row => [row.id, row.code]))
}

async function franchiseId(ctx: AdminContext, code: string): Promise<number> {
    for (const [id, franchise] of await franchiseCodes(ctx)) {
        if (franchise === code) return id
    }
    throw fieldError('franchise', 'Unknown franchise')
}

/** Every collectible, disabled ones included. */
const list = defineEventHandler(async (event): Promise<Collectible[]> => {
    const ctx = await adminContext(event)
    const [franchises, rows] = await Promise.all([
        franchiseCodes(ctx),
        ctx.db.from(TABLE).select(COLLECTIBLE_COLUMNS).order('sort_order', { ascending: true }).order('code', { ascending: true }),
    ])
    if (rows.error) throw dbError(rows.error)
    return (rows.data as unknown as CollectibleRow[]).map(row => collectibleFromRow(row, franchises.get(row.franchise_id) ?? ''))
})

const create = defineEventHandler(async (event): Promise<AdminWriteResult> => {
    const ctx = await adminContext(event)
    const input = await readZodBody(event, adminCollectibleSchema)
    const row = collectibleToRow(input, await franchiseId(ctx, input.franchise))
    const data = await adminWrite(ctx, {
        table: TABLE, entity: TABLE, action: 'create', keyColumn: 'code', key: null, row: { ...row }, summary: 'create collectible {code}',
    })
    if (!data) throw createError({ statusCode: 500, message: 'collectible was not created' })
    return { data: collectibleFromRow(data as unknown as CollectibleRow, input.franchise), warnings: [] }
})

/** Replaces the whole item; the code in the route identifies it and cannot change. */
const update = defineEventHandler(async (event): Promise<AdminWriteResult> => {
    const ctx = await adminContext(event)
    const { code } = getZodParams(event, codeParams)
    const input = await readZodBody(event, adminCollectibleSchema)
    if (input.code !== code) throw fieldError('code', 'Code cannot change')
    const row = collectibleToRow(input, await franchiseId(ctx, input.franchise))
    const data = await adminWrite(ctx, {
        table: TABLE, entity: TABLE, action: 'update', keyColumn: 'code', key: code, row: { ...row }, summary: 'update collectible {code}',
    })
    if (!data) throw createError({ statusCode: 404, message: `collectible ${code} not found` })
    return { data: collectibleFromRow(data as unknown as CollectibleRow, input.franchise), warnings: [] }
})

const remove = defineEventHandler(async (event) => {
    const ctx = await adminContext(event)
    const { code } = getZodParams(event, codeParams)
    const found = await ctx.db.from('easter_egg_discoveries').select('user_id', { count: 'exact', head: true }).eq('code', code)
    if (found.error) throw dbError(found.error)
    const conflict = collectibleDeleteConflict(code, found.count ?? 0)
    if (conflict) throw conflict
    const data = await adminWrite(ctx, {
        table: TABLE, entity: TABLE, action: 'delete', keyColumn: 'code', key: code, summary: 'delete collectible {code}',
    })
    if (!data) throw createError({ statusCode: 404, message: `collectible ${code} not found` })
    return { deleted: true }
})

export const adminCollectibles = { list, create, update, remove }
