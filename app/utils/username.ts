/**
 * Username rules, mirrored from the profiles CHECK constraint
 * (`username ~ '^[a-z0-9_]{3,20}$'`) and the unique index on lower(username).
 * Pure, so the choose-username page and unit tests share it.
 */
export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/
export const USERNAME_MIN = 3
export const USERNAME_MAX = 20
export const DISPLAY_NAME_MAX = 40

export type UsernameProblem = 'empty' | 'tooShort' | 'tooLong' | 'invalidChars'

/** Lowercase, without surrounding spaces or a leading "@" (the field shows its own "@"). */
export function normalizeUsername(value: string): string {
    return value.trim().replace(/^@+/, '').toLowerCase()
}

/** First problem with an already normalized username, or null when it matches the DB rule. */
export function validateUsername(value: string): UsernameProblem | null {
    if (value.length === 0) return 'empty'
    if (!/^[a-z0-9_]*$/.test(value)) return 'invalidChars'
    if (value.length < USERNAME_MIN) return 'tooShort'
    if (value.length > USERNAME_MAX) return 'tooLong'
    return USERNAME_PATTERN.test(value) ? null : 'invalidChars'
}

/** Trimmed display name, or null when empty (profiles.display_name is 1–40 chars or null). */
export function normalizeDisplayName(value: string): string | null {
    const trimmed = value.trim().slice(0, DISPLAY_NAME_MAX).trim()
    return trimmed.length > 0 ? trimmed : null
}
