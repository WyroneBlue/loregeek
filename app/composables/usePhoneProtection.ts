import { CircleCheck, ShieldCheck } from 'lucide-vue-next'
import { shortTitle } from '#shared/catalog'
import type { McuTitle } from '#shared/schemas'
import { SpoilerGuard } from '~/plugins/native/spoilerGuard'
import { blockExpiry, desiredTitles, isAutoCandidate, titleKeywords } from '~/utils/spoilerGuardSync'

export interface GuardedTitleRow {
    title: McuTitle
    /** Last day of blocking. */
    expires: Date
    watched: boolean
}

export interface TitleGuardInfo {
    blocked: boolean
    keywords: string[]
    disabled: string[]
    expires: Date
}

/**
 * View model for "Spoilers op je telefoon" (settings page, title row and
 * sheet, onboarding switch). Everything is Android-only: `visible` is false
 * on web and iOS, and every caller renders nothing then.
 */
export function usePhoneProtection() {
    const { t } = useI18n()
    const phone = usePhoneProtectionStore()
    const catalog = useCatalogStore()
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const toast = useToast()
    phone.ensureHydrated()

    const visible = computed(() => phone.visible)
    const state = computed(() => phone.state)

    /** Titles SpoilerGuard holds for Loregeek (or will, once installed), by release date. */
    const rows = computed<GuardedTitleRow[]>(() => {
        void phone.revision
        const desired = desiredTitles({
            modeTitles: catalog.forMode(settings.mode),
            lookup: slug => catalog.title(slug),
            prefs: phone.prefs,
            watchStatusOf: progress.watchStatusOf,
            today: new Date(),
        })
        const result: GuardedTitleRow[] = []
        for (const entry of desired.values()) {
            const title = catalog.title(entry.id)
            if (!title || entry.watched) continue
            result.push({ title, expires: new Date(entry.expiresAt ?? Date.now()), watched: entry.watched })
        }
        return result.sort((a, b) => a.title.release_date.localeCompare(b.title.release_date))
    })

    function isAuto(slug: string): boolean {
        const title = catalog.title(slug)
        if (!title) return false
        return catalog.forMode(settings.mode).some(entry => entry.slug === slug) && isAutoCandidate(title, new Date())
    }

    function info(slug: string): TitleGuardInfo | null {
        const title = catalog.title(slug)
        if (!title) return null
        const blockedEntry = phone.prefs.blocked[slug]
        const at = blockedEntry ? new Date(blockedEntry.at) : new Date()
        return {
            blocked: phone.isBlocked(slug, isAuto(slug)),
            keywords: titleKeywords(title),
            disabled: blockedEntry?.disabledKeywords ?? [],
            expires: blockExpiry(title.release_date, Number.isNaN(at.getTime()) ? null : at),
        }
    }

    function block(slug: string, disabled: string[]): void {
        const title = catalog.title(slug)
        phone.block(slug, disabled)
        toast.show({
            message: t('phoneProtection.toast.blocked', { title: title ? shortTitle(title.title) : slug }),
            tone: 'success',
            icon: ShieldCheck,
        })
    }

    function unblock(slug: string): void {
        const title = catalog.title(slug)
        const previous = phone.prefs.blocked[slug]?.disabledKeywords ?? []
        phone.unblock(slug)
        toast.show({
            message: t('phoneProtection.toast.unblocked', { title: title ? shortTitle(title.title) : slug }),
            icon: CircleCheck,
            onUndo: () => phone.block(slug, previous),
        })
    }

    async function openSpoilerGuard(): Promise<void> {
        try {
            await SpoilerGuard.openApp()
        }
        catch {
            // Not installed after all: the next status refresh shows the install screen.
        }
        void phone.refreshStatus()
    }

    return {
        phone,
        visible,
        state,
        rows,
        info,
        block,
        unblock,
        openSpoilerGuard,
    }
}
