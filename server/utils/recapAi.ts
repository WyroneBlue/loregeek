/**
 * Shared recap generation (Anthropic): used by the viewer story route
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

/**
 * "Jouw verhaal" is available when a key is configured and the switch
 * (runtimeConfig.aiRecapsEnabled, NUXT_AI_RECAPS_ENABLED) is not off. The
 * switch only covers recaps; review moderation keeps using the key.
 */
export function aiRecapsAvailable(config: { anthropicApiKey?: unknown, aiRecapsEnabled?: unknown }): boolean {
    const key = typeof config.anthropicApiKey === 'string' ? config.anthropicApiKey.trim() : ''
    return key.length > 0 && parseEnabled(config.aiRecapsEnabled)
}

/** true unless explicitly switched off (false, "false", "0", "off", "no"). */
export function parseEnabled(value: unknown): boolean {
    if (typeof value === 'boolean') return value
    if (typeof value === 'number') return value !== 0
    if (value === undefined || value === null) return true
    return !['false', '0', 'off', 'no', ''].includes(String(value).trim().toLowerCase())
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

export class RecapModelError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'RecapModelError'
    }
}

export interface RecapJsonRequest extends RecapTextRequest {
    schema: Record<string, unknown>
}

/**
 * Structured completion (JSON schema). Throws RecapModelError on a refusal,
 * a cut-off answer or unparsable output, and the SDK's errors on API failures.
 */
export async function writeRecapJson(request: RecapJsonRequest): Promise<unknown> {
    const anthropic = new Anthropic({ apiKey: request.apiKey })
    const response = await anthropic.messages.create({
        model: RECAP_MODEL,
        max_tokens: request.maxTokens ?? 2500,
        thinking: { type: 'disabled' },
        system: request.system,
        messages: [{ role: 'user', content: request.prompt }],
        output_config: { format: { type: 'json_schema', schema: request.schema } },
    })
    if (response.stop_reason === 'refusal') throw new RecapModelError('model refused')
    if (response.stop_reason === 'max_tokens') throw new RecapModelError('answer cut off')
    const text = response.content.find(block => block.type === 'text')?.text ?? ''
    try {
        return JSON.parse(text) as unknown
    }
    catch {
        throw new RecapModelError('invalid JSON')
    }
}
