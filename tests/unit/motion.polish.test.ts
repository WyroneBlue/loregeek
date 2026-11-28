import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { sheetReleaseOutcome, SHEET_CLOSE_RATIO, SHEET_FLICK_PX_PER_MS } from '../../app/composables/useSheetDrag'
import { LIST_BULK_LIMIT, listChangeAnimates } from '../../app/composables/useListMotion'
import { sharedPosterSlug, tabOf, titleSlugOf, travelKind, viewTransitionKind } from '../../app/utils/viewTransition'

describe('sheet drag-to-dismiss release (Xqtlv)', () => {
    const height = 600

    it('closes past 25% of the height', () => {
        expect(SHEET_CLOSE_RATIO).toBe(0.25)
        expect(sheetReleaseOutcome(height * 0.3, height, 0.1)).toBe('close')
        expect(sheetReleaseOutcome(height * 0.25 + 1, height, 0)).toBe('close')
    })

    it('springs back below 25% when slower than 0.4 px/ms', () => {
        expect(sheetReleaseOutcome(height * 0.18, height, 0.2)).toBe('settle')
        expect(sheetReleaseOutcome(height * 0.25, height, SHEET_FLICK_PX_PER_MS)).toBe('settle')
        expect(sheetReleaseOutcome(-20, height, 0)).toBe('settle')
    })

    it('closes on a downward flick faster than 0.4 px/ms, even when short', () => {
        expect(sheetReleaseOutcome(30, height, 0.41)).toBe('close')
        expect(sheetReleaseOutcome(30, height, -1)).toBe('settle')
    })
})

describe('list motion bulk rule (HL78e)', () => {
    it('animates one or two rows and shows bulk changes directly', () => {
        expect(LIST_BULK_LIMIT).toBe(2)
        expect(listChangeAnimates(0)).toBe(false)
        expect(listChangeAnimates(1)).toBe(true)
        expect(listChangeAnimates(2)).toBe(true)
        expect(listChangeAnimates(3)).toBe(false)
    })
})

describe('screen transition kind (k0Y7sK, FRQTB)', () => {
    const base = { back: false, forward: false, wide: false }

    it('maps paths to their tab', () => {
        expect(tabOf('/')).toBe('home')
        expect(tabOf('/title/thor')).toBe('timeline')
        expect(tabOf('/explore/multiverse')).toBe('explore')
        expect(tabOf('/profile/badges')).toBe('profile')
        expect(tabOf('/settings')).toBeNull()
    })

    it('crossfades between tabs', () => {
        expect(viewTransitionKind({ ...base, from: '/', to: '/timeline' })).toBe('tab')
        expect(viewTransitionKind({ ...base, from: '/title/thor', to: '/profile' })).toBe('tab')
    })

    it('pushes when going deeper and pops on the way back', () => {
        expect(viewTransitionKind({ ...base, from: '/', to: '/title/thor' })).toBe('push')
        expect(viewTransitionKind({ ...base, from: '/profile', to: '/settings' })).toBe('push')
        expect(viewTransitionKind({ ...base, from: '/title/thor', to: '/timeline' })).toBe('pop')
        expect(viewTransitionKind({ ...base, from: '/title/thor', to: '/', back: true })).toBe('pop')
        expect(viewTransitionKind({ ...base, from: '/', to: '/title/thor', forward: true })).toBe('push')
    })

    it('crossfades every route change on desktop and skips query-only changes', () => {
        expect(viewTransitionKind({ ...base, wide: true, from: '/', to: '/title/thor' })).toBe('fade')
        expect(viewTransitionKind({ ...base, wide: true, from: '/title/thor', to: '/', back: true })).toBe('fade')
        expect(viewTransitionKind({ ...base, from: '/search', to: '/search/' })).toBe('none')
    })
})

describe('travel between a title and a location (tuvfg)', () => {
    const base = { back: false, forward: false, wide: false }

    it('travels from a title to its place and back, at every width', () => {
        expect(viewTransitionKind({ ...base, from: '/title/thor', to: '/location/asgard' })).toBe('travel')
        expect(viewTransitionKind({ ...base, wide: true, from: '/title/thor', to: '/location/asgard' })).toBe('travel')
        expect(viewTransitionKind({ ...base, from: '/location/asgard', to: '/title/thor', back: true })).toBe('travel-back')
        expect(viewTransitionKind({ ...base, wide: true, from: '/location/asgard', to: '/title/thor' })).toBe('travel-back')
    })

    it('does no router transition between two places (the screen plays its switch)', () => {
        expect(travelKind('/location/asgard', '/location/vormir')).toBe('none')
        expect(viewTransitionKind({ ...base, from: '/location/asgard', to: '/location/vormir' })).toBe('none')
    })

    it('falls back to the plain push or crossfade when the screen is not ready', () => {
        expect(viewTransitionKind({ ...base, travel: false, from: '/title/thor', to: '/location/asgard' })).toBe('push')
        expect(viewTransitionKind({ ...base, travel: false, wide: true, from: '/title/thor', to: '/location/asgard' })).toBe('fade')
    })

    it('keeps the normal kinds elsewhere', () => {
        expect(travelKind('/location/asgard', '/timeline')).toBeNull()
        expect(travelKind('/search', '/location/asgard')).toBeNull()
        expect(viewTransitionKind({ ...base, from: '/location/asgard', to: '/timeline' })).toBe('pop')
    })

    it('keeps the 150 ms reduced-motion exception out of the 1 ms rule', () => {
        const tokens = readFileSync(resolve(__dirname, '../../app/assets/css/tokens.css'), 'utf8')
        const reducedBlocks = tokens.split('@media (prefers-reduced-motion: reduce)')[1]!
        expect(tokens).toMatch(/--lg-dur-travel-reduced:\s*150ms/)
        expect(reducedBlocks).toMatch(/--lg-dur-travel-in:\s*1ms/)
        expect(reducedBlocks).not.toMatch(/--lg-dur-travel-reduced:\s*1ms/)
        const motion = readFileSync(resolve(__dirname, '../../app/assets/css/motion.css'), 'utf8')
        expect(motion).toMatch(/data-travel-mode="reduced"\]::view-transition-old\(root\)[^{]*\{\s*animation: lg-fade-out var\(--lg-dur-travel-reduced\) linear both;/)
    })
})

describe('poster morph between timeline and title page (sharedPosterSlug)', () => {
    it('reads the slug of a title path only', () => {
        expect(titleSlugOf('/title/iron-man')).toBe('iron-man')
        expect(titleSlugOf('/title/iron-man/')).toBe('iron-man')
        expect(titleSlugOf('/title/iron-man/recap')).toBeNull()
        expect(titleSlugOf('/timeline')).toBeNull()
    })

    it('morphs timeline -> title, title -> timeline and title -> title', () => {
        expect(sharedPosterSlug('/timeline', '/title/thor')).toBe('thor')
        expect(sharedPosterSlug('/title/thor', '/timeline')).toBe('thor')
        expect(sharedPosterSlug('/title/thor', '/title/loki')).toBe('loki')
    })

    it('keeps the plain screen transition elsewhere', () => {
        expect(sharedPosterSlug('/', '/title/thor')).toBeNull()
        expect(sharedPosterSlug('/title/thor', '/profile')).toBeNull()
        expect(sharedPosterSlug('/timeline', '/explore')).toBeNull()
    })
})
