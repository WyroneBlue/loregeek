/**
 * Admin form helpers. Client forms validate with the same Zod schemas as the
 * server (shared/schemas/admin.ts); these helpers turn Zod issues and server
 * field errors into i18n keys (admin.errors.*), so no raw schema message is
 * ever shown.
 */
import type { z } from 'zod'

export interface FieldMessage {
    key: string
    params?: Record<string, string | number>
}

export type FieldMessages = Record<string, FieldMessage>

/** Schema messages (client issues and server field errors) with their own copy. */
const MESSAGE_KEYS: Readonly<Record<string, string>> = {
    'Expected an https:// URL': 'admin.errors.httpsUrl',
    'Expected a kebab-case slug': 'admin.errors.slug',
    'Expected a snake_case code': 'admin.errors.code',
    'Expected an icon key': 'admin.errors.iconKey',
    'Expected an ISO country code': 'admin.errors.country',
    'series_key and season_number go together': 'admin.errors.seriesPair',
    'answer_index must point at an option': 'admin.errors.answerIndex',
    'options must be unique': 'admin.errors.optionsUnique',
    'Nothing to update': 'admin.errors.nothingToUpdate',
    'Expected a #RRGGBB colour': 'admin.errors.hexColour',
    'Expected a /models/….glb path': 'admin.errors.modelPath',
    'Code belongs to another extra': 'admin.errors.reservedCode',
    'Unknown area': 'admin.errors.unknownArea',
    'Unknown slot for this area': 'admin.errors.unknownSlot',
}

type Issue = z.core.$ZodIssue

function sizeMessage(issue: Issue & { code: 'too_small' | 'too_big' }): FieldMessage {
    const small = issue.code === 'too_small'
    const limit = Number(small ? (issue as { minimum: number | bigint }).minimum : (issue as { maximum: number | bigint }).maximum)
    if (issue.origin === 'string') {
        if (small && limit <= 1) return { key: 'admin.errors.required' }
        return { key: small ? 'admin.errors.tooShort' : 'admin.errors.tooLong', params: { limit } }
    }
    if (issue.origin === 'array' || issue.origin === 'set') {
        return { key: small ? 'admin.errors.tooFewItems' : 'admin.errors.tooManyItems', params: { limit } }
    }
    return { key: small ? 'admin.errors.tooSmall' : 'admin.errors.tooBig', params: { limit } }
}

/** One Zod issue -> i18n key + params. */
export function issueMessage(issue: Issue): FieldMessage {
    const known = MESSAGE_KEYS[issue.message]
    if (known) return { key: known }
    switch (issue.code) {
        case 'invalid_type':
            return issue.input === undefined || issue.input === null || issue.input === ''
                ? { key: 'admin.errors.required' }
                : { key: issue.expected === 'number' ? 'admin.errors.number' : 'admin.errors.invalid' }
        case 'too_small':
        case 'too_big':
            return sizeMessage(issue)
        case 'invalid_format':
            if (issue.format === 'url') return { key: 'admin.errors.httpsUrl' }
            if (issue.format === 'date') return { key: 'admin.errors.date' }
            return { key: 'admin.errors.format' }
        case 'invalid_value':
            return { key: 'admin.errors.enum' }
        case 'not_multiple_of':
            return { key: 'admin.errors.integer' }
        default:
            return { key: 'admin.errors.invalid' }
    }
}

/** First issue per dotted field path ("_" for the root). */
export function fieldMessagesFromZod(error: z.ZodError): FieldMessages {
    const messages: FieldMessages = {}
    for (const issue of error.issues) {
        const path = issue.path.length > 0 ? issue.path.map(String).join('.') : '_'
        messages[path] ??= issueMessage(issue)
    }
    return messages
}

/** Server 400 body: { data: { fieldErrors: { path: [message] } } }. */
export function fieldMessagesFromServer(error: unknown): FieldMessages | null {
    const data = (error as { data?: { data?: { fieldErrors?: Record<string, string[]> } } } | null)?.data?.data
    const fieldErrors = data?.fieldErrors
    if (!fieldErrors) return null
    const messages: FieldMessages = {}
    for (const [path, list] of Object.entries(fieldErrors)) {
        const first = list[0] ?? ''
        messages[path] = { key: MESSAGE_KEYS[first] ?? 'admin.errors.server' }
    }
    return messages
}

/** HTTP status of a failed admin request (409 for a conflict), or null. */
export function serverStatus(error: unknown): number | null {
    const source = error as { statusCode?: unknown, status?: unknown, data?: { statusCode?: unknown } } | null
    const status = source?.statusCode ?? source?.status ?? source?.data?.statusCode
    return typeof status === 'number' ? status : null
}

/**
 * Parses a form with a schema. Empty strings become null first (an empty
 * optional field means "no value"), numeric fields are converted.
 */
export function parseForm<T extends z.ZodType>(
    schema: T,
    values: Record<string, unknown>,
    numericFields: readonly string[] = [],
): { data: z.output<T>, errors: null } | { data: null, errors: FieldMessages } {
    const input: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(values)) {
        if (typeof value === 'string') {
            const trimmed = value.trim()
            if (trimmed === '') input[key] = null
            else if (numericFields.includes(key)) input[key] = Number.isFinite(Number(trimmed)) ? Number(trimmed) : trimmed
            else input[key] = value
        }
        else {
            input[key] = value
        }
    }
    const result = schema.safeParse(input)
    return result.success
        ? { data: result.data, errors: null }
        : { data: null, errors: fieldMessagesFromZod(result.error) }
}

/** Splits "a, b\nc" into trimmed, non-empty items. */
export function splitList(text: string, separator: RegExp = /[\n,]/): string[] {
    return text.split(separator).map(item => item.trim()).filter(Boolean)
}
