/**
 * Onboarding progress on this device (`loregeek:onboarding`). The choices
 * themselves (mode, watched titles, spoiler filter) go straight into the
 * settings and progress stores, so they are saved locally from the first tap
 * and move to the account on sign-in. This only remembers the step and
 * whether the flow was finished.
 */
import { readJson, STORAGE_KEYS, writeJson, type KeyValueStorage } from './storage'

export const ONBOARDING_STEPS = 5
export type OnboardingStep = 1 | 2 | 3 | 4 | 5

export interface OnboardingState {
    v: 1
    step: OnboardingStep
    completed: boolean
}

export const INITIAL_ONBOARDING: OnboardingState = { v: 1, step: 1, completed: false }

export function clampStep(value: unknown): OnboardingStep {
    const n = typeof value === 'string' ? Number.parseInt(value, 10) : typeof value === 'number' ? Math.trunc(value) : Number.NaN
    if (!Number.isFinite(n)) return 1
    return Math.min(ONBOARDING_STEPS, Math.max(1, n)) as OnboardingStep
}

export function readOnboarding(storage: KeyValueStorage | null): OnboardingState {
    const stored = readJson<Partial<OnboardingState> | null>(storage, STORAGE_KEYS.onboarding, null)
    if (!stored || typeof stored !== 'object') return { ...INITIAL_ONBOARDING }
    return { v: 1, step: clampStep(stored.step), completed: stored.completed === true }
}

export function saveOnboardingStep(storage: KeyValueStorage | null, step: number): OnboardingState {
    const next: OnboardingState = { ...readOnboarding(storage), step: clampStep(step) }
    writeJson(storage, STORAGE_KEYS.onboarding, next)
    return next
}

export function completeOnboarding(storage: KeyValueStorage | null): OnboardingState {
    const next: OnboardingState = { v: 1, step: ONBOARDING_STEPS, completed: true }
    writeJson(storage, STORAGE_KEYS.onboarding, next)
    return next
}

/**
 * First launch: nothing stored yet (no onboarding state and no guest
 * progress). Only then does the home page send a guest to /onboarding.
 */
export function isFirstLaunch(storage: KeyValueStorage | null): boolean {
    if (!storage) return false
    try {
        return storage.getItem(STORAGE_KEYS.onboarding) === null && storage.getItem(STORAGE_KEYS.progress) === null
    }
    catch {
        return false
    }
}
