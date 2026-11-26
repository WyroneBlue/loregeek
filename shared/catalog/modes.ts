import type { CanonLevel, TitleType } from '../schemas/title'

/** simple = Kernfilms, in_depth = Hoofdverhaal, extreme = Alles. */
export const EXPERIENCE_MODES = ['simple', 'in_depth', 'extreme'] as const
export type ExperienceMode = (typeof EXPERIENCE_MODES)[number]

export interface ModeTitle {
    canon_level: CanonLevel
    type: TitleType
}

export function isInMode(title: ModeTitle, mode: ExperienceMode): boolean {
    switch (mode) {
        case 'simple':
            return title.canon_level === 'core' && title.type === 'movie'
        case 'in_depth':
            return title.canon_level === 'core' || title.canon_level === 'extended'
        case 'extreme':
            return true
    }
}

/** Filters Earth-616 titles (mcu-titles.json) to a mode, keeping the input order. */
export function titlesForMode<T extends ModeTitle>(titles: readonly T[], mode: ExperienceMode): T[] {
    return titles.filter(title => isInMode(title, mode))
}
