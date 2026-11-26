/**
 * Feature flags (app_config.features). Turning a flag OFF applies to every
 * user at once, so it needs a confirmation first (H4n9wU); turning one on
 * does not.
 */
export type FeatureFlags = Record<string, boolean>

/** Flags with their own label and confirmation copy (admin.settings.flags.*). */
export const KNOWN_FEATURE_FLAGS = [
    'quizzes_enabled',
    'leaderboard_enabled',
    'friends_enabled',
    'tickets_enabled',
    'notifications_enabled',
] as const

export function isKnownFeatureFlag(key: string): key is typeof KNOWN_FEATURE_FLAGS[number] {
    return (KNOWN_FEATURE_FLAGS as readonly string[]).includes(key)
}

export function flagChangeNeedsConfirmation(current: boolean, next: boolean): boolean {
    return current && !next
}

export type FlagChangePlan =
    | { kind: 'none' }
    | { kind: 'save', flags: FeatureFlags }
    | { kind: 'confirm', flags: FeatureFlags }

/**
 * What a toggle does: nothing (same value), save right away (turning on), or
 * ask for confirmation first (turning off). `flags` is the full new value.
 */
export function planFlagChange(flags: FeatureFlags, key: string, next: boolean): FlagChangePlan {
    const current = flags[key] ?? false
    if (current === next) return { kind: 'none' }
    const updated = { ...flags, [key]: next }
    return flagChangeNeedsConfirmation(current, next) ? { kind: 'confirm', flags: updated } : { kind: 'save', flags: updated }
}

/** Display order: known flags first (fixed order), then the rest alphabetically. */
export function orderedFlagKeys(flags: FeatureFlags): string[] {
    const known = KNOWN_FEATURE_FLAGS.filter(key => key in flags)
    const rest = Object.keys(flags).filter(key => !isKnownFeatureFlag(key)).sort()
    return [...known, ...rest]
}
