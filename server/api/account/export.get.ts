/**
 * GET /api/account/export: everything Loregeek stores about the signed-in
 * user as one JSON download (q0Da1). The service role reads every user table
 * (shared/account.ts USER_EXPORT_TABLES), always filtered by the verified
 * user id from the bearer token; secrets such as push tokens are left out.
 */
import { buildAccountExport, exportFileName, USER_EXPORT_TABLES, type AccountExportInput } from '#shared/account'

type Row = Record<string, unknown>

export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const db = adminClient()

    async function rows(table: string, column: string): Promise<Row[]> {
        const { data, error } = await db.from(table).select('*').eq(column, user.id)
        if (error) throw createError({ statusCode: 500, message: 'Export failed' })
        return (data ?? []) as Row[]
    }

    const [profileResult, friendsResult, ...tableRows] = await Promise.all([
        db.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        db.from('friends').select('*').or(`user_id.eq.${user.id},friend_id.eq.${user.id}`),
        ...USER_EXPORT_TABLES.map(({ table, column }) => rows(table, column)),
    ])
    if (profileResult.error || friendsResult.error) throw createError({ statusCode: 500, message: 'Export failed' })

    const tables: AccountExportInput['tables'] = {}
    USER_EXPORT_TABLES.forEach(({ key }, index) => {
        tables[key] = tableRows[index] as Row[]
    })

    const exportedAt = new Date().toISOString()
    const payload = buildAccountExport({
        exportedAt,
        account: { id: user.id, email: user.email ?? null, createdAt: user.created_at ?? null },
        profile: (profileResult.data as Row | null) ?? null,
        friends: (friendsResult.data ?? []) as Row[],
        tables,
    })

    setHeader(event, 'Content-Type', 'application/json; charset=utf-8')
    setHeader(event, 'Content-Disposition', `attachment; filename="${exportFileName(exportedAt)}"`)
    setHeader(event, 'Cache-Control', 'no-store')
    return payload
})
