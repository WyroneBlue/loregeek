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
