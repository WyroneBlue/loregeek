import { describe, expect, it } from 'vitest'
import { clampStep, completeOnboarding, isFirstLaunch, readOnboarding, saveOnboardingStep } from '~/utils/onboarding'
import { STORAGE_KEYS, type KeyValueStorage } from '~/utils/storage'

class MemoryStorage implements KeyValueStorage {
    data = new Map<string, string>()
    getItem(key: string) {
        return this.data.get(key) ?? null
    }

    setItem(key: string, value: string) {
        this.data.set(key, value)
    }

    removeItem(key: string) {
        this.data.delete(key)
    }
}

describe('onboarding step state', () => {
    it('starts at step 1, not completed', () => {
        expect(readOnboarding(new MemoryStorage())).toEqual({ v: 1, step: 1, completed: false })
        expect(readOnboarding(null)).toEqual({ v: 1, step: 1, completed: false })
    })

    it('remembers the step on this device', () => {
        const storage = new MemoryStorage()
        saveOnboardingStep(storage, 3)
        expect(readOnboarding(storage)).toEqual({ v: 1, step: 3, completed: false })
        saveOnboardingStep(storage, 4)
        expect(readOnboarding(storage).step).toBe(4)
    })

    it('clamps steps from the URL or storage to 1..5', () => {
        expect(clampStep('4')).toBe(4)
        expect(clampStep('9')).toBe(5)
        expect(clampStep(0)).toBe(1)
        expect(clampStep('abc')).toBe(1)
        expect(clampStep(undefined)).toBe(1)
        const storage = new MemoryStorage()
        storage.setItem(STORAGE_KEYS.onboarding, JSON.stringify({ step: 42, completed: 'yes' }))
        expect(readOnboarding(storage)).toEqual({ v: 1, step: 5, completed: false })
    })

    it('completes ("Later" or the account step)', () => {
        const storage = new MemoryStorage()
        saveOnboardingStep(storage, 5)
        completeOnboarding(storage)
        expect(readOnboarding(storage)).toEqual({ v: 1, step: 5, completed: true })
        // Saving a step afterwards keeps it completed.
        saveOnboardingStep(storage, 2)
        expect(readOnboarding(storage).completed).toBe(true)
    })

    it('first launch only when nothing is stored yet', () => {
        const storage = new MemoryStorage()
        expect(isFirstLaunch(storage)).toBe(true)
        storage.setItem(STORAGE_KEYS.progress, JSON.stringify({ v: 1, entries: {} }))
        expect(isFirstLaunch(storage)).toBe(false)
        const other = new MemoryStorage()
        saveOnboardingStep(other, 2)
        expect(isFirstLaunch(other)).toBe(false)
        expect(isFirstLaunch(null)).toBe(false)
    })
})
