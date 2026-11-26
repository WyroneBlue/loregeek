/**
 * Which titles Loregeek hands to SpoilerGuard, and which calls bring
 * SpoilerGuard in line (docs/spoilerguard-contract.md, section 7). Pure: the
 * runtime in plugins/native/bridges.ts feeds it the stores and sends the ops.
 *
 * - "Nieuwe releases blokkeren" (autoReleases): every title of the active mode
 *   that is not out yet, or came out in the last AUTO_RECENT_DAYS days, minus
 *   the auto titles the user unblocked (excluded).
 * - Plus every title the user blocked on its title page (blocked), in any mode.
 * - A title stops being blocked AUTO_EXPIRY_DAYS after max(release, blocking day).
 * - Watched: with stopOnWatched the title is sent as watched (SpoilerGuard
 *   stands down); a watched title that was never sent is not sent at all.
 * - Only differences are sent: the last sent state per slug is kept (synced).
 */
import { parseIsoDate, shortTitle, type WatchStatus } from '#shared/catalog'
import type { SpoilerGuardItemResult, SpoilerGuardTitle, SpoilerGuardTitleType, SpoilerGuardWatchedItem } from '~/plugins/native/spoilerGuard'

const DAY_MS = 86_400_000

/** A title stays blocked at most this many days after release (or after blocking it, if later). */
export const BLOCK_EXPIRY_DAYS = 28
/** Released titles stay "new" for auto-blocking this many days. */
export const AUTO_RECENT_DAYS = 28
/** Contract limits (section 3.2). */
export const MAX_KEYWORDS = 30
export const MAX_KEYWORD_LENGTH = 60
export const MAX_BATCH = 100

export interface BlockedTitle {
    /** ISO time the user blocked it. */
    at: string
    /** Keywords the user switched off in the sheet. */
    disabledKeywords: string[]
}

export interface PhoneProtectionPrefs {
    autoReleases: boolean
    stopOnWatched: boolean
    blocked: Record<string, BlockedTitle>
    /** Auto titles the user unblocked; auto-blocking leaves them alone. */
    excluded: string[]
}

export const DEFAULT_PHONE_PROTECTION: PhoneProtectionPrefs = {
    autoReleases: false,
    stopOnWatched: true,
    blocked: {},
    excluded: [],
}

export interface SyncedTitle {
    hash: string
    watched: boolean
}

export type SyncedTitles = Record<string, SyncedTitle>

/** The catalogue fields this module needs (McuTitle and MultiverseTitle both fit). */
export interface GuardableTitle {
    slug: string
    title: string
    type: 'movie' | 'series' | 'special'
    release_date: string
    release_status: 'released' | 'upcoming' | 'announced'
    characters: readonly string[]
    teams: readonly string[]
}

function startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

/**
 * Keywords from the catalogue: the title, its short name, every character
 * (both sides of "Bruce Banner / Hulk") and every team. Deduplicated without
 * case, at most MAX_KEYWORDS, each at most MAX_KEYWORD_LENGTH characters.
 */
export function titleKeywords(title: Pick<GuardableTitle, 'title' | 'characters' | 'teams'>): string[] {
    const candidates = [
        title.title,
        shortTitle(title.title),
        ...title.characters.flatMap(name => name.split(' / ')),
        ...title.teams,
    ]
    const seen = new Set<string>()
    const result: string[] = []
    for (const raw of candidates) {
        const text = raw.trim()
        const key = text.toLocaleLowerCase()
        if (!text || text.length > MAX_KEYWORD_LENGTH || seen.has(key)) continue
        seen.add(key)
        result.push(text)
        if (result.length === MAX_KEYWORDS) break
    }
    return result
}

/** Not out yet, or out for less than AUTO_RECENT_DAYS days. */
export function isAutoCandidate(title: Pick<GuardableTitle, 'release_date' | 'release_status'>, today: Date): boolean {
    if (title.release_status !== 'released') return true
    const released = parseIsoDate(title.release_date)
    return startOfDay(today).getTime() - released.getTime() < AUTO_RECENT_DAYS * DAY_MS
}

/** Last day of blocking: BLOCK_EXPIRY_DAYS after the release day or the blocking day, whichever is later. */
export function blockExpiry(releaseDate: string, blockedAt: Date | null): Date {
    const release = parseIsoDate(releaseDate)
    const from = blockedAt && startOfDay(blockedAt) > release ? startOfDay(blockedAt) : release
    return addDays(from, BLOCK_EXPIRY_DAYS)
}

function guardType(type: GuardableTitle['type']): SpoilerGuardTitleType {
    return type === 'movie' ? 'movie' : type === 'series' ? 'series' : 'other'
}

export interface DesiredInput {
    /** Titles of the active mode (auto-blocking candidates). */
    modeTitles: readonly GuardableTitle[]
    /** Any catalogue title by slug (explicitly blocked titles may be outside the mode). */
    lookup: (slug: string) => GuardableTitle | undefined
    prefs: PhoneProtectionPrefs
    watchStatusOf: (slug: string) => WatchStatus | undefined
    /** ISO time a title was marked watched, if known. */
    watchedAt?: (slug: string) => string | undefined
    today: Date
}

/** The titles SpoilerGuard should hold right now, by slug. */
export function desiredTitles(input: DesiredInput): Map<string, SpoilerGuardTitle> {
    const { prefs, today } = input
    const result = new Map<string, SpoilerGuardTitle>()
    const excluded = new Set(prefs.excluded)

    const add = (title: GuardableTitle, blocked: BlockedTitle | undefined) => {
        const at = blocked ? new Date(blocked.at) : null
        const expires = blockExpiry(title.release_date, at && !Number.isNaN(at.getTime()) ? at : null)
        if (expires.getTime() <= startOfDay(today).getTime()) return
        const keywords = titleKeywords(title)
        const disabled = (blocked?.disabledKeywords ?? []).filter(word => keywords.includes(word))
        const watched = prefs.stopOnWatched && input.watchStatusOf(title.slug) === 'watched'
        const watchedIso = watched ? input.watchedAt?.(title.slug) : undefined
        result.set(title.slug, {
            id: title.slug,
            name: title.title,
            type: guardType(title.type),
            keywords,
            disabledKeywords: disabled,
            releaseAt: parseIsoDate(title.release_date).getTime(),
            expiresAt: expires.getTime(),
            watched,
            watchedAt: watched ? (watchedIso ? Date.parse(watchedIso) : today.getTime()) : null,
            deepLink: `loregeek://title/${title.slug}`,
        })
    }

    if (prefs.autoReleases) {
        for (const title of input.modeTitles) {
            if (excluded.has(title.slug) || !isAutoCandidate(title, today)) continue
            add(title, prefs.blocked[title.slug])
        }
    }
    for (const [slug, blocked] of Object.entries(prefs.blocked)) {
        if (result.has(slug)) continue
        const title = input.lookup(slug)
        if (title) add(title, blocked)
    }
    return result
}

/** Everything that defines a title in SpoilerGuard except the watched state. */
export function titleHash(title: SpoilerGuardTitle): string {
    return JSON.stringify([title.name, title.type, title.keywords, title.disabledKeywords, title.releaseAt, title.expiresAt])
}

export interface SyncOps {
    upserts: SpoilerGuardTitle[]
    watched: SpoilerGuardWatchedItem[]
    removes: string[]
}

/** The calls that turn `synced` (last sent state) into `desired`. */
export function planSync(desired: ReadonlyMap<string, SpoilerGuardTitle>, synced: SyncedTitles): SyncOps {
    const ops: SyncOps = { upserts: [], watched: [], removes: [] }
    for (const [slug, title] of desired) {
        const previous = synced[slug]
        if (!previous) {
            // Never sent and already watched: SpoilerGuard has nothing to stand down.
            if (!title.watched) ops.upserts.push(title)
            continue
        }
        if (previous.hash !== titleHash(title)) ops.upserts.push(title)
        else if (previous.watched !== title.watched) ops.watched.push({ id: slug, watched: title.watched, watchedAt: title.watchedAt })
    }
    for (const slug of Object.keys(synced)) {
        if (!desired.has(slug)) ops.removes.push(slug)
    }
    return ops
}

/**
 * Sign-out on a shared device: forget everything the synced record says about
 * the account (its watched states and what was sent for them) but keep which
 * slugs SpoilerGuard holds. The next sync then re-sends every desired title
 * with the next person's state (empty hash = changed) and still removes the
 * titles that are no longer wanted. Deleting the record outright would leave
 * those titles in SpoilerGuard, since only differences are sent.
 */
export function forgetSyncedState(synced: SyncedTitles): SyncedTitles {
    return Object.fromEntries(Object.keys(synced).map(slug => [slug, { hash: '', watched: false }]))
}

export function hasOps(ops: SyncOps): boolean {
    return ops.upserts.length + ops.watched.length + ops.removes.length > 0
}

/** Splits `items` into batches of at most `size` (contract: 100 per call). */
export function batches<T>(items: readonly T[], size: number = MAX_BATCH): T[][] {
    const result: T[][] = []
    for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size))
    return result
}

/** Ids that SpoilerGuard accepted; a missing per-item result counts as accepted when the call succeeded. */
export function acceptedIds(ids: readonly string[], ok: boolean, results: readonly SpoilerGuardItemResult[] | undefined): Set<string> {
    if (!ok) return new Set()
    if (!results) return new Set(ids)
    const failed = new Set(results.filter(result => !result.ok).map(result => result.id))
    return new Set(ids.filter(id => !failed.has(id)))
}

/** The new synced record after the accepted part of `ops` went through. */
export function applyAccepted(
    synced: SyncedTitles,
    ops: SyncOps,
    accepted: { upserts: Set<string>, watched: Set<string>, removes: Set<string> },
): SyncedTitles {
    const next = new Map(Object.entries(synced))
    for (const title of ops.upserts) {
        if (accepted.upserts.has(title.id)) next.set(title.id, { hash: titleHash(title), watched: title.watched })
    }
    for (const item of ops.watched) {
        const entry = next.get(item.id)
        if (entry && accepted.watched.has(item.id)) next.set(item.id, { ...entry, watched: item.watched })
    }
    for (const slug of ops.removes) {
        if (accepted.removes.has(slug)) next.delete(slug)
    }
    return Object.fromEntries(next)
}

/** Validates stored prefs; anything unusable falls back to the defaults. */
export function parsePhoneProtection(value: unknown): PhoneProtectionPrefs {
    if (!value || typeof value !== 'object') return { ...DEFAULT_PHONE_PROTECTION, blocked: {}, excluded: [] }
    const raw = value as Record<string, unknown>
    const blocked: Record<string, BlockedTitle> = {}
    if (raw.blocked && typeof raw.blocked === 'object') {
        for (const [slug, entry] of Object.entries(raw.blocked as Record<string, unknown>)) {
            if (!entry || typeof entry !== 'object') continue
            const item = entry as Record<string, unknown>
            if (typeof item.at !== 'string') continue
            const disabled = Array.isArray(item.disabledKeywords) ? item.disabledKeywords.filter((word): word is string => typeof word === 'string') : []
            blocked[slug] = { at: item.at, disabledKeywords: disabled }
        }
    }
    return {
        autoReleases: raw.autoReleases === true,
        stopOnWatched: raw.stopOnWatched !== false,
        blocked,
        excluded: Array.isArray(raw.excluded) ? raw.excluded.filter((slug): slug is string => typeof slug === 'string') : [],
    }
}

export function parseSynced(value: unknown): SyncedTitles {
    if (!value || typeof value !== 'object') return {}
    const result: SyncedTitles = {}
    for (const [slug, entry] of Object.entries(value as Record<string, unknown>)) {
        if (!entry || typeof entry !== 'object') continue
        const item = entry as Record<string, unknown>
        if (typeof item.hash === 'string') result[slug] = { hash: item.hash, watched: item.watched === true }
    }
    return result
}
