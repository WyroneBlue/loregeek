import { describe, expect, it } from 'vitest'
import { searchTitles, sortTitles, suggestTitle, titlesForMode } from '#shared/catalog'
import { mcuTitles, multiverseTitles } from '~/data/catalog'

const hoofdverhaal = sortTitles(titlesForMode(mcuTitles, 'in_depth'), 'release')
const simple = sortTitles(titlesForMode(mcuTitles, 'simple'), 'release')

describe('search ranking', () => {
    it('"iron" returns the three Iron Man films first in Hoofdverhaal', () => {
        const slugs = searchTitles(hoofdverhaal, 'iron').map(title => title.slug)
        expect(slugs.slice(0, 3)).toEqual(['iron-man', 'iron-man-2', 'iron-man-3'])
        expect(slugs[3]).toBe('ironheart')
    })

    it('puts an exact match before prefix matches', () => {
        expect(searchTitles(hoofdverhaal, 'iron man')[0]?.slug).toBe('iron-man')
        expect(searchTitles(hoofdverhaal, 'IRON MAN 2')[0]?.slug).toBe('iron-man-2')
    })

    it('ignores case, diacritics and punctuation', () => {
        const titles = [{ title: 'Pokémon: Café', slug: 'a' }, { title: 'Other', slug: 'b' }]
        expect(searchTitles(titles, 'POKEMON cafe').map(t => t.slug)).toEqual(['a'])
        expect(searchTitles(titles, 'pokémon').map(t => t.slug)).toEqual(['a'])
    })

    it('matches aliases but ranks real title matches higher', () => {
        const titles = [
            { title: 'Zebra', slug: 'alias-hit', aliases: ['Iron Horse'] },
            { title: 'Iron Giant', slug: 'title-hit' },
        ]
        expect(searchTitles(titles, 'iron').map(t => t.slug)).toEqual(['title-hit', 'alias-hit'])
    })

    it('keeps input (release) order for equal matches and honours the limit', () => {
        const slugs = searchTitles(hoofdverhaal, 'iron', { limit: 2 }).map(title => title.slug)
        expect(slugs).toEqual(['iron-man', 'iron-man-2'])
    })

    it('returns nothing for an empty query', () => {
        expect(searchTitles(hoofdverhaal, '   ')).toEqual([])
    })
})

describe('search and modes', () => {
    it('only searches the titles of the current mode', () => {
        const inKern = searchTitles(simple, 'wandavision')
        const inDepth = searchTitles(hoofdverhaal, 'wandavision')
        expect(inKern).toHaveLength(0)
        expect(inDepth.length).toBeGreaterThan(0)
    })

    it('finds a title outside the mode in Alles (basis of the no-result hint)', () => {
        const all = titlesForMode(mcuTitles, 'extreme')
        const outside = all.filter(title => !hoofdverhaal.some(entry => entry.slug === title.slug))
        expect(outside.length).toBeGreaterThan(0)
        const target = outside[0]!
        expect(searchTitles(hoofdverhaal, target.title)).toHaveLength(0)
        expect(searchTitles(outside, target.title)[0]?.slug).toBe(target.slug)
    })

    it('finds multiverse titles by name', () => {
        expect(searchTitles(multiverseTitles, 'wolverine').length).toBeGreaterThan(0)
    })
})

describe('did you mean', () => {
    it('suggests Deadpool & Wolverine for "wolverne"', () => {
        expect(suggestTitle(hoofdverhaal, 'wolverne')?.slug).toBe('deadpool-and-wolverine')
    })

    it('does not suggest for gibberish or very short queries', () => {
        expect(suggestTitle(hoofdverhaal, 'qzxqzxqzx')).toBeNull()
        expect(suggestTitle(hoofdverhaal, 'ab')).toBeNull()
    })
})
