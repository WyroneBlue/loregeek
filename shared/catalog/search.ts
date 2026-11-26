export interface SearchableTitle {
    title: string
    slug: string
    /** Original title or other names that should also match. */
    aliases?: readonly string[]
}

/** Lowercase, strip diacritics, and turn punctuation into spaces. */
export function normalizeForSearch(text: string): string {
    return text
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
}

/** 0 = exact, 1 = title prefix, 2 = word prefix, 3 = substring, null = no match. */
function rank(title: string, query: string): number | null {
    if (title === query) return 0
    if (title.startsWith(query)) return 1
    const tokens = query.split(' ')
    const words = title.split(' ')
    if (tokens.every(token => words.some(word => word.startsWith(token)))) return 2
    if (tokens.every(token => title.includes(token))) return 3
    return null
}

export interface SearchOptions {
    limit?: number
}

/** Local search over titles; best matches first, input order breaks ties. */
export function searchTitles<T extends SearchableTitle>(titles: readonly T[], query: string, options: SearchOptions = {}): T[] {
    const normalizedQuery = normalizeForSearch(query)
    if (normalizedQuery === '') return []
    const hits: Array<{ title: T; score: number; index: number }> = []
    titles.forEach((title, index) => {
        let score = rank(normalizeForSearch(title.title), normalizedQuery)
        for (const alias of title.aliases ?? []) {
            const aliasScore = rank(normalizeForSearch(alias), normalizedQuery)
            // An alias match never outranks a real title match of the same kind.
            if (aliasScore !== null && (score === null || aliasScore + 0.5 < score)) score = aliasScore + 0.5
        }
        if (score !== null) hits.push({ title, score, index })
    })
    hits.sort((a, b) => a.score - b.score || a.index - b.index)
    const limited = options.limit === undefined ? hits : hits.slice(0, options.limit)
    return limited.map(hit => hit.title)
}

/** Plain Levenshtein distance; inputs are short normalized words. */
function editDistance(a: string, b: string): number {
    if (a === b) return 0
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
        const current = [i]
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1
            current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost)
        }
        previous = current
    }
    return previous[b.length]!
}

/** Typos allowed per query token: none for very short tokens. */
function typoBudget(length: number): number {
    if (length < 4) return 0
    return length < 8 ? 1 : 2
}

/**
 * "Did you mean": the title whose words come closest to a misspelled query
 * (at most 1-2 edits per query token). Null when nothing is close enough.
 */
export function suggestTitle<T extends SearchableTitle>(titles: readonly T[], query: string): T | null {
    const tokens = normalizeForSearch(query).split(' ').filter(Boolean)
    if (tokens.length === 0) return null
    let best: { title: T; distance: number } | null = null
    for (const title of titles) {
        const words = normalizeForSearch(title.title).split(' ')
        let total = 0
        const matched = tokens.every((token) => {
            let nearest = Infinity
            for (const word of words) {
                // Also compare against the word cut to the token length, so a
                // half-typed, misspelled word still lands on its title.
                nearest = Math.min(nearest, editDistance(token, word), editDistance(token, word.slice(0, token.length)))
            }
            total += nearest
            return nearest <= typoBudget(token.length)
        })
        if (matched && (best === null || total < best.distance)) best = { title, distance: total }
    }
    return best?.title ?? null
}
