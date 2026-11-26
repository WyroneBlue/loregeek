/**
 * Local-first progress store (statuses keyed by slug).
 *
 * - Guest: progress lives only on this device under `loregeek:progress`.
 * - Signed in: an attached remote syncs with Supabase `progress` (title_id is
 *   mapped from the slug by the remote, never here). The account's rows are
 *   cached under `loregeek:progress:<userId>` together with changes that could
 *   not be sent yet (offline); those are flushed on reconnect.
 * - Conflict rule on sync: pending (unsynced) local changes always win, as
 *   the latest user intent. Watched-wins (mergeProgressEntries) applies only
 *   to the one-time guest -> account merge.
 * - XP is awarded by DB triggers on `progress`; this store never writes XP.
 * - The guest -> account transfer on login (phase 4) is one call:
 *   mergeGuestIntoAccount().
 * - XP display (phase 8): every pending change remembers the status the
 *   server last knew (`from`). Sent changes stay "unconfirmed" until
 *   profiles.xp_total is refetched (confirmSent), so the optimistic XP
 *   (shared/xp.ts pendingXpDelta) never dips between send and refetch.
 * - "Hier ben je" (profiles.here_title_id) is cached here for accounts and
 *   queued like progress: setHere() works offline and flushPending() sends it.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
    approxHoursLabel,
    computeProgress,
    mergeProgressEntries,
    runtimeTotal,
    type ProgressEntries,
    type ProgressSummary,
    type RuntimeTitle,
    type WatchStatus,
} from '#shared/catalog'
import { getStorage, readJson, removeKey, STORAGE_KEYS, writeJson, type KeyValueStorage } from '~/utils/storage'
import type { TitleStatus } from '~/utils/titleStatus'

export interface RemoteProgressRow {
    slug: string
    status: WatchStatus
    updatedAt: string
}

/** Supabase adapter; implemented in plugins/progress-sync.client.ts. */
export interface ProgressRemote {
    userId: string
    fetchAll(): Promise<RemoteProgressRow[]>
    /** 'open' deletes the row. Throws when the change could not be saved. */
    save(slug: string, status: TitleStatus, at: string): Promise<void>
}

interface PendingChange {
    status: TitleStatus
    at: string
    /** Status the server last knew before this change (for optimistic XP). */
    from?: TitleStatus
}

type PendingChanges = Record<string, PendingChange>

/** A change the server accepted but whose XP is not in the fetched xp_total yet. */
interface SentChange {
    from: TitleStatus | undefined
    to: TitleStatus
    seq: number
}

export interface UnconfirmedChange {
    slug: string
    from: TitleStatus | undefined
    to: TitleStatus
}

/** Writes profiles.here_title_id; throws when it could not be saved. */
export type HereWriter = (slug: string | null) => Promise<void>

export interface AttachOptions {
    /** The account's anchor from the profile; undefined = unknown (offline). */
    here?: string | null
    saveHere?: HereWriter
}

interface StoredProgress {
    v: 1
    entries: ProgressEntries
    /** Watched ticks made on this device; drives the guest info bar. */
    ticks?: number
    /** Unsynced account changes (account cache only). */
    pending?: PendingChanges
    /** Account cache only: the "Hier ben je" anchor and whether it still has to be sent. */
    here?: string | null
    herePending?: boolean
}

const EMPTY: StoredProgress = { v: 1, entries: {} }

/** Copy of `record` without `key`. */
function omit<T>(record: Record<string, T>, key: string): Record<string, T> {
    return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
}

function now(): string {
    return new Date().toISOString()
}

export interface StatusChange {
    slug: string
    previous: TitleStatus
    next: TitleStatus
}

export const useProgressStore = defineStore('progress', () => {
    const entries = ref<ProgressEntries>({})
    const pending = ref<PendingChanges>({})
    const ticks = ref(0)
    const owner = ref<string | null>(null)
    const hydrated = ref(false)
    /** True while the first account fetch runs (timeline shows the skeleton). */
    const syncing = ref(false)
    /** Sent changes not yet reflected in a refetched xp_total. */
    const sent = ref<Record<string, SentChange>>({})
    /** Bumped on every accepted change (progress or anchor); watched by the rewards sync. */
    const sentSeq = ref(0)
    /** Account "Hier ben je" anchor (slug), cached and queued like progress. */
    const hereSlug = ref<string | null>(null)
    const herePending = ref(false)

    let storage: KeyValueStorage | null = null
    let remote: ProgressRemote | null = null
    let hereWriter: HereWriter | null = null

    const storageKey = computed(() => (owner.value ? STORAGE_KEYS.accountProgress(owner.value) : STORAGE_KEYS.progress))
    const isGuest = computed(() => owner.value === null)
    const ready = computed(() => hydrated.value && !syncing.value)

    const statusMap = computed(() => {
        const map = new Map<string, WatchStatus>()
        for (const [slug, entry] of Object.entries(entries.value)) map.set(slug, entry.status)
        return map
    })

    function statusOf(slug: string): TitleStatus {
        return entries.value[slug]?.status ?? 'open'
    }

    function watchStatusOf(slug: string): WatchStatus | undefined {
        return entries.value[slug]?.status
    }

    function persist(): void {
        const data: StoredProgress = { v: 1, entries: entries.value, ticks: ticks.value }
        if (owner.value) {
            data.pending = pending.value
            data.here = hereSlug.value
            if (herePending.value) data.herePending = true
        }
        writeJson(storage, storageKey.value, data)
    }

    function load(key: string): void {
        const stored = readJson<StoredProgress>(storage, key, EMPTY)
        entries.value = stored && typeof stored.entries === 'object' && stored.entries ? { ...stored.entries } : {}
        pending.value = stored?.pending ? { ...stored.pending } : {}
        ticks.value = typeof stored?.ticks === 'number' ? stored.ticks : 0
        hereSlug.value = typeof stored?.here === 'string' ? stored.here : null
        herePending.value = stored?.herePending === true
        sent.value = {}
    }

    /** Pending progress changes plus a pending anchor write (sign-out warning). */
    const pendingCount = computed(() => Object.keys(pending.value).length + (herePending.value ? 1 : 0))

    /** Sent and pending changes the fetched xp_total does not include yet. */
    const unconfirmedChanges = computed<UnconfirmedChange[]>(() => {
        const slugs = new Set([...Object.keys(sent.value), ...Object.keys(pending.value)])
        const list: UnconfirmedChange[] = []
        for (const slug of slugs) {
            const done = sent.value[slug]
            const open = pending.value[slug]
            // Pending entries without `from` (stored before phase 8) count from 'open'.
            const from = done ? done.from : (open?.from ?? 'open')
            const to = open ? open.status : done!.to
            list.push({ slug, from, to })
        }
        return list
    })

    /** After a refetch of xp_total that started at `seq`: those sent changes are counted now. */
    function confirmSent(seq: number): void {
        const next = Object.fromEntries(Object.entries(sent.value).filter(([, change]) => change.seq > seq))
        if (Object.keys(next).length !== Object.keys(sent.value).length) sent.value = next
    }

    /** Reads guest progress from this device. Safe to call more than once. */
    function hydrate(target: KeyValueStorage | null = getStorage()): void {
        storage = target
        if (!owner.value) load(STORAGE_KEYS.progress)
        hydrated.value = true
    }

    function applyLocal(slug: string, next: TitleStatus, at: string): void {
        entries.value = next === 'open' ? omit(entries.value, slug) : { ...entries.value, [slug]: { status: next, at } }
    }

    async function send(slug: string, status: TitleStatus, at: string): Promise<void> {
        if (!remote) return
        try {
            const change = pending.value[slug]
            await remote.save(slug, status, at)
            if (change && pending.value[slug]?.at === at) {
                const seq = ++sentSeq.value
                const earlier = sent.value[slug]
                sent.value = { ...sent.value, [slug]: { from: earlier ? earlier.from : (change.from ?? 'open'), to: status, seq } }
                pending.value = omit(pending.value, slug)
                persist()
            }
        }
        catch {
            // Stays in `pending`; flushed on reconnect or the next sync.
        }
    }

    /**
     * Optimistic status change. Returns the change so the caller can offer
     * undo with setStatus(change.slug, change.previous).
     */
    function setStatus(slug: string, next: TitleStatus): StatusChange {
        const previous = statusOf(slug)
        if (previous === next) return { slug, previous, next }
        const at = now()
        applyLocal(slug, next, at)
        if (next === 'watched') ticks.value++
        if (owner.value) pending.value = { ...pending.value, [slug]: { status: next, at, from: pending.value[slug]?.from ?? previous } }
        persist()
        void send(slug, next, at)
        return { slug, previous, next }
    }

    /** Tap on the circle: watched <-> open (queued and skipped become watched). */
    function toggleWatched(slug: string): StatusChange {
        return setStatus(slug, statusOf(slug) === 'watched' ? 'open' : 'watched')
    }

    async function sendHere(): Promise<void> {
        if (!hereWriter || !herePending.value) return
        const slug = hereSlug.value
        try {
            await hereWriter(slug)
            if (hereSlug.value === slug && herePending.value) {
                herePending.value = false
                sentSeq.value++
                persist()
            }
        }
        catch {
            // Stays pending; flushed on reconnect or the next attach.
        }
    }

    /**
     * Account: sets the "Hier ben je" anchor locally (works offline) and
     * queues the profiles.here_title_id write. Resolves after the first send
     * attempt. Guests use settings.jumpInTarget instead.
     */
    async function setHere(slug: string | null): Promise<void> {
        if (!owner.value) return
        hereSlug.value = slug
        herePending.value = true
        persist()
        await sendHere()
    }

    async function flushPending(): Promise<void> {
        if (!remote) return
        await Promise.all([
            ...Object.entries(pending.value).map(([slug, change]) => send(slug, change.status, change.at)),
            sendHere(),
        ])
    }

    /** Pulls the account rows and merges them with the local cache and unsynced changes. */
    async function sync(): Promise<void> {
        if (!remote) return
        const current = remote
        syncing.value = true
        try {
            const rows = await current.fetchAll()
            if (remote !== current) return
            let merged: ProgressEntries = {}
            for (const row of rows) merged[row.slug] = { status: row.status, at: row.updatedAt }
            // Pending local changes are the latest user intent and always win,
            // including un-watch (open) over a watched server row; flushPending
            // then sends them. Watched-wins is only for mergeGuestIntoAccount.
            for (const [slug, change] of Object.entries(pending.value)) {
                merged = change.status === 'open'
                    ? omit(merged, slug)
                    : { ...merged, [slug]: { status: change.status, at: change.at } }
            }
            entries.value = merged
            persist()
            await flushPending()
        }
        catch {
            // Offline: keep the cached account copy.
        }
        finally {
            if (remote === current) syncing.value = false
        }
    }

    /** Switches to the signed-in account (cache first, then the server copy). */
    async function attachAccount(next: ProgressRemote, options: AttachOptions = {}): Promise<void> {
        remote = next
        hereWriter = options.saveHere ?? null
        owner.value = next.userId
        load(STORAGE_KEYS.accountProgress(next.userId))
        // The profile's anchor wins unless a local change is still queued.
        if (!herePending.value && options.here !== undefined && options.here !== hereSlug.value) {
            hereSlug.value = options.here
            persist()
        }
        await sync()
    }

    /** Back to guest progress after sign-out. */
    function detachAccount(): void {
        remote = null
        hereWriter = null
        owner.value = null
        syncing.value = false
        load(STORAGE_KEYS.progress)
    }

    /**
     * Phase 4 (login): moves guest progress into the signed-in account with
     * the watched-wins rule, sends the changes and clears the guest copy.
     */
    async function mergeGuestIntoAccount(): Promise<number> {
        if (!owner.value) return 0
        const guest = readJson<StoredProgress>(storage, STORAGE_KEYS.progress, EMPTY).entries ?? {}
        const merged = mergeProgressEntries(entries.value, guest)
        const changed = Object.entries(merged).filter(([slug, entry]) => entries.value[slug]?.status !== entry.status)
        entries.value = merged
        const nextPending = { ...pending.value }
        for (const [slug, entry] of changed) nextPending[slug] = { status: entry.status, at: entry.at }
        pending.value = nextPending
        persist()
        removeKey(storage, STORAGE_KEYS.progress)
        await flushPending()
        return changed.length
    }

    /** "3 van 61": skipped titles leave the denominator. */
    function summary(slugs: readonly string[]): ProgressSummary {
        return computeProgress(slugs, statusMap.value)
    }

    /**
     * Remaining runtime of titles neither watched nor skipped. Runtimes are a
     * lower bound (some titles have none), so it is always shown as "± N".
     */
    function remainingRuntime<T extends RuntimeTitle & { slug: string }>(titles: readonly T[]) {
        const left = titles.filter((title) => {
            const status = watchStatusOf(title.slug)
            return status !== 'watched' && status !== 'skipped'
        })
        const total = runtimeTotal(left)
        return { hours: Math.round(total.hours), label: approxHoursLabel(total), isLowerBound: total.isLowerBound }
    }

    return {
        entries,
        pending,
        pendingCount,
        unconfirmedChanges,
        sentSeq,
        hereSlug,
        herePending,
        ticks,
        owner,
        hydrated,
        syncing,
        ready,
        isGuest,
        statusMap,
        statusOf,
        watchStatusOf,
        hydrate,
        setStatus,
        toggleWatched,
        flushPending,
        confirmSent,
        setHere,
        sync,
        attachAccount,
        detachAccount,
        mergeGuestIntoAccount,
        summary,
        remainingRuntime,
    }
})
