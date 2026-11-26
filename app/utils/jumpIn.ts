/**
 * "Direct instappen" (V93qA): start at a title without watching what comes
 * before it.
 *
 * - Sets "Hier ben je" on the target: profiles.here_title_id when signed in,
 *   settings.jumpInTarget (`loregeek:jump-in-target`) for guests.
 * - Leaves every earlier title open; nothing is marked skipped, so progress
 *   counts do not change.
 * - Sets settings.jumpInTarget, so that title's recap opens on "Alleen gemist"
 *   (shared/catalog/recap.ts defaultRecapLevel).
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

/** The "Hier ben je" anchor: profiles.here_title_id when signed in, the jump target for guests. */
export function hereAnchorSlug(stores: JumpInStores): string | null {
    return stores.progress.isGuest ? stores.settings.jumpInTarget : stores.profile.hereSlug
}

export async function jumpInAt(stores: JumpInStores, slug: string): Promise<() => Promise<void>> {
    const { settings, profile, progress } = stores
    const signedIn = !progress.isGuest
    const previousTarget = settings.jumpInTarget
    const previousHere = signedIn ? profile.hereSlug : null

    settings.setJumpInTarget(slug)
    if (signedIn) {
        // A failed write keeps the local jump target; the recap rule still needs the anchor.
        await profile.saveHereSlug(slug).catch(() => {})
    }

    return async () => {
        settings.setJumpInTarget(previousTarget)
        if (signedIn) await profile.saveHereSlug(previousHere).catch(() => {})
    }
}
