/**
 * Desktop chrome of the 3D screens, variant A (Rwxnh, zUSUN, n6XCJ3): one
 * style for every floating toolbar, its buttons, the camera rail and the
 * steps of the bottom island. Shared by the 3D timeline and the location
 * screens, so both look and behave the same.
 */

/** A floating toolbar (top start, top end, the camera rail). */
export const SCENE_TOOLBAR = 'pointer-events-auto absolute flex items-center gap-1 rounded-card border border-border bg-bg-raised p-1 shadow-raised'

/** A labelled button in a floating toolbar. */
export const SCENE_TOOLBAR_BUTTON = 'inline-flex h-11 shrink-0 items-center gap-2 rounded-control-inner px-3 text-sm font-semibold text-fg transition-colors duration-150 hover:bg-surface'

/** An icon button in the camera rail. */
export const SCENE_RAIL_BUTTON = 'inline-flex size-11 items-center justify-center rounded-control-inner text-fg transition-colors duration-150 hover:bg-surface disabled:pointer-events-none disabled:opacity-40'

/** Previous / next in the bottom island (hidden, not removed, at either end so the row keeps its layout). */
export const SCENE_DOCK_STEP = 'flex h-12 items-center gap-2 rounded-control-inner px-1.5 text-fg-2 transition-colors duration-150 hover:bg-surface-hover hover:text-fg disabled:invisible'

/** Top offset of the floating toolbars (below the top navigation). */
export const SCENE_TOP = 'top-[calc(var(--lg-nav-height)+1rem)]'

/** Top offset of the floating panels and popovers (below the toolbars). */
export const SCENE_PANEL_TOP = 'top-[calc(var(--lg-nav-height)+5rem)]'
