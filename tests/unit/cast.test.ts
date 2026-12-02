import { describe, expect, it } from 'vitest'
import { castDetail } from '#shared/catalog'
import { parseCastMembers, parseCredits } from '~/composables/useTMDB'
import { castMembers } from '../../server/utils/tmdb'

describe('castMembers (server)', () => {
    it('keeps name, role and a valid photo path, in billing order, up to 10', () => {
        const people = Array.from({ length: 14 }, (_, i) => ({ name: `Actor ${i}`, character: `Role ${i}`, profile_path: `/p${i}.jpg` }))
        const result = castMembers(people)
        expect(result).toHaveLength(10)
        expect(result[0]).toEqual({ name: 'Actor 0', character: 'Role 0', profile_path: '/p0.jpg' })
    })

    it('drops bad paths, empty roles, nameless entries and duplicates', () => {
        const result = castMembers([
            { name: 'Tom Hiddleston', character: '', profile_path: 'https://evil.example/x.jpg' },
            { name: 'Tom Hiddleston', character: 'Loki' },
            { name: '  ', character: 'Nobody' },
            { name: 'Owen Wilson', character: 'Mobius', profile_path: '/../etc.jpg' },
            'not a person',
        ])
        expect(result).toEqual([
            { name: 'Tom Hiddleston', character: null, profile_path: null },
            { name: 'Owen Wilson', character: 'Mobius', profile_path: null },
        ])
    })
})

describe('parseCastMembers (client)', () => {
    it('builds the TMDB photo URL only from a valid path', () => {
        expect(parseCastMembers([
            { name: 'Zendaya', character: 'MJ', profile_path: '/abc_1-2.jpg' },
            { name: 'Jacob Batalon', character: 'Ned', profile_path: 'javascript:alert(1)' },
        ])).toEqual([
            { name: 'Zendaya', character: 'MJ', photo: 'https://image.tmdb.org/t/p/w185/abc_1-2.jpg' },
            { name: 'Jacob Batalon', character: 'Ned', photo: null },
        ])
    })

    it('leaves people out of an older cached response and parses them when present', () => {
        expect(parseCredits({ directors: ['Jon Watts'], cast: ['Tom Holland'], episodeCount: null })?.people).toBeUndefined()
        expect(parseCredits({ directors: [], cast: [], people: [{ name: 'Tom Holland', character: 'Peter Parker' }] })?.people)
            .toEqual([{ name: 'Tom Holland', character: 'Peter Parker', photo: null }])
    })
})

describe('castDetail', () => {
    const base = { spoilerFilterOn: true, watched: false, isHere: false, revealed: false }

    it('shows everything when watched, revealed or with the filter off', () => {
        expect(castDetail({ ...base, watched: true })).toBe('full')
        expect(castDetail({ ...base, revealed: true })).toBe('full')
        expect(castDetail({ ...base, spoilerFilterOn: false })).toBe('full')
    })

    it('hides roles on the here title and everything on later titles', () => {
        expect(castDetail({ ...base, isHere: true })).toBe('names')
        expect(castDetail(base)).toBe('hidden')
    })
})
