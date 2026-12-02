/**
 * "Direct instappen" (V93qA): start at a title without watching what comes
 * before it.
 *
 * - Sets "Hier ben je" on the target: for accounts the local anchor in the
 *   progress store (cached per account, works offline), queued for
 *   profiles.here_title_id like a progress change; for guests
 *   settings.jumpInTarget (`loregeek:jump-in-target`).
 * - Leaves every earlier title open; nothing is marked skipped, so progress
 *   counts do not change.
 * - Sets settings.jumpInTarget (the guest's "Hier ben je" anchor). The
 *   caller then opens "Wat vooraf ging" on the target: the story when AI is
 *   on, the per-title list otherwise.
 * - Returns an undo that restores the previous anchor and jump target.
 */
import type { useProfileStore } from '~/stores/profile'
import type { useProgressStore } from '~/stores/progress'
import type { useSettingsStore } from '~/stores/settings'

export interface JumpInStores {
    settings: ReturnType<typeof useSettingsStore>
    profile: ReturnType<typeof useProfileStore>
    progress: ReturnType<typeof useProgressStore>
}

/**
 * The "Hier ben je" anchor: the account's local anchor (progress store, seeded
 * from profiles.here_title_id and kept offline) when signed in, the jump
 * target for guests.
 */
export function hereAnchorSlug(stores: Pick<JumpInStores, 'settings' | 'progress'>): string | null {
    return stores.progress.isGuest ? stores.settings.jumpInTarget : stores.progress.hereSlug
}

export async function jumpInAt(stores: JumpInStores, slug: string): Promise<() => Promise<void>> {
    const { settings, progress } = stores
    const signedIn = !progress.isGuest
    const previousTarget = settings.jumpInTarget
    const previousHere = signedIn ? progress.hereSlug : null

    settings.setJumpInTarget(slug)
    // Offline the anchor stays local and queued; flushPending() sends it later.
    if (signedIn) await progress.setHere(slug)

    return async () => {
        settings.setJumpInTarget(previousTarget)
        if (signedIn) await progress.setHere(previousHere)
    }
}
