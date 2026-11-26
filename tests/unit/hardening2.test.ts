import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
    approxHoursLabel,
    badgeCopyValues,
    canShowKeyArt,
    canShowTitleBackdrop,
    isCastVisible,
    isRelatedAllowed,
    recapNoteKey,
    recapRowLevel,
    relatedTitles,
    reviewOrderSlugs,
    runtimeTotal,
    selectHereSlug,
    shouldCollapseReview,
    sortTitles,
    splitLocationTitles,
    titlesForMode,
    type RecapLevels,
    type WatchStatus,
} from '#shared/catalog'
import { badges, mcuTitles, multiverseTitles } from '~/data/catalog'
import { resetPageState } from '~/utils/passwordRecovery'
import { forgetSyncedState, planSync, titleHash, titleKeywords, type SyncedTitles } from '~/utils/spoilerGuardSync'
import { clearSignOutStorage, STORAGE_KEYS, type ListableStorage } from '~/utils/storage'
import type { SpoilerGuardTitle } from '~/plugins/native/spoilerGuard'

const LOCALES = ['nl', 'en', 'es', 'pt', 'it', 'tr', 'ar', 'zh', 'ja']
const loadLocale = (locale: string, file: string) =>
    JSON.parse(readFileSync(resolve(import.meta.dirname, `../../i18n/locales/${locale}/${file}.json`), 'utf8'))

const title = (slug: string) => {
    const found = mcuTitles.find(entry => entry.slug === slug)
    if (!found) throw new Error(`missing ${slug}`)
    return found
}

const statusFrom = (watched: readonly string[]) => (slug: string): WatchStatus | undefined => (watched.includes(slug) ? 'watched' : undefined)

class MemoryStorage implements ListableStorage {
    private map = new Map<string, string>()
    get length() {
        return this.map.size
    }

    key(index: number) {
        return [...this.map.keys()][index] ?? null
    }

    getItem(key: string) {
        return this.map.get(key) ?? null
    }

    setItem(key: string, value: string) {
        this.map.set(key, value)
    }

    removeItem(key: string) {
        this.map.delete(key)
    }
}

describe('SpoilerGuard words follow the cast rule (review MUST 2)', () => {
    it('Endgame for a Phase 1 viewer: the words name Spider-Man, and the cast rule covers them', () => {
        const words = titleKeywords(title('avengers-endgame'))
        expect(words).toContain('Spider-Man')
        expect(words).toContain('Peter Parker')
        // Not watched, not next up, not revealed, filter on: covered (sheet renders UiSpoilerCover).
        expect(isCastVisible({ spoilerFilterOn: true, watched: false, isHere: false, revealed: false })).toBe(false)
    })

    it('Deadpool & Wolverine and Multiverse of Madness carry the reported spoiler words', () => {
        expect(titleKeywords(title('deadpool-and-wolverine')).join(' ')).toMatch(/Elektra|Blade|Gambit|X-23/)
        expect(titleKeywords(title('doctor-strange-in-the-multiverse-of-madness'))).toContain('Illuminati')
    })
})

describe('recap row and note (review SHOULD 9)', () => {
    const text = (slug: string) => ({ slug, summary: 'recap', watched: false })
    const levels = (over: Partial<RecapLevels>): RecapLevels => ({ for_me: [], detailed: [], missed: [], ...over })

    it('without a jump-in the row shows only when "Voor mij" has text; no fallback to "Gedetailleerd"', () => {
        expect(recapRowLevel(levels({ detailed: [text('thor')] }), 'for_me')).toBeNull()
        expect(recapRowLevel(levels({ for_me: [{ ...text('thor'), watched: true }] }), 'for_me')).toBe('for_me')
    })

    it('with a jump-in the row keeps "Alleen gemist"', () => {
        expect(recapRowLevel(levels({ missed: [text('thor')], detailed: [text('thor')] }), 'missed')).toBe('missed')
        expect(recapRowLevel(levels({ detailed: [text('thor')] }), 'missed')).toBeNull()
    })

    it('"Bevat alleen titels die je al hebt gezien" only on "Voor mij"', () => {
        expect(recapNoteKey('for_me', 2)).toBe('noteForMe')
        expect(recapNoteKey('detailed', 3)).toBe('noteUnwatched')
        expect(recapNoteKey('missed', 1)).toBe('noteUnwatched')
        expect(recapNoteKey('detailed', 0)).toBeNull()
        expect(loadLocale('nl', 'title').recap.noteUnwatched).toBe('Bevat ook titels die je nog niet zag.')
        expect(loadLocale('en', 'title').recap.noteUnwatched).toBe('Also includes titles you haven\'t watched yet.')
    })
})

describe('location panel "Hier ben je" (review SHOULD 10)', () => {
    const inDepth = sortTitles(titlesForMode(mcuTitles, 'in_depth'), 'release')

    it('without a jump-in the next-up title is visible, not counted in "+N latere titels"', () => {
        const places = [title('iron-man'), title('the-incredible-hulk'), title('iron-man-2')]
        const statusOf = statusFrom(['iron-man'])
        const hereSlug = selectHereSlug(inDepth, statusOf, null)
        expect(hereSlug).toBe('the-incredible-hulk')
        const viewer = { watched: new Set(['iron-man']), spoilerFilterOn: true }
        // The old code passed the raw anchor (null without a jump-in): Hulk was hidden.
        expect(splitLocationTitles(places, { ...viewer, hereSlug: null }).hidden).toBe(2)
        const split = splitLocationTitles(places, { ...viewer, hereSlug })
        expect(split.visible.map(entry => entry.slug)).toEqual(['iron-man', 'the-incredible-hulk'])
        expect(split.hidden).toBe(1)
    })
})

describe('review collapse outside the mode (review SHOULD 10)', () => {
    const all = [...mcuTitles, ...multiverseTitles]
    const simple = titlesForMode(mcuTitles, 'simple')

    it('a multiverse title falls back to the full order and collapses while later titles are open', () => {
        const multiverse = multiverseTitles.find(entry => entry.release_status === 'released')!
        const order = reviewOrderSlugs(multiverse.slug, simple, all)
        expect(order).toContain(multiverse.slug)
        const review = { title_slug: multiverse.slug, contains_spoilers: true }
        // Old behaviour: the mode order lacks the title (position -1), so it never collapsed.
        const modeOnly = sortTitles(simple, 'release').filter(entry => entry.release_status === 'released').map(entry => entry.slug)
        expect(shouldCollapseReview(review, { watched: new Set([multiverse.slug]), orderedSlugs: modeOnly })).toBe(false)
        expect(shouldCollapseReview(review, { watched: new Set([multiverse.slug]), orderedSlugs: order })).toBe(true)
        // Everything watched: no collapse.
        expect(shouldCollapseReview(review, { watched: new Set(order), orderedSlugs: order })).toBe(false)
    })

    it('a title outside the mode (not multiverse) also uses the full order', () => {
        const outside = mcuTitles.find(entry => entry.release_status === 'released' && !simple.some(other => other.slug === entry.slug))!
        expect(reviewOrderSlugs(outside.slug, simple, all)).toContain(outside.slug)
        // In the mode: the mode order, released titles only.
        const order = reviewOrderSlugs('iron-man', simple, all)
        expect(order).toEqual(sortTitles(simple, 'release').filter(entry => entry.release_status === 'released').map(entry => entry.slug))
    })
})

describe('badge copy from the rule (review SHOULD 11)', () => {
    const rule = (code: string) => badges.find(badge => badge.code === code)!.rule

    it('total / part come from the rule', () => {
        expect(badgeCopyValues(rule('caps_shield'))).toEqual({ total: 6, part: 6 })
        expect(badgeCopyValues(rule('mjolnir')).total).toBe(4)
        expect(badgeCopyValues(rule('half_way'))).toEqual({ total: 61, part: 31 })
        expect(badgeCopyValues(rule('lore_master')).total).toBe(20)
        expect(badgeCopyValues(rule('multiverse')).total).toBe(3)
        // An admin rule change changes the copy.
        expect(badgeCopyValues({ type: 'watch_all', slugs: ['thor', 'thor-the-dark-world', 'thor-ragnarok'] })).toEqual({ total: 3, part: 3 })
    })

    it('no locale hardcodes a badge count; placeholders are {total} / {part}', () => {
        const counted = ['caps_shield', 'mjolnir', 'eye_of_agamotto', 'web_shooters', 'heart_shaped_herb', 'pym_particles', 'darkhold', 'tesseract', 'infinity_gauntlet', 'half_way', 'infinity_saga', 'multiverse', 'lore_master', 'completionist']
        for (const locale of LOCALES) {
            const messages = loadLocale(locale, 'profile').badges
            for (const section of ['howTo', 'done'] as const) {
                for (const code of counted) {
                    const text: string = messages[section][code]
                    expect(text, `${locale} ${section}.${code}`).toContain('{total}')
                    // Only "Fase 1" / "Earth-616" may still carry digits.
                    const stripped = text.replace(/\{\w+\}/g, '').replace(/616|1/g, '')
                    expect(stripped, `${locale} ${section}.${code}`).not.toMatch(/\d/)
                }
                expect(messages[section].half_way, `${locale} ${section}.half_way`).toContain('{part}')
            }
        }
    })

    it('"badge + {xp} XP" on the extras page in every locale', () => {
        for (const locale of LOCALES) expect(loadLocale(locale, 'explore').extras.watcherFound, locale).toContain('{xp} XP')
        expect(badges.find(badge => badge.rule.type === 'easter_egg' && badge.rule.code === 'the_watcher')?.xp).toBe(200)
    })
})

describe('copy fixes (review SMALL)', () => {
    it('badges guest bar matches its "Account maken" button', () => {
        expect(loadLocale('nl', 'profile').badges.guestBody).toMatch(/^Maak een account om je badges te bewaren/)
        expect(loadLocale('en', 'profile').badges.guestBody).toMatch(/^Create an account/)
    })

    it('reminder says "Volgende:" and privacy uses the setting name', () => {
        expect(loadLocale('nl', 'phone').reminder.body).toBe('Volgende: {title}')
        for (const locale of LOCALES) {
            const profile = loadLocale(locale, 'profile')
            const name: string = profile.settings.hideSummaries
            for (const key of ['account', 'device']) {
                const body: string = profile.legal.privacy.sections[key].body
                expect(body, `${locale} ${key}`).toContain(name)
            }
        }
        expect(loadLocale('nl', 'profile').legal.privacy.sections.device.body).not.toMatch(/spoilerfilter/i)
    })

    it('hours are always approximate ("± N")', () => {
        expect(approxHoursLabel(runtimeTotal([title('thor')]))).toMatch(/^± \d+$/)
    })
})

describe('"Zelfde personages" with the spoiler filter (review SMALL)', () => {
    const viewer = { spoilerFilterOn: true, watched: new Set(['iron-man']), hereSlug: 'the-incredible-hulk' }

    it('never names a later unwatched title (a character return)', () => {
        const thor = title('thor')
        const related = relatedTitles(thor, mcuTitles, 4, viewer)
        for (const entry of related) {
            const allowed = viewer.watched.has(entry.slug) || entry.slug === viewer.hereSlug || entry.release_date < thor.release_date
            expect(allowed, entry.slug).toBe(true)
        }
        expect(related.map(entry => entry.slug)).not.toContain('thor-the-dark-world')
        // Filter off: later titles are back.
        expect(relatedTitles(thor, mcuTitles, 4, { ...viewer, spoilerFilterOn: false }).map(entry => entry.slug)).toContain('thor-the-dark-world')
    })

    it('watched and next-up titles stay, even when later', () => {
        const thor = title('thor')
        expect(isRelatedAllowed(title('thor-the-dark-world'), thor, { ...viewer, watched: new Set(['thor-the-dark-world']) })).toBe(true)
        expect(isRelatedAllowed(title('thor-the-dark-world'), thor, { ...viewer, hereSlug: 'thor-the-dark-world' })).toBe(true)
        expect(isRelatedAllowed(title('iron-man-2'), thor, viewer)).toBe(true)
    })
})

describe('release-day backdrop on the title page (review SMALL)', () => {
    const doomsday = title('avengers-doomsday')
    const releaseDay = new Date(2026, 11, 18)

    it('follows canShowKeyArt on the release day only', () => {
        const phase1Here = title('the-incredible-hulk')
        expect(canShowKeyArt(doomsday, phase1Here)).toBe(false)
        expect(canShowTitleBackdrop(doomsday, phase1Here, releaseDay)).toBe(false)
        expect(canShowTitleBackdrop(doomsday, null, releaseDay)).toBe(true)
        expect(canShowTitleBackdrop(doomsday, phase1Here, new Date(2026, 11, 19))).toBe(true)
        expect(canShowTitleBackdrop(title('thor'), phase1Here, releaseDay)).toBe(true)
    })
})

describe('reset password needs a recovery event (review SMALL)', () => {
    it('shows the form only after PASSWORD_RECOVERY with a session', () => {
        expect(resetPageState({ urlError: false, recovery: true, signedIn: true })).toBe('ready')
        expect(resetPageState({ urlError: false, recovery: false, signedIn: true })).toBe('no-link')
        expect(resetPageState({ urlError: false, recovery: true, signedIn: false })).toBe('no-link')
        expect(resetPageState({ urlError: true, recovery: true, signedIn: true })).toBe('expired')
    })
})

describe('sign-out leftovers (review SMALL)', () => {
    const USER = '7f3c1b8e-1111-2222-3333-444455556666'

    it('clears the per-account keys and the pending e-mail in sessionStorage', () => {
        const local = new MemoryStorage()
        const session = new MemoryStorage()
        local.setItem(STORAGE_KEYS.accountProgress(USER), '{}')
        local.setItem(STORAGE_KEYS.locale, '"nl"')
        session.setItem(STORAGE_KEYS.pendingEmail, 'sam@example.com')
        const removed = clearSignOutStorage(local, session, USER)
        expect(removed.sort()).toEqual([STORAGE_KEYS.accountProgress(USER), STORAGE_KEYS.pendingEmail].sort())
        expect(session.getItem(STORAGE_KEYS.pendingEmail)).toBeNull()
        expect(local.getItem(STORAGE_KEYS.locale)).toBe('"nl"')
        expect(clearSignOutStorage(null, null, USER)).toEqual([])
    })

    it('forgets the account\'s watched states in the SpoilerGuard record, but can still remove titles', () => {
        const guardTitle = (id: string, watched: boolean): SpoilerGuardTitle => ({
            id,
            name: id,
            type: 'movie',
            keywords: [id],
            disabledKeywords: [],
            releaseAt: 0,
            expiresAt: 1,
            watched,
            watchedAt: watched ? 1 : null,
            deepLink: `loregeek://title/${id}`,
        })
        const synced: SyncedTitles = {
            'avengers-doomsday': { hash: titleHash(guardTitle('avengers-doomsday', true)), watched: true },
            'old-title': { hash: titleHash(guardTitle('old-title', false)), watched: false },
        }
        const forgotten = forgetSyncedState(synced)
        expect(forgotten).toEqual({ 'avengers-doomsday': { hash: '', watched: false }, 'old-title': { hash: '', watched: false } })
        expect(JSON.stringify(forgotten)).not.toContain('true')
        // Next person: Doomsday is re-sent with their state, the title they do not want is removed.
        const ops = planSync(new Map([['avengers-doomsday', guardTitle('avengers-doomsday', false)]]), forgotten)
        expect(ops.upserts.map(entry => entry.id)).toEqual(['avengers-doomsday'])
        expect(ops.removes).toEqual(['old-title'])
        expect(forgetSyncedState({})).toEqual({})
    })
})
