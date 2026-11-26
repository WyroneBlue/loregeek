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

type PendingChanges = Record<string, { status: TitleStatus, at: string }>

interface StoredProgress {
    v: 1
    entries: ProgressEntries
    /** Watched ticks made on this device; drives the guest info bar. */
    ticks?: number
    /** Unsynced account changes (account cache only). */
    pending?: PendingChanges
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

    let storage: KeyValueStorage | null = null
    let remote: ProgressRemote | null = null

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
        if (owner.value) data.pending = pending.value
        writeJson(storage, storageKey.value, data)
    }

    function load(key: string): void {
        const stored = readJson<StoredProgress>(storage, key, EMPTY)
        entries.value = stored && typeof stored.entries === 'object' && stored.entries ? { ...stored.entries } : {}
        pending.value = stored?.pending ? { ...stored.pending } : {}
        ticks.value = typeof stored?.ticks === 'number' ? stored.ticks : 0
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
            await remote.save(slug, status, at)
            if (pending.value[slug]?.at === at) {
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
        if (owner.value) pending.value = { ...pending.value, [slug]: { status: next, at } }
        persist()
        void send(slug, next, at)
        return { slug, previous, next }
    }

    /** Tap on the circle: watched <-> open (queued and skipped become watched). */
    function toggleWatched(slug: string): StatusChange {
        return setStatus(slug, statusOf(slug) === 'watched' ? 'open' : 'watched')
    }

    async function flushPending(): Promise<void> {
        if (!remote) return
        await Promise.all(Object.entries(pending.value).map(([slug, change]) => send(slug, change.status, change.at)))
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
    async function attachAccount(next: ProgressRemote): Promise<void> {
        remote = next
        owner.value = next.userId
        load(STORAGE_KEYS.accountProgress(next.userId))
        await sync()
    }

    /** Back to guest progress after sign-out. */
    function detachAccount(): void {
        remote = null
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
        sync,
        attachAccount,
        detachAccount,
        mergeGuestIntoAccount,
        summary,
        remainingRuntime,
    }
})
