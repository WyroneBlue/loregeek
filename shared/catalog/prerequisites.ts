export type PrerequisiteIndex = ReadonlyMap<string, readonly string[]>

export interface PrerequisiteSource {
    title_slug: string
    prerequisite_slugs: readonly string[]
}

export function buildPrerequisiteIndex(summaries: readonly PrerequisiteSource[]): Map<string, readonly string[]> {
    return new Map(summaries.map(s => [s.title_slug, s.prerequisite_slugs]))
}

export interface ChainOptions {
    /** Titles already watched are left out of the result. */
    watched?: ReadonlySet<string>
    /** Slug -> position; when given the result is sorted by it (e.g. release order). */
    order?: ReadonlyMap<string, number>
}

function finish(slugs: Iterable<string>, target: string, options: ChainOptions): string[] {
    const result = [...slugs].filter(slug => slug !== target && !options.watched?.has(slug))
    const order = options.order
    if (order) {
        result.sort((a, b) => (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER))
    }
    return result
}

/**
 * Every title needed before `target`, following prerequisite_slugs recursively
 * (cycle-safe), minus watched titles. The target itself is never included.
 */
export function prerequisiteChain(target: string, index: PrerequisiteIndex, options: ChainOptions = {}): string[] {
    const seen = new Set<string>()
    const queue = [...(index.get(target) ?? [])]
    while (queue.length > 0) {
        const slug = queue.shift()
        if (slug === undefined || seen.has(slug)) continue
        seen.add(slug)
        queue.push(...(index.get(slug) ?? []))
    }
    return finish(seen, target, options)
}

/** "Alleen de directe": only the first level of prerequisites, minus watched titles. */
export function directPrerequisites(target: string, index: PrerequisiteIndex, options: ChainOptions = {}): string[] {
    return finish(new Set(index.get(target) ?? []), target, options)
}
