import { buildMomentIndex, momentsFor, storySegmentMoments, type TitleMoment } from '#shared/catalog'
import { keyMoments } from '~/data/catalog'

const index = buildMomentIndex(keyMoments)

/** Curated official key-moment clips from the bundled data (shared/catalog/clips.ts). */
export function useKeyMoments() {
    return {
        /** The title's own moments, most important first. */
        forTitle: (slug: string): TitleMoment[] => momentsFor(slug, index).map(moment => ({ slug, moment })),
        /** Clips under one "Jouw verhaal" segment. */
        forSegment: (slugs: readonly string[], kind: 'missed' | 'seen'): TitleMoment[] => storySegmentMoments(slugs, kind, index),
    }
}
