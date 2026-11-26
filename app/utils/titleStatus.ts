import { Bookmark, Check, SkipForward } from 'lucide-vue-next'
import type { Component } from 'vue'

/** Per-user status of a title, as shown by UiStatusCheck and title rows. */
export type TitleStatus = 'open' | 'watched' | 'queued' | 'skipped'

export const TITLE_STATUSES: readonly TitleStatus[] = ['open', 'watched', 'queued', 'skipped']

/** Glyph inside the status ring; `open` has none. */
export const TITLE_STATUS_ICON: Record<TitleStatus, Component | null> = {
    open: null,
    watched: Check,
    queued: Bookmark,
    skipped: SkipForward,
}

/** i18n key of the status label. */
export const titleStatusLabelKey = (status: TitleStatus) => `components.statusCheck.${status}`
