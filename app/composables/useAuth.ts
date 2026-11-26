/**
 * Supabase auth for the Loregeek auth pages. Every method returns an
 * AuthFailure (friendly i18n key, see utils/authErrors.ts) instead of
 * throwing, and never exposes raw server messages. Only the public anon key
 * is used client-side.
 *
 * Every sign-in or sign-up attempt first calls requestGuestMerge(), so the
 * resulting session moves guest progress, mode and spoiler choice into the
 * account (utils/accountSession.ts, run by plugins/progress-sync.client.ts).
 */
import type { User } from '@supabase/supabase-js'
import { cancelGuestMerge, requestGuestMerge } from '~/utils/accountSession'
import { mapAuthError, safeRedirect, type AuthFailure } from '~/utils/authErrors'
import { getStorage, readJson, removeKey, STORAGE_KEYS, writeJson } from '~/utils/storage'
import type { Database } from '~~/types/supabase'

export type OAuthProvider = 'google' | 'apple'

/** Where to go after signing in when no redirect was asked for. */
export const DEFAULT_AFTER_SIGN_IN = '/timeline'

function sessionStore() {
    try {
        return (globalThis as { sessionStorage?: Storage }).sessionStorage ?? null
    }
    catch {
        return null
    }
}

export function useAuth() {
    const user = useSupabaseUser()
    const client = useSupabaseClient<Database>()

    const isLoggedIn = computed(() => !!user.value)

    function origin(): string {
        return window.location.origin
    }

    /** The signed-in user, waiting for the stored session on a fresh load. */
    async function currentUser(): Promise<User | null> {
        if (user.value) return user.value as User
        try {
            const { data } = await client.auth.getSession()
            return data.session?.user ?? null
        }
        catch {
            return null
        }
    }

    // Redirect target that survives an OAuth / email-link round trip.
    function rememberRedirect(path: string | null): void {
        const safe = safeRedirect(path)
        if (safe) writeJson(getStorage(), STORAGE_KEYS.authRedirect, safe)
        else removeKey(getStorage(), STORAGE_KEYS.authRedirect)
    }

    function takeRedirect(): string | null {
        const storage = getStorage()
        const value = safeRedirect(readJson<unknown>(storage, STORAGE_KEYS.authRedirect, null))
        removeKey(storage, STORAGE_KEYS.authRedirect)
        return value
    }

    // E-mail address for the check-email page (session only, never in the URL).
    function rememberPendingEmail(email: string): void {
        try {
            sessionStore()?.setItem(STORAGE_KEYS.pendingEmail, email)
        }
        catch {
            // Private mode: the page falls back to a generic sentence.
        }
    }

    function pendingEmail(): string | null {
        try {
            return sessionStore()?.getItem(STORAGE_KEYS.pendingEmail) ?? null
        }
        catch {
            return null
        }
    }

    async function attempt<R extends { data: unknown, error: unknown }>(run: () => Promise<R>, merge: boolean): Promise<{ data: R['data'] | null, failure: AuthFailure | null }> {
        if (merge) requestGuestMerge(getStorage())
        try {
            const { data, error } = await run()
            if (error) {
                if (merge) cancelGuestMerge(getStorage())
                return { data: null, failure: mapAuthError(error) }
            }
            return { data, failure: null }
        }
        catch (error) {
            if (merge) cancelGuestMerge(getStorage())
            return { data: null, failure: mapAuthError(error) }
        }
    }

    async function signInWithPassword(email: string, password: string): Promise<AuthFailure | null> {
        const { failure } = await attempt(() => client.auth.signInWithPassword({ email: email.trim(), password }), true)
        return failure
    }

    /** needsConfirmation: the project requires an e-mail confirmation first (no session yet). */
    async function signUp(email: string, password: string): Promise<{ failure: AuthFailure | null, needsConfirmation: boolean }> {
        const address = email.trim()
        const { data, failure } = await attempt(() => client.auth.signUp({
            email: address,
            password,
            options: { emailRedirectTo: `${origin()}/confirm` },
        }), true)
        if (failure) return { failure, needsConfirmation: false }
        const needsConfirmation = !data?.session
        if (needsConfirmation) rememberPendingEmail(address)
        return { failure: null, needsConfirmation }
    }

    async function resendSignup(email: string): Promise<AuthFailure | null> {
        const { failure } = await attempt(() => client.auth.resend({
            type: 'signup',
            email,
            options: { emailRedirectTo: `${origin()}/confirm` },
        }), false)
        return failure
    }

    async function sendPasswordReset(email: string): Promise<AuthFailure | null> {
        const address = email.trim()
        // The recovery link signs the user in on this device: merge like a login.
        const { failure } = await attempt(() => client.auth.resetPasswordForEmail(address, {
            redirectTo: `${origin()}/reset-password`,
        }), true)
        if (!failure) rememberPendingEmail(address)
        return failure
    }

    async function updatePassword(password: string): Promise<AuthFailure | null> {
        const { failure } = await attempt(() => client.auth.updateUser({ password }), false)
        return failure
    }

    /**
     * OAuth (Google / Apple). Provider setup is done in the Supabase dashboard;
     * when a provider is not enabled Supabase answers the authorize URL with a
     * 400 instead of a redirect. We probe that first so the button shows a
     * friendly error instead of a raw JSON page.
     */
    async function signInWithProvider(provider: OAuthProvider, redirect: string | null = null): Promise<AuthFailure | null> {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return { key: 'network', field: null }
        rememberRedirect(redirect)
        const { data, failure } = await attempt(() => client.auth.signInWithOAuth({
            provider,
            options: { redirectTo: `${origin()}/confirm`, skipBrowserRedirect: true },
        }), true)
        if (failure || !data?.url) {
            cancelGuestMerge(getStorage())
            return failure ?? { key: 'providerUnavailable', field: null }
        }
        try {
            const probe = await fetch(data.url, { redirect: 'manual', credentials: 'omit' })
            if (probe.type !== 'opaqueredirect' && probe.status >= 400) {
                cancelGuestMerge(getStorage())
                const body: unknown = await probe.json().catch(() => null)
                const mapped = mapAuthError(body ?? { status: probe.status })
                return mapped.key === 'unknown' || mapped.key === 'network' ? { key: 'providerUnavailable', field: null } : mapped
            }
        }
        catch {
            // The probe can be blocked (CORS, extensions); the redirect below still works.
        }
        window.location.assign(data.url)
        return null
    }

    async function signOut() {
        await client.auth.signOut()
        await navigateTo('/login')
    }

    /** Legacy helper (pre-rebuild pages); new pages use middleware: 'auth'. */
    async function requireAuth() {
        if (!(await currentUser())) {
            await navigateTo('/login')
            return false
        }
        return true
    }

    return {
        user,
        isLoggedIn,
        currentUser,
        rememberRedirect,
        takeRedirect,
        pendingEmail,
        signInWithPassword,
        signUp,
        resendSignup,
        sendPasswordReset,
        updatePassword,
        signInWithProvider,
        signOut,
        requireAuth,
    }
}
