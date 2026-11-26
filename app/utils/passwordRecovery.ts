/**
 * The reset-password page (yeC6n) only offers the new-password form after
 * Supabase reported a PASSWORD_RECOVERY event for this page load, i.e. the
 * user really arrived through the recovery link. A signed-in user who opens
 * /reset-password by hand, or a link without a recovery session, gets an
 * explanation plus "Vraag een nieuwe link aan" instead.
 */
export const PASSWORD_RECOVERY_STATE_KEY = 'auth-password-recovery'

export type ResetPageState = 'checking' | 'ready' | 'expired' | 'no-link'

export interface ResetPageInput {
    /** The link came back with error / error_code (expired or already used). */
    urlError: boolean
    /** A PASSWORD_RECOVERY auth event was seen on this page load. */
    recovery: boolean
    /** There is a session to update the password for. */
    signedIn: boolean
}

export function resetPageState(input: ResetPageInput): Exclude<ResetPageState, 'checking'> {
    if (input.urlError) return 'expired'
    if (input.recovery && input.signedIn) return 'ready'
    return 'no-link'
}
