export interface SearchableTitle {
    title: string
    slug: string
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
        const score = rank(normalizeForSearch(title.title), normalizedQuery)
        if (score !== null) hits.push({ title, score, index })
    })
    hits.sort((a, b) => a.score - b.score || a.index - b.index)
    const limited = options.limit === undefined ? hits : hits.slice(0, options.limit)
    return limited.map(hit => hit.title)
}
