import { Gem, Glasses, Sparkles } from 'lucide-vue-next'
import type { ExtraCode } from '#shared/catalog'
import { SNAP_SET } from '#shared/catalog/collectibles'

/** The discovery moment that is on screen (watcher sheet or snap card); collectibles and Stan Lee use a toast. */
export type ExtraMoment = 'the_watcher' | 'snap'

/** One watcher/snap moment at a time, shared by every page. */
export function useExtraMoment() {
    return useState<ExtraMoment | null>('extras-moment', () => null)
}

/**
 * Finding a hidden extra: records it (guest: this device, account:
 * easter_egg_discoveries with count + 1), shows the matching moment the first
 * time, and asks for badge evaluation once the account has the row
 * (the rewards sync watches extras.savedRevision).
 */
export function useEasterEggs() {
    const extras = useExtrasStore()
    const collectibles = useCollectiblesStore()
    const settings = useSettingsStore()
    const toast = useToast()
    const moment = useExtraMoment()
    // Not useI18n(): the Stan Lee plugin calls this outside a component.
    const { t } = useNuxtApp().$i18n

    function isDiscovered(code: ExtraCode): boolean {
        return extras.has(code)
    }

    async function discover(code: ExtraCode): Promise<{ first: boolean }> {
        if (!settings.hiddenExtras) return { first: false }
        const result = await extras.record(code)
        if (!result.first) return { first: false }
        if (result.snap) {
            // The last item of the Snap's set: the Snap replaces the item's toast (and is itself an extra).
            await extras.record('snap')
            moment.value = 'snap'
        }
        else if (code === 'the_watcher') {
            moment.value = 'the_watcher'
        }
        else if (code === 'stan_lee') {
            toast.show({ message: t('extras.moment.stanLee'), icon: Glasses, tone: 'neutral', duration: 5000 })
        }
        else {
            // A collectible: its name (the admin's, in the interface language) and how far its set is.
            const item = collectibles.find(code)
            if (item) {
                const set = extras.counts.sets.find(entry => entry.set === item.set)
                toast.show({
                    message: t('extras.moment.stone', { stone: collectibles.name(item), n: set?.found ?? 1, total: set?.total ?? 1 }),
                    icon: item.set === SNAP_SET ? Gem : Sparkles,
                    tone: 'success',
                    duration: 5000,
                })
            }
        }
        return { first: true }
    }

    return { discover, isDiscovered, moment }
}
