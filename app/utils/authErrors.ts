/**
 * Maps Supabase auth errors to friendly i18n keys under `auth.errors.*`.
 * Raw server messages are never shown. `field` says which input the message
 * belongs under (the login error state puts it under the password, gOWWu);
 * null means a page-level alert.
 */
export type AuthErrorKey =
    | 'invalidCredentials'
    | 'emailNotConfirmed'
    | 'emailTaken'
    | 'weakPassword'
    | 'samePassword'
    | 'invalidEmail'
    | 'rateLimited'
    | 'signupDisabled'
    | 'providerUnavailable'
    | 'linkExpired'
    | 'network'
    | 'usernameTaken'
    | 'unknown'

export interface AuthFailure {
    key: AuthErrorKey
    field: 'email' | 'password' | null
}

interface ErrorLike {
    code?: unknown
    error_code?: unknown
    status?: unknown
    name?: unknown
    message?: unknown
    msg?: unknown
}

const BY_CODE: Record<string, AuthErrorKey> = {
    invalid_credentials: 'invalidCredentials',
    invalid_grant: 'invalidCredentials',
    email_not_confirmed: 'emailNotConfirmed',
    user_already_exists: 'emailTaken',
    email_exists: 'emailTaken',
    weak_password: 'weakPassword',
    same_password: 'samePassword',
    email_address_invalid: 'invalidEmail',
    email_address_not_authorized: 'invalidEmail',
    over_email_send_rate_limit: 'rateLimited',
    over_request_rate_limit: 'rateLimited',
    over_sms_send_rate_limit: 'rateLimited',
    signup_disabled: 'signupDisabled',
    email_provider_disabled: 'signupDisabled',
    provider_disabled: 'providerUnavailable',
    oauth_provider_not_supported: 'providerUnavailable',
    otp_expired: 'linkExpired',
    flow_state_expired: 'linkExpired',
    flow_state_not_found: 'linkExpired',
    bad_code_verifier: 'linkExpired',
    session_not_found: 'linkExpired',
    session_expired: 'linkExpired',
    // Postgres unique violation on profiles.username.
    '23505': 'usernameTaken',
}

const FIELD: Partial<Record<AuthErrorKey, AuthFailure['field']>> = {
    invalidCredentials: 'password',
    weakPassword: 'password',
    samePassword: 'password',
    emailTaken: 'email',
    invalidEmail: 'email',
}

function text(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function keyFor(error: ErrorLike): AuthErrorKey {
    const code = text(error.code) || text(error.error_code)
    if (code && BY_CODE[code]) return BY_CODE[code]
    const name = text(error.name)
    const message = (text(error.message) || text(error.msg)).toLowerCase()
    if (name === 'AuthRetryableFetchError' || error.status === 0 || message.includes('failed to fetch') || message.includes('networkerror')) return 'network'
    if (error.status === 429 || message.includes('rate limit')) return 'rateLimited'
    // Older GoTrue versions only send a message.
    if (message.includes('invalid login credentials')) return 'invalidCredentials'
    if (message.includes('email not confirmed')) return 'emailNotConfirmed'
    if (message.includes('already registered')) return 'emailTaken'
    if (message.includes('provider is not enabled') || message.includes('unsupported provider')) return 'providerUnavailable'
    if (message.includes('expired') || message.includes('code verifier')) return 'linkExpired'
    if (message.includes('password should be')) return 'weakPassword'
    if (name === 'AuthWeakPasswordError') return 'weakPassword'
    return 'unknown'
}

export function mapAuthError(error: unknown): AuthFailure {
    const key = error && typeof error === 'object' ? keyFor(error as ErrorLike) : 'unknown'
    return { key, field: FIELD[key] ?? null }
}

/** i18n key for an AuthFailure. */
export function authErrorMessageKey(failure: Pick<AuthFailure, 'key'>): string {
    return `auth.errors.${failure.key}`
}

/**
 * ASCII control characters and DEL. The URL parser strips tab and newlines,
 * so "/\t/evil.com" would normalize to "//evil.com" (another origin).
 */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/

/** Internal path to return to after signing in; anything else (other origins, "//host", control characters) is dropped. */
export function safeRedirect(value: unknown): string | null {
    const path = Array.isArray(value) ? value[0] : value
    if (typeof path !== 'string' || !path.startsWith('/')) return null
    if (CONTROL_CHARS.test(path)) return null
    if (path.startsWith('//') || path.startsWith('/\\')) return null
    return path
}
