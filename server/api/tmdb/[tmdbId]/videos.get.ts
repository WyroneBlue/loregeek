import { filterTrailerVideos } from '#shared/catalog'

/** Trailers and teasers only (no clips or featurettes), cached for a day. */
export default defineCachedEventHandler(async (event) => {
    const { tmdbId, type } = readTmdbParams(event)
    const raw = await fetchTmdbVideos(tmdbId, type)
    return { videos: filterTrailerVideos(raw) }
}, {
    maxAge: 60 * 60 * 24,
    getKey: event => `videos:${getRouterParam(event, 'tmdbId')}:${getQuery(event).type === 'series' ? 'series' : 'movie'}`,
})
