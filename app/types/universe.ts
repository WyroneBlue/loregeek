import type { PhaseLabel } from '#shared/schemas'
import type { TitleStatus } from '~/utils/titleStatus'

/** One poster in the 3D timeline (same order as the timeline list). */
export interface UniverseItem {
    slug: string
    title: string
    posterUrl: string | null
    phase: PhaseLabel | null
    status: TitleStatus
}

/**
 * One-shot camera instruction from the overlay buttons. `at` makes every
 * press a new value, so pressing Reset twice resets twice.
 */
export interface CameraCommand {
    kind: 'reset' | 'zoomIn' | 'zoomOut'
    at: number
}

/** Phase name drawn above the first poster of a phase (Fase-labels). */
export interface PhaseMarker {
    index: number
    text: string
}

/** What the 3D timeline scene shows; mirrored as data attributes for tests. */
export interface UniverseSceneState {
    layout: string
    background: string
    cards: number
}

/**
 * How The Watcher is drawn: the loaded 3D model, its primitive figure (while
 * the model loads or when it cannot), or the painted sprite.
 */
export type WatcherVariant = 'model' | 'figure' | 'sprite'

/** A box on screen in CSS pixels (viewport coordinates). */
export interface ScreenRect {
    x: number
    y: number
    width: number
    height: number
}

/** Where The Watcher is on screen (client pixels), for his HTML button. */
export interface WatcherScreen {
    x: number
    y: number
    /** Diameter of the clickable area in pixels. */
    size: number
}
