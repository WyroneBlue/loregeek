/**
 * Account rules shared by the client and the server routes
 * (server/api/account/*): the data export shape, the delete-account
 * confirmation and the avatar (poster path) format.
 * Pure: no Nuxt, no Supabase.
 */
import { z } from 'zod'

// ---------------------------------------------------------------------------
// Data export (GET /api/account/export)
// ---------------------------------------------------------------------------

/**
 * Every table that holds rows of one user, with the column that points at the
 * user. The export reads each of them (service role, filtered by the verified
 * user id); the delete route relies on ON DELETE CASCADE for all of them
 * (docs/build-plan.md section 8, SHOULD 4). Keep this list in sync with the
 * migrations: tests/unit/account.export.test.ts checks every key is present.
 */
export const USER_EXPORT_TABLES = [
    { key: 'progress', table: 'progress', column: 'user_id' },
    { key: 'ratings', table: 'ratings', column: 'user_id' },
    { key: 'reviews', table: 'reviews', column: 'user_id' },
    { key: 'review_submissions', table: 'review_submissions', column: 'user_id' },
    { key: 'review_reports', table: 'review_reports', column: 'user_id' },
    { key: 'ai_requests', table: 'ai_requests', column: 'user_id' },
    { key: 'user_badges', table: 'user_badges', column: 'user_id' },
    { key: 'xp_events', table: 'xp_events', column: 'user_id' },
    { key: 'quiz_scores', table: 'quiz_scores', column: 'user_id' },
    { key: 'quiz_answers', table: 'quiz_answers', column: 'user_id' },
    { key: 'notifications', table: 'notifications', column: 'user_id' },
    { key: 'notification_preferences', table: 'notification_preferences', column: 'user_id' },
    { key: 'push_subscriptions', table: 'push_subscriptions', column: 'user_id' },
    { key: 'watch_plans', table: 'watch_plans', column: 'user_id' },
    { key: 'recap_reads', table: 'recap_reads', column: 'user_id' },
    { key: 'easter_egg_discoveries', table: 'easter_egg_discoveries', column: 'user_id' },
] as const

export type UserTableKey = (typeof USER_EXPORT_TABLES)[number]['key'] | 'friends'

/** Every key of `data` in the export, profile and auth account included. */
export const EXPORT_DATA_KEYS = ['profile', 'friends', ...USER_EXPORT_TABLES.map(t => t.key)] as const

/** Columns that are secrets or device handles and never leave the server. */
export const EXPORT_REDACTED_COLUMNS: Readonly<Record<string, readonly string[]>> = {
    push_subscriptions: ['token'],
}

export const EXPORT_FORMAT_VERSION = 1

type Row = Record<string, unknown>

export interface AccountExportInput {
    exportedAt: string
    account: { id: string, email: string | null, createdAt: string | null }
    profile: Row | null
    /** friends rows where the user is either side. */
    friends: readonly Row[]
    /** Rows per table key; missing keys export as an empty list. */
    tables: Partial<Record<(typeof USER_EXPORT_TABLES)[number]['key'], readonly Row[]>>
}

export interface AccountExport {
    format: 'loregeek-account-export'
    version: number
    exportedAt: string
    account: AccountExportInput['account']
    data: { profile: Row | null, friends: Row[] } & Record<(typeof USER_EXPORT_TABLES)[number]['key'], Row[]>
}

function redact(table: string, rows: readonly Row[]): Row[] {
    const hidden = EXPORT_REDACTED_COLUMNS[table] ?? []
    return rows.map(row => Object.fromEntries(Object.entries(row).filter(([column]) => !hidden.includes(column))))
}

/** Builds the export payload. Every table key is always present (empty list when no rows). */
export function buildAccountExport(input: AccountExportInput): AccountExport {
    const tables = Object.fromEntries(
        USER_EXPORT_TABLES.map(({ key, table }) => [key, redact(table, input.tables[key] ?? [])]),
    ) as Record<(typeof USER_EXPORT_TABLES)[number]['key'], Row[]>
    return {
        format: 'loregeek-account-export',
        version: EXPORT_FORMAT_VERSION,
        exportedAt: input.exportedAt,
        account: input.account,
        data: { profile: input.profile, friends: [...input.friends], ...tables },
    }
}

/** "loregeek-export-2026-11-26.json" */
export function exportFileName(exportedAt: string): string {
    return `loregeek-export-${exportedAt.slice(0, 10)}.json`
}

// ---------------------------------------------------------------------------
// Delete account (DELETE /api/account)
// ---------------------------------------------------------------------------

export const DELETE_CONFIRMATION_MAX = 320

/** Request body: the user types their username (or e-mail when no username is set). */
export const deleteAccountBodySchema = z.object({
    confirmation: z.string().trim().min(1).max(DELETE_CONFIRMATION_MAX),
})

export type DeleteAccountBody = z.infer<typeof deleteAccountBodySchema>

/** What the user has to type: the username when set, otherwise the e-mail address. */
export function deleteConfirmationTarget(account: { username: string | null | undefined, email: string | null | undefined }): string | null {
    const username = account.username?.trim()
    if (username) return username.toLowerCase()
    const email = account.email?.trim()
    return email ? email.toLowerCase() : null
}

/** Case-insensitive, ignores surrounding spaces and a leading "@" on usernames. */
export function isDeleteConfirmationValid(
    input: string,
    account: { username: string | null | undefined, email: string | null | undefined },
): boolean {
    const target = deleteConfirmationTarget(account)
    if (!target) return false
    let typed = input.trim().toLowerCase()
    if (account.username?.trim()) typed = typed.replace(/^@+/, '')
    return typed.length > 0 && typed === target
}

// ---------------------------------------------------------------------------
// Avatar = a TMDB poster path (profiles_avatar_url_check)
// ---------------------------------------------------------------------------

/** Mirrors the DB check `avatar_url ~ '^/[A-Za-z0-9]+\.jpg$'`. */
export const AVATAR_PATH_PATTERN = /^\/[A-Za-z0-9]+\.jpg$/

export function isAvatarPath(value: unknown): value is string {
    return typeof value === 'string' && AVATAR_PATH_PATTERN.test(value)
}

/** "https://image.tmdb.org/t/p/w500/abc.jpg" -> "/abc.jpg"; null when it is not a TMDB poster. */
export function posterPathFromUrl(url: string | null | undefined): string | null {
    if (!url) return null
    const match = /^https:\/\/image\.tmdb\.org\/t\/p\/[a-z0-9]+(\/[A-Za-z0-9]+\.jpg)$/.exec(url)
    return match && isAvatarPath(match[1]) ? match[1] : null
}

export type PosterSize = 'w92' | 'w185' | 'w342' | 'w500'

/** Image URL for a stored avatar path; null for anything that fails the format check. */
export function avatarImageUrl(path: string | null | undefined, size: PosterSize = 'w185'): string | null {
    return isAvatarPath(path) ? `https://image.tmdb.org/t/p/${size}${path}` : null
}
