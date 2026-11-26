import { hereAnchorSlug } from '~/utils/jumpIn'

/**
 * The "Hier ben je" anchor set by "Direct instappen": the account's local
 * anchor (cached and queued in the progress store, so it also works offline)
 * when signed in, the local jump target for guests. Timeline, home, title
 * page and recap all read it from here.
 */
export function useHereAnchor() {
    const settings = useSettingsStore()
    const progress = useProgressStore()
    return computed(() => hereAnchorSlug({ settings, progress }))
}
