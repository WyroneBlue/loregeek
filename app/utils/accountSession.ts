/**
 * Connecting a signed-in account to the local-first stores. This is the one
 * code path for every sign-in (password, sign-up, OAuth, email link and a
 * restored session); plugins/progress-sync.client.ts calls it when the user
 * changes.
 *
 * Guest merge: right before a sign-in or sign-up attempt, useAuth() calls
 * requestGuestMerge(). The next connectAccount() then
 * - keeps the guest's explicit mode and spoiler choice and writes them to the
 *   profile (profiles.experience_mode / spoiler_mode), instead of letting the
 *   account values overwrite them;
 * - moves guest progress into the account (progress.mergeGuestIntoAccount,
 *   watched wins) and clears the guest copy.
 * A restored session (page reload) has no request, so the account values win.
 */
import type { ProfileRemote, ProfileSnapshot, useProfileStore } from '~/stores/profile'
import type { ProgressRemote, useProgressStore } from '~/stores/progress'
import type { useSettingsStore } from '~/stores/settings'
import { readJson, removeKey, STORAGE_KEYS, writeJson, type KeyValueStorage } from './storage'

export interface AccountStores {
    settings: ReturnType<typeof useSettingsStore>
    profile: ReturnType<typeof useProfileStore>
    progress: ReturnType<typeof useProgressStore>
}

export interface AccountRemotes {
    profile: ProfileRemote
    progress: ProgressRemote
    /** Runs alongside the profile load and before progress sync (loads the slug <-> id map). */
    prepare?: () => Promise<void>
}

export interface ConnectResult {
    profile: ProfileSnapshot | null
    /** Progress entries that changed in the account because of the guest merge. */
    mergedTitles: number
    /** The guest's mode / spoiler choice was written to the profile. */
    mergedMode: boolean
    mergedSpoilerFilter: boolean
}

/** Marks the next sign-in as an explicit login/sign-up: guest data moves into the account. */
export function requestGuestMerge(storage: KeyValueStorage | null): void {
    writeJson(storage, STORAGE_KEYS.mergeGuest, true)
}

export function cancelGuestMerge(storage: KeyValueStorage | null): void {
    removeKey(storage, STORAGE_KEYS.mergeGuest)
}

/** Reads and clears the request (one merge per sign-in). */
export function takeGuestMergeRequest(storage: KeyValueStorage | null): boolean {
    const requested = readJson<unknown>(storage, STORAGE_KEYS.mergeGuest, false) === true
    if (requested) removeKey(storage, STORAGE_KEYS.mergeGuest)
    return requested
}

export async function connectAccount(
    stores: AccountStores,
    remotes: AccountRemotes,
    options: { mergeGuest: boolean },
): Promise<ConnectResult> {
    const { settings, profile, progress } = stores
    // Captured before anything async: the guest's own choices.
    const guestMode = options.mergeGuest && settings.modeExplicit ? settings.mode : null
    const guestSpoiler = options.mergeGuest && settings.spoilerFilterExplicit ? settings.spoilerFilter : null

    // profile.load() flips status to 'loading' synchronously, which route
    // middleware (username.global.ts) waits on.
    const [snapshot] = await Promise.all([profile.load(remotes.profile), remotes.prepare?.()])

    let mergedMode = false
    let mergedSpoilerFilter = false
    if (snapshot) {
        settings.applyAccount({
            mode: guestMode ?? snapshot.experienceMode,
            spoilerFilter: guestSpoiler ?? snapshot.spoilerFilter,
        })
        const writes: Promise<void>[] = []
        if (guestMode !== null) {
            mergedMode = true
            if (guestMode !== snapshot.experienceMode) writes.push(profile.saveExperienceMode(guestMode))
        }
        if (guestSpoiler !== null) {
            mergedSpoilerFilter = true
            if (guestSpoiler !== snapshot.spoilerFilter) writes.push(profile.saveSpoilerFilter(guestSpoiler))
        }
        // A failed profile write keeps the local value; the next change retries.
        await Promise.all(writes.map(write => write.catch(() => {})))
    }

    settings.attachRemote({
        saveMode: mode => profile.saveExperienceMode(mode),
        saveSpoilerFilter: on => profile.saveSpoilerFilter(on),
    })

    await progress.attachAccount(remotes.progress)
    const mergedTitles = options.mergeGuest ? await progress.mergeGuestIntoAccount() : 0

    return { profile: snapshot, mergedTitles, mergedMode, mergedSpoilerFilter }
}

/** Back to guest state after sign-out. */
export function disconnectAccount(stores: AccountStores): void {
    stores.settings.attachRemote(null)
    stores.profile.clear()
    stores.progress.detachAccount()
}
