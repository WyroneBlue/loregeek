import type { Ref } from 'vue'
import type { RecapStory } from '#shared/catalog'
import { readCachedStory, storyFailureOf, writeCachedStory, type StoryFailure } from '~/utils/recapStory'
import { getStorage, readJson, STORAGE_KEYS, writeJson } from '~/utils/storage'

export type StoryState = 'idle' | 'guest' | 'loading' | 'ready' | 'empty' | StoryFailure

/**
 * Whether "Jouw verhaal" is on (GET /api/summary/status). Shared by every
 * caller and checked once per session; the last answer is kept on the device,
 * so offline the app still knows whether to show the tab. Unknown (never
 * checked, never reachable) counts as off.
 */
export function useAiRecapsAvailable() {
    const { api } = useApi()
    const available = useState<boolean | null>('recap-ai-available', () => {
        const stored = readJson<unknown>(getStorage(), STORAGE_KEYS.aiRecaps, null)
        return typeof stored === 'boolean' ? stored : null
    })
    const checked = useState('recap-ai-checked', () => false)

    function set(value: boolean): void {
        available.value = value
        writeJson(getStorage(), STORAGE_KEYS.aiRecaps, value)
    }

    async function check(): Promise<void> {
        if (checked.value) return
        checked.value = true
        try {
            const result = await api<{ available: boolean }>('/api/summary/status', { auth: 'none' })
            set(result.available === true)
        }
        catch {
            // Unreachable: keep the last known answer (offline is not "off").
            checked.value = false
        }
    }

    return { available: readonly(available), check, set }
}

/**
 * "Jouw verhaal" for one title: loads the story from the server (signed-in
 * users only), keeps the last stories per account on the device and shows
 * one of them when offline. Never switches to the per-title list by itself.
 */
export function useRecapStory(slug: Ref<string>) {
    const { api } = useApi()
    const progress = useProgressStore()
    const settings = useSettingsStore()
    const { online } = useOnlineStatus()
    const ai = useAiRecapsAvailable()

    const state = ref<StoryState>('idle')
    const story = ref<RecapStory | null>(null)
    /** Set when the story on screen is the copy saved on this device (offline). */
    const savedAt = ref<string | null>(null)
    let request = 0

    const cacheKey = computed(() => (progress.owner ? STORAGE_KEYS.accountRecapStories(progress.owner) : null))

    function showCached(): boolean {
        const key = cacheKey.value
        const cached = key ? readCachedStory(getStorage(), key, slug.value, settings.locale) : null
        if (!cached) return false
        story.value = cached.story
        savedAt.value = cached.savedAt
        state.value = 'ready'
        return true
    }

    async function load(): Promise<void> {
        const current = ++request
        story.value = null
        savedAt.value = null
        if (progress.isGuest) {
            state.value = 'guest'
            return
        }
        if (!online.value) {
            if (!showCached()) state.value = 'offline'
            return
        }
        state.value = 'loading'
        try {
            const result = await api<{ status: 'ok', story: RecapStory } | { status: 'empty' }>('/api/summary/generate', {
                method: 'POST',
                auth: 'required',
                body: { slug: slug.value, locale: settings.locale },
            })
            if (current !== request) return
            if (result.status === 'empty') {
                state.value = 'empty'
                return
            }
            story.value = result.story
            state.value = 'ready'
            if (cacheKey.value) writeCachedStory(getStorage(), cacheKey.value, slug.value, settings.locale, result.story, new Date())
        }
        catch (error) {
            if (current !== request) return
            const failure = storyFailureOf(error, online.value)
            if (failure === 'unavailable') ai.set(false)
            if (failure === 'offline' && showCached()) return
            state.value = failure
        }
    }

    function reset(): void {
        request++
        state.value = 'idle'
        story.value = null
        savedAt.value = null
    }

    return { state, story, savedAt, load, reset }
}
