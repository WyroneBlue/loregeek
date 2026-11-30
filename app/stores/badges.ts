/**
 * Badges (phase 8). The 17 rules live in shared/catalog/badges.ts and are
 * evaluated here only for display (progress "3 van 24"); awarding happens on
 * the server (server/api/badges/evaluate.post.ts), which inserts user_badges
 * with the service role. The DB trigger then adds 200 XP and a badge
 * notification. Badges never depend on the experience mode.
 *
 * - Account: earned badges (with dates) and recaps read come from the
 *   database and are cached under `loregeek:badges:<userId>`; extras found
 *   come from the extras store.
 * - Guest: progress only (nothing is awarded); extras found come from the
 *   extras store (stores/extras.ts). The badge screens invite guests to sign in.
 * - Newly awarded codes are queued in `celebrate` for BadgeEarned (DXUky).
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { evaluateBadges, type BadgeContext, type BadgeEvaluation } from '#shared/catalog'
import { badges as bundledBadges } from '~/data/catalog'
import { useExtrasStore } from '~/stores/extras'
import { getStorage, readJson, STORAGE_KEYS, writeJson, type KeyValueStorage } from '~/utils/storage'

export interface EarnedBadge {
    code: string
    awardedAt: string
}

export interface EvaluateResult {
    /** Codes inserted by this call (new badges). */
    awarded: string[]
    /** Every badge the user holds, with its date. */
    earned: EarnedBadge[]
}

/** Supabase + server adapter; implemented in plugins/social-sync.client.ts. */
export interface BadgesRemote {
    userId: string
    fetchEarned(): Promise<EarnedBadge[]>
    /** Slugs of titles whose recap was read (recap_reads). */
    fetchRecapReads(): Promise<string[]>
    /** POST /api/badges/evaluate. */
    evaluate(): Promise<EvaluateResult>
}

interface StoredBadges {
    v: 1
    earned: Record<string, string>
    recaps: string[]
}

/** After this many dismissals in one run, the rest can be skipped at once. */
export const SKIP_ALL_AFTER = 2

export const useBadgesStore = defineStore('badges', () => {
    const earned = ref<Record<string, string>>({})
    const recapsRead = ref<string[]>([])
    const owner = ref<string | null>(null)
    /** Newly awarded badge codes waiting for the BadgeEarned celebration. */
    const celebrate = ref<string[]>([])
    /** Celebrations dismissed one by one since the queue was last empty. */
    const dismissedInRun = ref(0)
    /** With one badge left, the normal button already closes everything. */
    const canSkipAll = computed(() => dismissedInRun.value >= SKIP_ALL_AFTER && celebrate.value.length > 1)

    let storage: KeyValueStorage | null = null
    let remote: BadgesRemote | null = null

    function persist(): void {
        if (!owner.value) return
        const data: StoredBadges = { v: 1, earned: earned.value, recaps: recapsRead.value }
        writeJson(storage, STORAGE_KEYS.accountBadges(owner.value), data)
    }

    function loadGuest(): void {
        earned.value = {}
        recapsRead.value = []
    }

    function hydrate(target: KeyValueStorage | null = getStorage()): void {
        storage = target
        if (!owner.value) loadGuest()
    }

    function applyEarned(list: readonly EarnedBadge[]): void {
        const next = { ...earned.value }
        for (const item of list) next[item.code] = item.awardedAt
        earned.value = next
    }

    /** Switches to the account: cache first, then the database. */
    async function attachAccount(next: BadgesRemote): Promise<void> {
        remote = next
        owner.value = next.userId
        skipCelebrations()
        const cached = readJson<Partial<StoredBadges>>(storage, STORAGE_KEYS.accountBadges(next.userId), {})
        earned.value = cached.earned && typeof cached.earned === 'object' ? { ...cached.earned } : {}
        recapsRead.value = Array.isArray(cached.recaps) ? [...cached.recaps] : []
        const [held, recaps] = await Promise.allSettled([next.fetchEarned(), next.fetchRecapReads()])
        if (remote !== next) return
        if (held.status === 'fulfilled') {
            earned.value = {}
            applyEarned(held.value)
        }
        if (recaps.status === 'fulfilled') recapsRead.value = [...new Set(recaps.value)]
        persist()
    }

    function detachAccount(): void {
        remote = null
        owner.value = null
        skipCelebrations()
        loadGuest()
    }

    /**
     * Asks the server to award what the user has earned. New codes are queued
     * for the celebration. Guests and offline calls award nothing.
     */
    async function evaluate(): Promise<string[]> {
        if (!remote) return []
        const current = remote
        try {
            const result = await current.evaluate()
            if (remote !== current) return []
            applyEarned(result.earned)
            const fresh = result.awarded.filter(code => !celebrate.value.includes(code))
            if (fresh.length > 0) celebrate.value = [...celebrate.value, ...fresh]
            persist()
            return result.awarded
        }
        catch {
            return []
        }
    }

    /** Recaps read on this device (recorded in recap_reads by useRecapReads). */
    function addRecapReads(slugs: readonly string[]): void {
        const next = [...new Set([...recapsRead.value, ...slugs])]
        if (next.length === recapsRead.value.length) return
        recapsRead.value = next
        persist()
    }

    function dismissCelebration(): void {
        celebrate.value = celebrate.value.slice(1)
        dismissedInRun.value = celebrate.value.length > 0 ? dismissedInRun.value + 1 : 0
    }

    /** Empties the queue. The badges stay earned; only the celebrations are skipped. */
    function skipCelebrations(): void {
        celebrate.value = []
        dismissedInRun.value = 0
    }

    function context(watched: ReadonlySet<string>): BadgeContext {
        return { watched, recapsRead: new Set(recapsRead.value), easterEggsFound: new Set<string>(useExtrasStore().codes) }
    }

    /** All 17 badges with progress, for a set of watched slugs. */
    function evaluations(watched: ReadonlySet<string>): BadgeEvaluation[] {
        return evaluateBadges(bundledBadges, context(watched))
    }

    const isGuest = computed(() => owner.value === null)

    return {
        earned,
        recapsRead,
        owner,
        celebrate,
        canSkipAll,
        isGuest,
        hydrate,
        attachAccount,
        detachAccount,
        evaluate,
        addRecapReads,
        dismissCelebration,
        skipCelebrations,
        context,
        evaluations,
    }
})
