/**
 * Hero title rule (design note "Titelregel"):
 * - Mobile: up to 8 characters 80 px, up to 20 characters 64 px, longer 52 px; at most 3 lines, else 44 px.
 * - Desktop: up to 8 characters 120 px, longer 84 px; at most 2 lines, else 64 px.
 * - Always uppercase, line height 0.92, wrap on words only.
 *
 * Line count is an estimate from an average glyph width, so pass the real container width when known.
 */
export type HeroBreakpoint = 'mobile' | 'desktop'

export const HERO_LINE_HEIGHT = 0.92

interface HeroRule {
    tiers: ReadonlyArray<{ maxChars: number; fontSize: number }>
    longFontSize: number
    maxLines: number
    fallbackFontSize: number
    defaultContainerWidth: number
}

const RULES: Record<HeroBreakpoint, HeroRule> = {
    mobile: {
        tiers: [{ maxChars: 8, fontSize: 80 }, { maxChars: 20, fontSize: 64 }],
        longFontSize: 52,
        maxLines: 3,
        fallbackFontSize: 44,
        defaultContainerWidth: 358,
    },
    desktop: {
        tiers: [{ maxChars: 8, fontSize: 120 }],
        longFontSize: 84,
        maxLines: 2,
        fallbackFontSize: 64,
        defaultContainerWidth: 1124,
    },
}

/** Average uppercase glyph width of the condensed display face, as a fraction of the font size. */
const GLYPH_WIDTH_RATIO = 0.5

export interface HeroTitleOptions {
    containerWidth?: number
}

export interface HeroTitleStyle {
    fontSize: number
    lineHeight: number
    lines: number
}

/** Number of lines when wrapping on spaces only; an over-long word spills over extra lines. */
export function estimateLines(text: string, charsPerLine: number): number {
    const perLine = Math.max(1, Math.floor(charsPerLine))
    let lines = 0
    let current = 0
    for (const word of text.trim().split(/\s+/).filter(Boolean)) {
        if (current > 0 && current + 1 + word.length <= perLine) {
            current += 1 + word.length
            continue
        }
        lines += Math.ceil(word.length / perLine)
        current = word.length % perLine || perLine
    }
    return lines
}

function baseFontSize(length: number, rule: HeroRule): number {
    return rule.tiers.find(tier => length <= tier.maxChars)?.fontSize ?? rule.longFontSize
}

/**
 * Conservative glyph width used only to keep the longest single word inside the column.
 * It covers the wider fallback font that shows before the display face loads (font-display: swap),
 * so a word is never clipped in the hero; with the real font it costs at most a few pixels.
 */
const LONGEST_WORD_GLYPH_RATIO = 0.56

/** Largest font size at which the longest word still fits on one line. */
export function longestWordMaxSize(text: string, containerWidth: number): number {
    const longest = Math.max(0, ...text.trim().split(/\s+/).map(word => word.length))
    if (longest === 0) return Number.POSITIVE_INFINITY
    return Math.floor(containerWidth / (longest * LONGEST_WORD_GLYPH_RATIO))
}

export function heroTitleStyle(title: string, breakpoint: HeroBreakpoint, options: HeroTitleOptions = {}): HeroTitleStyle {
    const rule = RULES[breakpoint]
    const text = title.trim().toUpperCase()
    const width = options.containerWidth ?? rule.defaultContainerWidth
    const linesAt = (size: number) => estimateLines(text, width / (size * GLYPH_WIDTH_RATIO))
    const wordCap = longestWordMaxSize(text, width)
    const style = (size: number): HeroTitleStyle => {
        const fontSize = Math.min(size, wordCap)
        return { fontSize, lineHeight: HERO_LINE_HEIGHT, lines: linesAt(fontSize) }
    }
    const preferred = baseFontSize(text.length, rule)
    if (linesAt(preferred) <= rule.maxLines) return style(preferred)
    return style(rule.fallbackFontSize)
}
