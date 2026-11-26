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
 *   watched wins) and clears the guest copy;
 * - moves the guest watch plan into the account when it is newer than the
 *   account's active plan (watchPlan.attachAccount) and clears the guest copy;
 * - carries a guest "Direct instappen" anchor (settings.jumpInTarget) into
 *   profiles.here_title_id when the account has none yet (queued like
 *   progress, so it also lands after an offline sign-in);
 * - merges guest discoveries of hidden extras into easter_egg_discoveries
 *   (extras.attachAccount: earliest date, counts add up) and clears the guest copy.
 * A restored session (page reload) has no request, so the account values win.
 */
import type { ExtrasRemote, useExtrasStore } from '~/stores/extras'
import type { ProfileRemote, ProfileSnapshot, useProfileStore } from '~/stores/profile'
import type { ProgressRemote, useProgressStore } from '~/stores/progress'
import type { useSettingsStore } from '~/stores/settings'
import type { useWatchPlanStore, WatchPlanRemote } from '~/stores/watchPlan'
import { readJson, removeKey, STORAGE_KEYS, writeJson, type KeyValueStorage } from './storage'

export interface AccountStores {
    settings: ReturnType<typeof useSettingsStore>
    profile: ReturnType<typeof useProfileStore>
    progress: ReturnType<typeof useProgressStore>
    watchPlan?: ReturnType<typeof useWatchPlanStore>
    extras?: ReturnType<typeof useExtrasStore>
}

export interface AccountRemotes {
    profile: ProfileRemote
    progress: ProgressRemote
    watchPlan?: WatchPlanRemote
    extras?: ExtrasRemote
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
    /** The guest's jump-in target became profiles.here_title_id. */
    mergedHere: boolean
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
    const guestJump = options.mergeGuest ? settings.jumpInTarget : null

    // profile.load() flips status to 'loading' synchronously, which route
    // middleware (username.global.ts) waits on.
    const [snapshot] = await Promise.all([profile.load(remotes.profile), remotes.prepare?.()])

    let mergedMode = false
    let mergedSpoilerFilter = false
    let mergedHere = false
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

    await progress.attachAccount(remotes.progress, {
        // undefined when the profile (or the slug <-> id map) could not be
        // read, e.g. offline: then the cached anchor stays.
        here: snapshot && (snapshot.hereTitleId === null || profile.hereSlug !== null) ? profile.hereSlug : undefined,
        saveHere: slug => profile.saveHereSlug(slug),
    })
    if (guestJump && snapshot && snapshot.hereTitleId === null && progress.hereSlug === null) {
        mergedHere = true
        await progress.setHere(guestJump)
    }
    const mergedTitles = options.mergeGuest ? await progress.mergeGuestIntoAccount() : 0
    if (stores.watchPlan && remotes.watchPlan) {
        await stores.watchPlan.attachAccount(remotes.watchPlan, { mergeGuest: options.mergeGuest })
    }
    if (stores.extras && remotes.extras) {
        await stores.extras.attachAccount(remotes.extras, { mergeGuest: options.mergeGuest })
    }

    return { profile: snapshot, mergedTitles, mergedMode, mergedSpoilerFilter, mergedHere }
}

/** Back to guest state after sign-out. */
export function disconnectAccount(stores: AccountStores): void {
    stores.settings.attachRemote(null)
    stores.profile.clear()
    stores.progress.detachAccount()
    stores.watchPlan?.detachAccount()
    stores.extras?.detachAccount()
}
