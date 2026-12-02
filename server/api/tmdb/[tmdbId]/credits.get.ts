/** Director(s), main cast (names, and with role and photo) and episode count from TMDB credits, cached for a day. v2: adds `people`. */
export default defineCachedEventHandler(async (event) => {
    const { tmdbId, type, season } = readTmdbParams(event)
    return await fetchTmdbCredits(tmdbId, type, season)
}, {
    maxAge: 60 * 60 * 24,
    getKey: (event) => {
        const query = getQuery(event)
        return `credits:v2:${getRouterParam(event, 'tmdbId')}:${query.type === 'series' ? 'series' : 'movie'}:${Number(query.season) || 0}`
    },
})
