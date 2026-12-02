/**
 * Client helpers for "Jouw verhaal" (composables/useRecapStory.ts), kept pure
 * so they can be unit-tested:
 * - which state a failed request maps to,
 * - the per-account device cache of the last stories, for offline reading
 *   (`loregeek:recap-stories:<userId>`, wiped on sign-out like every
 *   per-account key).
 */
import type { RecapStory } from '#shared/catalog'
import { readJson, writeJson, type KeyValueStorage } from './storage'

export type StoryFailure = 'failed' | 'quota' | 'offline' | 'unavailable'

/** Maps a $fetch error to a state; no HTTP status at all means the network is down. */
export function storyFailureOf(error: unknown, online: boolean): StoryFailure {
    if (!online) return 'offline'
    const e = error as { status?: number, statusCode?: number, data?: { data?: { code?: string }, code?: string } } | null
    const code = e?.data?.data?.code ?? e?.data?.code
    if (code === 'ai_quota_exceeded') return 'quota'
    if (code === 'ai_unavailable') return 'unavailable'
    const status = e?.status ?? e?.statusCode
    if (status === undefined || status === 0) return 'offline'
    return 'failed'
}

export interface CachedStory {
    story: RecapStory
    /** ISO time the story was saved on this device. */
    savedAt: string
}

/** How many stories one account keeps on the device (most recent first). */
export const STORY_CACHE_LIMIT = 20

type StoryCache = Record<string, CachedStory>

function storyKey(slug: string, locale: string): string {
    return `${slug}|${locale}`
}

function isStory(value: unknown): value is RecapStory {
    const story = value as RecapStory | null
    return Boolean(story && Array.isArray(story.segments) && story.segments.every(s => typeof s?.text === 'string' && Array.isArray(s.slugs))
        && Array.isArray(story.missed) && Array.isArray(story.notCovered))
}

export function readCachedStory(storage: KeyValueStorage | null, key: string, slug: string, locale: string): CachedStory | null {
    const entry = readJson<StoryCache>(storage, key, {})[storyKey(slug, locale)]
    return entry && isStory(entry.story) && typeof entry.savedAt === 'string' ? entry : null
}

export function writeCachedStory(storage: KeyValueStorage | null, key: string, slug: string, locale: string, story: RecapStory, now: Date): void {
    const cache = readJson<StoryCache>(storage, key, {})
    const next: StoryCache = { [storyKey(slug, locale)]: { story, savedAt: now.toISOString() } }
    const rest = Object.entries(cache)
        .filter(([k]) => k !== storyKey(slug, locale))
        .sort(([, a], [, b]) => String(b?.savedAt).localeCompare(String(a?.savedAt)))
        .slice(0, STORY_CACHE_LIMIT - 1)
    for (const [k, v] of rest) next[k] = v
    writeJson(storage, key, next)
}
