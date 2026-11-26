import { Gem, Glasses } from 'lucide-vue-next'
import { STONE_CODES, type ExtraCode, type StoneCode } from '#shared/catalog'

/** The discovery moment that is on screen (watcher sheet or snap card); stones and Stan Lee use a toast. */
export type ExtraMoment = 'the_watcher' | 'snap'

/** Hex colours of the stones live in tokens.css (--lg-stone-*); these are the Tailwind class names. */
export const STONE_STYLE: Record<StoneCode, { text: string, bg: string, border: string }> = {
    space_stone: { text: 'text-stone-space', bg: 'bg-stone-space/15', border: 'border-stone-space' },
    mind_stone: { text: 'text-stone-mind', bg: 'bg-stone-mind/15', border: 'border-stone-mind' },
    reality_stone: { text: 'text-stone-reality', bg: 'bg-stone-reality/15', border: 'border-stone-reality' },
    power_stone: { text: 'text-stone-power', bg: 'bg-stone-power/15', border: 'border-stone-power' },
    time_stone: { text: 'text-stone-time', bg: 'bg-stone-time/15', border: 'border-stone-time' },
    soul_stone: { text: 'text-stone-soul', bg: 'bg-stone-soul/15', border: 'border-stone-soul' },
}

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
            // The sixth stone: the Snap replaces the stone toast (and is itself an extra).
            await extras.record('snap')
            moment.value = 'snap'
        }
        else if (code === 'the_watcher') {
            moment.value = 'the_watcher'
        }
        else if (code === 'stan_lee') {
            toast.show({ message: t('extras.moment.stanLee'), icon: Glasses, tone: 'neutral', duration: 5000 })
        }
        else if ((STONE_CODES as readonly string[]).includes(code)) {
            toast.show({
                message: t('extras.moment.stone', { stone: t(`extras.stones.${code}.name`), n: extras.counts.stonesFound, total: extras.counts.stonesTotal }),
                icon: Gem,
                tone: 'success',
                duration: 5000,
            })
        }
        return { first: true }
    }

    return { discover, isDiscovered, moment }
}
