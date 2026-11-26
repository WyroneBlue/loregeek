import Anthropic from '@anthropic-ai/sdk'
import { findBannedWord } from './banned-words'

export interface ModerationResult {
    status: 'approved' | 'rejected' | 'flagged'
    source: 'heuristic' | 'ai'
    reason: string
}

const URL_PATTERN = /(?:https?:\/\/|www\.)[^\s<>"']+/gi

const URL_SHORTENERS = [
    'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd',
    'buff.ly', 'rebrand.ly', 'cutt.ly', 'shorturl.at', 'tiny.cc', 'rb.gy',
]

// Matches a known shortener domain followed by a path, with or without protocol
const SHORTENER_PATTERN = new RegExp(
    `(?:^|[^\\w.])(?:${URL_SHORTENERS.map(s => s.replace(/\./g, '\\.')).join('|')})/`,
    'i'
)

function countUrls(text: string): { count: number, hasShortener: boolean } {
    const matches = text.match(URL_PATTERN) || []
    const hasShortener = SHORTENER_PATTERN.test(text)
    return { count: matches.length, hasShortener }
}

function hasCharRepetition(text: string): boolean {
    return /(.)\1{7,}/.test(text)
}

function hasTokenRepetition(text: string): boolean {
    const tokens = text.toLowerCase().split(/\s+/).filter(Boolean)
    if (tokens.length < 5) return false
    const unique = new Set(tokens).size
    // >60% of tokens are repeats of earlier tokens
    return (tokens.length - unique) / tokens.length > 0.6
}

function isMostlyUppercase(text: string): boolean {
    const letters = text.match(/\p{L}/gu) || []
    if (letters.length < 20) return false
    const upper = letters.filter(c => c !== c.toLowerCase() && c === c.toUpperCase()).length
    return upper / letters.length > 0.8
}

export interface ReviewContext {
    /** Title the review is about, so the classifier can judge spoilers. */
    titleName: string
}

/** The classifier's spoiler estimate: true/false, or null when it could not run. */
export type SpoilerEstimate = boolean | null

export interface ReviewModeration extends ModerationResult {
    spoilerEstimate: SpoilerEstimate
}

const CLASSIFIER_MODEL = 'claude-haiku-4-5'

const LOCALES_NOTE = 'The review may be written in en, nl, es, pt, it, tr, ar, zh or ja.'

const SPOILER_RULE = 'Also estimate contains_spoilers: true when the review reveals plot points of this title or of later '
    + 'titles (deaths, twists, endings, post-credit scenes, surprise cameos, who returns or dies later). '
    + 'General opinions about acting, tone or effects are not spoilers. Spoilers are never a reason to reject or flag.'

function anthropicClient(): Anthropic | null {
    const apiKey = useRuntimeConfig().anthropicApiKey as string | undefined
    return apiKey ? new Anthropic({ apiKey }) : null
}

async function askJson<T>(anthropic: Anthropic, system: string, user: string, schema: Record<string, unknown>): Promise<T | null> {
    const response = await anthropic.messages.create({
        model: CLASSIFIER_MODEL,
        max_tokens: 256,
        system,
        messages: [{ role: 'user', content: user }],
        output_config: { format: { type: 'json_schema', schema } },
    })
    if (response.stop_reason === 'refusal') return null
    const block = response.content.find(entry => entry.type === 'text')
    if (!block || block.type !== 'text') return null
    return JSON.parse(block.text) as T
}

function reviewPrompt(body: string, locale: string, context: ReviewContext): string {
    return `Title: ${context.titleName}\nReview locale: ${locale}\n\nReview text:\n${body}`
}

async function classifyWithAI(body: string, locale: string, context: ReviewContext): Promise<ReviewModeration> {
    const anthropic = anthropicClient()
    if (!anthropic) {
        return { status: 'flagged', source: 'ai', reason: 'classifier unavailable (no API key)', spoilerEstimate: null }
    }

    try {
        const parsed = await askJson<{ status: string, reason: string, contains_spoilers: boolean }>(
            anthropic,
            'You moderate user-submitted movie/series reviews for a family-friendly fan app. '
            + 'Classify the review as "approved", "rejected", or "flagged". '
            + 'Reject: hate speech, harassment, sexual content, spam, advertising, doxxing/personal info. '
            + 'Flag when unsure or borderline. Normal opinions (including negative ones) and spoilers are fine. '
            + `${SPOILER_RULE} ${LOCALES_NOTE}`,
            reviewPrompt(body, locale, context),
            {
                type: 'object',
                properties: {
                    status: { type: 'string', enum: ['approved', 'rejected', 'flagged'] },
                    reason: { type: 'string', description: 'Short explanation for the classification' },
                    contains_spoilers: { type: 'boolean' },
                },
                required: ['status', 'reason', 'contains_spoilers'],
                additionalProperties: false,
            },
        )
        if (!parsed) return { status: 'flagged', source: 'ai', reason: 'classifier declined', spoilerEstimate: null }
        const spoilerEstimate = typeof parsed.contains_spoilers === 'boolean' ? parsed.contains_spoilers : null
        if (parsed.status === 'approved' || parsed.status === 'rejected' || parsed.status === 'flagged') {
            return { status: parsed.status, source: 'ai', reason: parsed.reason || 'ai classification', spoilerEstimate }
        }
        return { status: 'flagged', source: 'ai', reason: 'classifier returned unexpected status', spoilerEstimate }
    } catch {
        // Fail safe: never fail the submission, hold for manual review instead
        return { status: 'flagged', source: 'ai', reason: 'classifier error', spoilerEstimate: null }
    }
}

/**
 * Spoiler estimate only, for reviews the heuristics already approved (the
 * clean path skips the moderation classifier). Never affects the status.
 */
async function estimateSpoilersWithAI(body: string, locale: string, context: ReviewContext): Promise<SpoilerEstimate> {
    const anthropic = anthropicClient()
    if (!anthropic) return null
    try {
        const parsed = await askJson<{ contains_spoilers: boolean }>(
            anthropic,
            `You read approved reviews for a Marvel fan app and only decide whether they contain spoilers. ${SPOILER_RULE} ${LOCALES_NOTE}`,
            reviewPrompt(body, locale, context),
            {
                type: 'object',
                properties: { contains_spoilers: { type: 'boolean' } },
                required: ['contains_spoilers'],
                additionalProperties: false,
            },
        )
        return typeof parsed?.contains_spoilers === 'boolean' ? parsed.contains_spoilers : null
    } catch {
        return null
    }
}

/**
 * Moderates a review and estimates whether it contains spoilers. The estimate
 * never rejects a review; the route ORs it with the author's own checkbox.
 */
export async function moderateReview(body: string, locale: string, context: ReviewContext): Promise<ReviewModeration> {
    // 1. Hard-reject heuristics (a rejected review is never shown, so no estimate)
    const bannedWord = findBannedWord(body)
    if (bannedWord) {
        return { status: 'rejected', source: 'heuristic', reason: `banned word: ${bannedWord}`, spoilerEstimate: null }
    }

    const { count: urlCount, hasShortener } = countUrls(body)
    if (hasShortener) {
        return { status: 'rejected', source: 'heuristic', reason: 'url shortener link', spoilerEstimate: null }
    }
    if (urlCount > 1) {
        return { status: 'rejected', source: 'heuristic', reason: 'multiple urls', spoilerEstimate: null }
    }

    if (hasCharRepetition(body) || hasTokenRepetition(body)) {
        return { status: 'rejected', source: 'heuristic', reason: 'excessive repetition', spoilerEstimate: null }
    }

    if (isMostlyUppercase(body)) {
        return { status: 'rejected', source: 'heuristic', reason: 'excessive uppercase', spoilerEstimate: null }
    }

    // 2. Clean auto-approve: no signals at all and reasonable length. The
    //    classifier is skipped, so the spoiler estimate needs its own call.
    if (urlCount === 0 && body.trim().length >= 30) {
        const spoilerEstimate = await estimateSpoilersWithAI(body, locale, context)
        return { status: 'approved', source: 'heuristic', reason: 'clean', spoilerEstimate }
    }

    // 3. Uncertain (very short, or contains a single url) -> AI classifier (status + estimate in one call)
    return classifyWithAI(body, locale, context)
}
