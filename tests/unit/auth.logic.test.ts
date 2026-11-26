import { describe, expect, it } from 'vitest'
import { authErrorMessageKey, mapAuthError, safeRedirect } from '~/utils/authErrors'
import { normalizeDisplayName, normalizeUsername, USERNAME_PATTERN, validateUsername } from '~/utils/username'

describe('username rules (profiles CHECK ^[a-z0-9_]{3,20}$)', () => {
    it('normalizes to lowercase without spaces or a leading @', () => {
        expect(normalizeUsername('  @Sam_Kijkt ')).toBe('sam_kijkt')
        expect(normalizeUsername('@@ABC')).toBe('abc')
    })

    it('reports the first problem', () => {
        expect(validateUsername('')).toBe('empty')
        expect(validateUsername('ab')).toBe('tooShort')
        expect(validateUsername('a'.repeat(21))).toBe('tooLong')
        expect(validateUsername('sam kijkt')).toBe('invalidChars')
        expect(validateUsername('sam-kijkt')).toBe('invalidChars')
        expect(validateUsername('élan')).toBe('invalidChars')
    })

    it('accepts exactly what the DB accepts', () => {
        for (const name of ['sam', 'sam_kijkt', 'a1_', 'x'.repeat(20)]) {
            expect(validateUsername(name)).toBeNull()
            expect(USERNAME_PATTERN.test(name)).toBe(true)
        }
    })

    it('display name: trimmed, max 40, empty becomes null', () => {
        expect(normalizeDisplayName('  Sam  ')).toBe('Sam')
        expect(normalizeDisplayName('   ')).toBeNull()
        expect(normalizeDisplayName('x'.repeat(50))).toHaveLength(40)
    })
})

describe('auth error mapping', () => {
    it('maps Supabase codes to friendly keys and fields', () => {
        expect(mapAuthError({ code: 'invalid_credentials', status: 400 })).toEqual({ key: 'invalidCredentials', field: 'password' })
        expect(mapAuthError({ code: 'user_already_exists' })).toEqual({ key: 'emailTaken', field: 'email' })
        expect(mapAuthError({ code: 'weak_password' })).toEqual({ key: 'weakPassword', field: 'password' })
        expect(mapAuthError({ code: 'email_not_confirmed' })).toEqual({ key: 'emailNotConfirmed', field: null })
        expect(mapAuthError({ code: 'over_email_send_rate_limit' }).key).toBe('rateLimited')
        expect(mapAuthError({ code: 'otp_expired' }).key).toBe('linkExpired')
        expect(mapAuthError({ code: '23505' }).key).toBe('usernameTaken')
    })

    it('reads the raw GoTrue body (error_code / msg)', () => {
        expect(mapAuthError({ code: 400, error_code: 'validation_failed', msg: 'Unsupported provider: provider is not enabled' }).key).toBe('providerUnavailable')
        expect(mapAuthError({ msg: 'Invalid login credentials' }).key).toBe('invalidCredentials')
    })

    it('network failures and unknown errors', () => {
        expect(mapAuthError({ name: 'AuthRetryableFetchError', status: 0 }).key).toBe('network')
        expect(mapAuthError(new TypeError('Failed to fetch')).key).toBe('network')
        expect(mapAuthError({ status: 429 }).key).toBe('rateLimited')
        expect(mapAuthError({ message: 'Something odd' })).toEqual({ key: 'unknown', field: null })
        expect(mapAuthError(null).key).toBe('unknown')
        expect(authErrorMessageKey({ key: 'network' })).toBe('auth.errors.network')
    })
})

describe('safeRedirect', () => {
    it('keeps internal paths only', () => {
        expect(safeRedirect('/profile?tab=1')).toBe('/profile?tab=1')
        expect(safeRedirect(['/timeline'])).toBe('/timeline')
        expect(safeRedirect('//evil.example')).toBeNull()
        expect(safeRedirect('/\\evil.example')).toBeNull()
        expect(safeRedirect('https://evil.example')).toBeNull()
        expect(safeRedirect(undefined)).toBeNull()
    })

    it('rejects control characters that normalize into another origin', () => {
        expect(safeRedirect('/\t/evil.com')).toBeNull()
        expect(safeRedirect('/\n/evil.com')).toBeNull()
        expect(safeRedirect('/\r\n/evil.com')).toBeNull()
        expect(safeRedirect('/\u0000/evil.com')).toBeNull()
        expect(safeRedirect('/timeline\u007F')).toBeNull()
        // Sanity: the URL parser really turns the tab variant into another host.
        expect(new URL('/\t/evil.com', 'https://app.example').host).toBe('evil.com')
    })
})
