import { hereAnchorSlug } from '~/utils/jumpIn'

/**
 * The "Hier ben je" anchor set by "Direct instappen": profiles.here_title_id
 * when signed in, the local jump target for guests. Timeline, home, title
 * page and recap all read it from here.
 */
export function useHereAnchor() {
    const settings = useSettingsStore()
    const profile = useProfileStore()
    const progress = useProgressStore()
    return computed(() => hereAnchorSlug({ settings, profile, progress }))
}
