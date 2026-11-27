/** Shown under Settings > About. Bump together with the store listing. */
export const APP_VERSION = '1.0.0'

/** TMDB attribution link (required next to the notice, see themoviedb.org/api-terms-of-use). */
export const TMDB_URL = 'https://www.themoviedb.org/'

/**
 * CC BY 4.0 attribution for The Watcher's 3D model (public/models/watcher/CREDITS.txt),
 * shown under Settings > About. Names and links follow the live Sketchfab page.
 */
export const WATCHER_MODEL_CREDIT = {
    model: { label: 'Watcher(Textured)(Rigged)', href: 'https://sketchfab.com/3d-models/watchertexturedrigged-5c923cf9f5c64190abe79941bfa41c0d' },
    author: { label: '3D MODELS (@3dworldz)', href: 'https://sketchfab.com/3dworldz' },
    license: { label: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/' },
} as const
