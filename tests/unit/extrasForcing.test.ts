/**
 * Forcing a hidden extra into view (?watcher=1, ?stones=...) is for admin
 * accounts and automated test builds only (utils/extrasForcing.ts).
 */
import { describe, expect, it, vi } from 'vitest'
import { mayForceExtras } from '~/utils/extrasForcing'

describe('mayForceExtras', () => {
    it('an admin account may force', async () => {
        expect(await mayForceExtras({ testBuild: false, isAdmin: async () => true })).toBe(true)
    })

    it('anyone else may not, local dev included', async () => {
        expect(await mayForceExtras({ testBuild: false, isAdmin: async () => false })).toBe(false)
    })

    it('a failed admin check counts as no', async () => {
        expect(await mayForceExtras({ testBuild: false, isAdmin: async () => { throw new Error('offline') } })).toBe(false)
    })

    it('an automated test build may, without asking the server', async () => {
        const isAdmin = vi.fn(async () => false)
        expect(await mayForceExtras({ testBuild: true, isAdmin })).toBe(true)
        expect(isAdmin).not.toHaveBeenCalled()
    })
})
