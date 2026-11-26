/**
 * Badge icon keys (badges.icon, data/badges-seed.json) to lucide icons, as in
 * the badge frames (dcwhr): no emoji, one line-icon set.
 */
import {
    Aperture,
    Atom,
    BookMarked,
    BookOpen,
    Box,
    Clapperboard,
    Contrast,
    Disc,
    Eye,
    GitBranch,
    Hammer,
    Hand,
    Infinity as InfinityIcon,
    Leaf,
    Network,
    Shield,
    Trophy,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export const BADGE_ICONS: Readonly<Record<string, Component>> = {
    shield: Shield,
    hammer: Hammer,
    eye: Aperture,
    web: Network,
    herb: Leaf,
    atom: Atom,
    rings: Disc,
    book: BookMarked,
    cube: Box,
    gauntlet: Hand,
    play: Clapperboard,
    watcher: Eye,
    half: Contrast,
    infinity: InfinityIcon,
    orbit: GitBranch,
    scroll: BookOpen,
    trophy: Trophy,
}

export function badgeIcon(key: string): Component {
    return BADGE_ICONS[key] ?? Clapperboard
}
