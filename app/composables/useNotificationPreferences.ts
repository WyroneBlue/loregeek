import type { Database } from '~~/types/supabase'

/** Per-type switches of notification_preferences (IQRAc). `badge_level` covers badges and levels. */
export const PREFERENCE_TYPES = ['new_release', 'ticket_available', 'friend', 'badge_level', 'plan_reminder', 'quiz'] as const
export type PreferenceType = (typeof PREFERENCE_TYPES)[number]

export interface NotificationPreferences {
    new_release: boolean
    ticket_available: boolean
    friend: boolean
    badge_level: boolean
    plan_reminder: boolean
    quiz: boolean
    /** UI switch only for now: remote push is not delivered yet (Android local notifications: phase 13). */
    push_enabled: boolean
    /** "HH:MM" or null (no quiet hours). */
    quiet_hours_start: string | null
    quiet_hours_end: string | null
}

/** Column defaults of notification_preferences (no row = these). */
export const DEFAULT_PREFERENCES: NotificationPreferences = {
    new_release: true,
    ticket_available: true,
    friend: true,
    badge_level: true,
    plan_reminder: true,
    quiz: false,
    push_enabled: false,
    quiet_hours_start: null,
    quiet_hours_end: null,
}

const COLUMNS = 'new_release, ticket_available, friend, badge_level, plan_reminder, quiz, push_enabled, quiet_hours_start, quiet_hours_end'

/** "22:00:00" -> "22:00". */
export function shortTime(value: string | null | undefined): string | null {
    const match = typeof value === 'string' ? /^(\d{2}):(\d{2})/.exec(value) : null
    return match ? `${match[1]}:${match[2]}` : null
}

/**
 * Reads and writes the own notification_preferences row (RLS: own row,
 * select/insert/update). Every change is an optimistic upsert, rolled back
 * when it fails.
 */
export function useNotificationPreferences() {
    const client = useSupabaseClient<Database>()
    const user = useSupabaseUser()
    const prefs = ref<NotificationPreferences>({ ...DEFAULT_PREFERENCES })
    const status = ref<'loading' | 'ready' | 'error'>('loading')

    async function load(): Promise<void> {
        const userId = user.value?.id
        if (!userId) return
        status.value = 'loading'
        const { data, error } = await client.from('notification_preferences').select(COLUMNS).eq('user_id', userId).maybeSingle()
        if (error) {
            status.value = 'error'
            return
        }
        prefs.value = data
            ? { ...DEFAULT_PREFERENCES, ...data, quiet_hours_start: shortTime(data.quiet_hours_start), quiet_hours_end: shortTime(data.quiet_hours_end) }
            : { ...DEFAULT_PREFERENCES }
        status.value = 'ready'
    }

    /** Throws when the write failed (the value is rolled back first). */
    async function save(patch: Partial<NotificationPreferences>): Promise<void> {
        const userId = user.value?.id
        if (!userId) throw new Error('Not signed in')
        const before = prefs.value
        prefs.value = { ...before, ...patch }
        const { error } = await client.from('notification_preferences')
            .upsert({ user_id: userId, ...prefs.value }, { onConflict: 'user_id' })
        if (error) {
            prefs.value = before
            throw error
        }
    }

    return { prefs, status, load, save }
}
