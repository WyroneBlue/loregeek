import { prerequisiteChain, type PrerequisiteIndex } from './prerequisites'

/**
 * "Jouw verhaal": the dynamic, AI-written "Wat vooraf ging" for one target.
 *
 * planRecapStory decides WHAT goes into the story (pure, testable); the
 * route only turns the plan into a prompt and calls the model.
 *
 * - The chain is the recursive prerequisite chain of the target, in release
 *   order. The target and anything released after it are never included.
 * - Unseen titles (skipped counts as unseen) are covered: a direct
 *   prerequisite of the target in full, a deeper one briefly.
 * - Seen titles get a one-sentence reminder, but only when they connect: a
 *   direct prerequisite of the target, or of a covered unseen title.
 * - Titles without curated text are never invented; they end up in
 *   `notCovered` when they would otherwise have been part of the story.
 * - Consecutive reminders form one segment; every unseen title is its own
 *   segment. The model writes exactly one paragraph per segment, so the
 *   client can show the GEZIEN / GEMIST chips without trusting model output.
 */

export interface StoryTitle {
    slug: string
    title: string
    /** ISO date; null sorts last. */
    releaseDate: string | null
    chronologyIndex: number | null
    /** Higher = more important; used to drop reminders first when the story gets too long. */
    relevance: number | null
}

export interface StoryFacts {
    summary: string
    keyEvents: readonly string[]
    keyCharacters: readonly string[]
}

export type StoryDepth = 'full' | 'brief' | 'reminder'

export interface StoryItem extends StoryFacts {
    slug: string
    title: string
    watched: boolean
    depth: StoryDepth
}

export interface StorySegment {
    kind: 'seen' | 'missed'
    items: StoryItem[]
}

export interface StoryPlan {
    target: string
    segments: StorySegment[]
    /** Unseen chain titles (in release order), whether or not they have text. */
    missed: string[]
    /** Titles that would have been in the story but have no curated text. */
    notCovered: string[]
    /** Rough length the model should aim for. */
    targetWords: number
}

export interface StoryInput {
    target: string
    index: PrerequisiteIndex
    titles: ReadonlyMap<string, StoryTitle>
    /** Curated, published facts per slug; titles without text are absent. */
    facts: ReadonlyMap<string, StoryFacts>
    watched: ReadonlySet<string>
}

/** Reminders beyond this number are dropped, least relevant first. */
export const MAX_REMINDERS = 6
/** Unseen titles beyond this number are shortened to "brief", least relevant first. */
export const MAX_FULL = 4

const WORDS: Record<StoryDepth, number> = { full: 110, brief: 45, reminder: 25 }
export const MIN_STORY_WORDS = 120
export const MAX_STORY_WORDS = 650

/** Release order: release date, then chronology index, then slug (stable). */
export function releaseOrder(titles: ReadonlyMap<string, StoryTitle>): Map<string, number> {
    const sorted = [...titles.values()].sort((a, b) => {
        const byDate = (a.releaseDate ?? '9999').localeCompare(b.releaseDate ?? '9999')
        if (byDate !== 0) return byDate
        const byChronology = (a.chronologyIndex ?? Number.MAX_SAFE_INTEGER) - (b.chronologyIndex ?? Number.MAX_SAFE_INTEGER)
        return byChronology !== 0 ? byChronology : a.slug.localeCompare(b.slug)
    })
    return new Map(sorted.map((title, i) => [title.slug, i]))
}

function byRelevance(titles: ReadonlyMap<string, StoryTitle>) {
    return (a: string, b: string) => (titles.get(a)?.relevance ?? 0) - (titles.get(b)?.relevance ?? 0)
}

export function planRecapStory(input: StoryInput): StoryPlan {
    const { target, index, titles, facts, watched } = input
    const order = releaseOrder(titles)
    const targetPosition = order.get(target) ?? Number.MAX_SAFE_INTEGER

    // Never the target, never a title released after it, never an unknown slug.
    const chain = prerequisiteChain(target, index, { order })
        .filter(slug => titles.has(slug) && (order.get(slug) ?? Number.MAX_SAFE_INTEGER) < targetPosition)

    const direct = new Set(index.get(target) ?? [])
    const missed = chain.filter(slug => !watched.has(slug))
    const covered = missed.filter(slug => facts.has(slug))

    // Seen titles that connect the story: direct prerequisites of the target or of a covered unseen title.
    const bridges = new Set<string>(direct)
    for (const slug of covered) for (const prerequisite of index.get(slug) ?? []) bridges.add(prerequisite)
    let reminders = chain.filter(slug => watched.has(slug) && bridges.has(slug))

    const notCovered = [...missed, ...reminders].filter(slug => !facts.has(slug))
    notCovered.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
    reminders = reminders.filter(slug => facts.has(slug))

    if (reminders.length > MAX_REMINDERS) {
        const keep = new Set([...reminders].sort(byRelevance(titles)).slice(reminders.length - MAX_REMINDERS))
        reminders = reminders.filter(slug => keep.has(slug))
    }

    // Direct prerequisites in full, deeper ones brief; cap the full ones by relevance.
    const fullCandidates = covered.filter(slug => direct.has(slug))
    const full = new Set(fullCandidates.length > MAX_FULL
        ? [...fullCandidates].sort(byRelevance(titles)).slice(fullCandidates.length - MAX_FULL)
        : fullCandidates)

    const included = new Set([...covered, ...reminders])
    const segments: StorySegment[] = []
    for (const slug of chain) {
        if (!included.has(slug)) continue
        const isWatched = watched.has(slug)
        const item: StoryItem = {
            slug,
            title: titles.get(slug)!.title,
            watched: isWatched,
            depth: isWatched ? 'reminder' : full.has(slug) ? 'full' : 'brief',
            ...facts.get(slug)!,
        }
        const last = segments.at(-1)
        if (isWatched && last?.kind === 'seen') last.items.push(item)
        else segments.push({ kind: isWatched ? 'seen' : 'missed', items: [item] })
    }

    const words = segments.flatMap(segment => segment.items).reduce((sum, item) => sum + WORDS[item.depth], 0)
    return {
        target,
        segments,
        missed,
        notCovered,
        targetWords: Math.min(MAX_STORY_WORDS, Math.max(MIN_STORY_WORDS, words)),
    }
}

/** Stable fingerprint of everything that shapes the story (cache key input). */
export function storyFingerprint(plan: StoryPlan): string {
    return JSON.stringify({
        v: 2,
        target: plan.target,
        words: plan.targetWords,
        segments: plan.segments.map(segment => ({
            kind: segment.kind,
            items: segment.items.map(item => [item.slug, item.depth, item.summary, item.keyEvents, item.keyCharacters]),
        })),
    })
}

export interface StoryPrompt {
    system: string
    prompt: string
}

/**
 * Prompt for the story. Only the facts in the plan go in; the target's own
 * recap never does. The model returns one paragraph per segment (JSON).
 */
export function buildRecapStoryPrompt(plan: StoryPlan, targetTitle: string, languageName: string): StoryPrompt {
    const system = [
        `You write a short "previously on" story for a viewer who is about to watch "${targetTitle}" from the Marvel Cinematic Universe.`,
        `Write entirely in ${languageName}, in the second person, informal but clear.`,
        'Use ONLY the facts given in the segments. Do not add events, deaths, twists or details from your own knowledge.',
        `Never reveal anything that happens in "${targetTitle}" itself or in any later title, not even as a hint or teaser.`,
        'Do not use markdown, headings, bullet points or film titles as headings; the app shows the titles itself.',
    ].join(' ')

    const blocks = plan.segments.map((segment, i) => {
        const instruction = segment.kind === 'seen'
            ? 'The viewer HAS SEEN these titles. Remind them in at most one short sentence per title, only what matters for what follows.'
            : segment.items[0]!.depth === 'full'
                ? 'The viewer has NOT seen this title. Explain everything important in it: who, what happens, how it ends, and why it matters later.'
                : 'The viewer has NOT seen this title. Explain the essentials in one or two sentences.'
        const items = segment.items.map(item => [
            `### ${item.title}`,
            item.summary,
            item.keyEvents.length > 0 ? `Events: ${item.keyEvents.join('; ')}` : '',
            item.keyCharacters.length > 0 ? `Characters: ${item.keyCharacters.join(', ')}` : '',
        ].filter(Boolean).join('\n')).join('\n\n')
        return `## Segment ${i + 1} (${segment.kind})\n${instruction}\n\n${items}`
    })

    const prompt = [
        `Write the story as ${plan.segments.length} paragraph(s), one per segment below, in this order. Together they must read as one flowing story that connects what the viewer saw with what they missed.`,
        `Aim for about ${plan.targetWords} words in total. Return JSON: {"paragraphs": [...]} with exactly ${plan.segments.length} strings.`,
        '',
        ...blocks,
    ].join('\n')

    return { system, prompt }
}

export const STORY_RESPONSE_SCHEMA = {
    type: 'object',
    properties: {
        paragraphs: { type: 'array', items: { type: 'string' } },
    },
    required: ['paragraphs'],
    additionalProperties: false,
} as const

export interface StorySegmentOut {
    kind: 'seen' | 'missed'
    slugs: string[]
    text: string
}

export interface RecapStory {
    segments: StorySegmentOut[]
    missed: string[]
    notCovered: string[]
}

/** Combines the plan with the model's paragraphs; null when the shape does not match. */
export function assembleStory(plan: StoryPlan, paragraphs: unknown): RecapStory | null {
    if (!Array.isArray(paragraphs) || paragraphs.length !== plan.segments.length) return null
    const texts = paragraphs.map(text => (typeof text === 'string' ? text.trim() : ''))
    if (texts.some(text => text.length === 0)) return null
    return {
        segments: plan.segments.map((segment, i) => ({
            kind: segment.kind,
            slugs: segment.items.map(item => item.slug),
            text: texts[i]!,
        })),
        missed: plan.missed,
        notCovered: plan.notCovered,
    }
}
