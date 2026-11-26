/**
 * Shared recap generation (Anthropic): used by the viewer recap route
 * (server/api/summary/generate.post.ts) and the admin "Concept laten
 * schrijven" route (server/api/admin/recaps/draft.post.ts). The API key
 * stays server-side (runtimeConfig.anthropicApiKey).
 */
import Anthropic from '@anthropic-ai/sdk'

export const RECAP_MODEL = 'claude-sonnet-5'

export const RECAP_LANGUAGE_NAMES: Readonly<Record<string, string>> = {
    en: 'English',
    nl: 'Dutch',
    es: 'Spanish',
    pt: 'Portuguese',
    it: 'Italian',
    tr: 'Turkish',
    ar: 'Arabic',
    zh: 'Simplified Chinese',
    ja: 'Japanese',
}

export interface RecapTextRequest {
    apiKey: string
    system: string
    prompt: string
    maxTokens?: number
}

/** Plain-text completion; throws on API errors so callers can fall back. */
export async function writeRecapText(request: RecapTextRequest): Promise<string> {
    const anthropic = new Anthropic({ apiKey: request.apiKey })
    const response = await anthropic.messages.create({
        model: RECAP_MODEL,
        max_tokens: request.maxTokens ?? 1500,
        thinking: { type: 'disabled' },
        system: request.system,
        messages: [{ role: 'user', content: request.prompt }],
    })
    return (response.content.find(block => block.type === 'text')?.text ?? '').trim()
}
