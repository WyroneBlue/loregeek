/** Director(s), main cast and episode count from TMDB credits, cached for a day. */
export default defineCachedEventHandler(async (event) => {
    const { tmdbId, type, season } = readTmdbParams(event)
    return await fetchTmdbCredits(tmdbId, type, season)
}, {
    maxAge: 60 * 60 * 24,
    getKey: (event) => {
        const query = getQuery(event)
        return `credits:${getRouterParam(event, 'tmdbId')}:${query.type === 'series' ? 'series' : 'movie'}:${Number(query.season) || 0}`
    },
})
