/**
 * Watch plan ("Kijkplan"): one active plan per user.
 *
 * - Guest: the plan lives only on this device under `loregeek:plan`.
 * - Signed in: an attached remote reads and writes `watch_plans` (one active
 *   row per user; making a new plan cancels the old one). The active plan is
 *   cached under `loregeek:plan:<userId>`, with a `pending` flag when it could
 *   not be sent yet (offline); attachAccount() sends it.
 * - On an explicit login/sign-up the guest plan moves into the account
 *   (utils/accountSession.ts connectAccount -> attachAccount({ mergeGuest })).
 *   The most recently made plan wins, as the latest user intent.
 * - The plan completes by itself once every title and the target are watched
 *   (checkCompletion, called from plugins/progress-sync.client.ts); home then
 *   returns to normal.
 * - Reminder days and time are stored for plan_reminder notifications
 *   (delivery: phases 8 and 13).
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
    buildPrerequisiteIndex,
    clampPerWeek,
    isPlanScope,
    isPlanStatus,
    normalizeReminderTime,
    normalizeWeekdays,
    orderIndex,
    planItems,
    planProgress,
    planSchedule,
    startOfDay,
    type PlanProgress,
    type PlanScope,
    type PlanStatus,
} from '#shared/catalog'
import { contextSummaries } from '~/data/catalog'
import { getStorage, readJson, removeKey, STORAGE_KEYS, writeJson, type KeyValueStorage } from '~/utils/storage'
import { useCatalogStore } from './catalog'
import { useProgressStore } from './progress'

const prerequisiteIndex = buildPrerequisiteIndex(contextSummaries)

export interface WatchPlan {
    /** watch_plans.id; null for a guest plan or one not sent yet. */
    id: number | null
    targetSlug: string
    scope: PlanScope
    perWeek: number
    /** ISO weekdays (1 = Monday) for reminders; empty = no reminders. */
    reminderDays: number[]
    /** "HH:MM"; null without reminders. */
    reminderTime: string | null
    /** IANA timezone the reminder time is in. */
    timezone: string
    status: PlanStatus
    /** ISO timestamp; titles watched before it are not part of the plan. */
    createdAt: string
}

export type WatchPlanDraft = Pick<WatchPlan, 'targetSlug' | 'scope' | 'perWeek' | 'reminderDays' | 'reminderTime' | 'timezone'>

/** Supabase adapter; implemented in plugins/progress-sync.client.ts. */
export interface WatchPlanRemote {
    userId: string
    /** The user's active plan, or null. */
    fetchActive(): Promise<WatchPlan | null>
    /** Cancels any active plan of the user, then saves `plan` as the active one. Returns the saved plan (with id). */
    replace(plan: WatchPlan): Promise<WatchPlan>
    setStatus(id: number, status: PlanStatus): Promise<void>
}

interface StoredPlan {
    v: 1
    plan: WatchPlan | null
    /** Account cache only: the plan still has to be sent. */
    pending?: boolean
}

/** Validates a stored or fetched plan; null when it is not usable. */
export function parseWatchPlan(value: unknown): WatchPlan | null {
    if (!value || typeof value !== 'object') return null
    const raw = value as Record<string, unknown>
    if (typeof raw.targetSlug !== 'string' || !raw.targetSlug) return null
    if (!isPlanScope(raw.scope) || !isPlanStatus(raw.status)) return null
    if (typeof raw.createdAt !== 'string' || Number.isNaN(Date.parse(raw.createdAt))) return null
    return {
        id: typeof raw.id === 'number' ? raw.id : null,
        targetSlug: raw.targetSlug,
        scope: raw.scope,
        perWeek: clampPerWeek(typeof raw.perWeek === 'number' ? raw.perWeek : Number.NaN),
        reminderDays: Array.isArray(raw.reminderDays) ? normalizeWeekdays(raw.reminderDays.filter((day): day is number => typeof day === 'number')) : [],
        reminderTime: normalizeReminderTime(typeof raw.reminderTime === 'string' ? raw.reminderTime : null),
        timezone: typeof raw.timezone === 'string' && raw.timezone ? raw.timezone : 'UTC',
        status: raw.status,
        createdAt: raw.createdAt,
    }
}

export interface PlanView extends PlanProgress {
    plan: WatchPlan
    /** One date per title (items + target) as planned today. */
    slots: Date[]
    /** Day the target is planned. */
    finish: Date
}

export const useWatchPlanStore = defineStore('watchPlan', () => {
    const plan = ref<WatchPlan | null>(null)
    const pending = ref(false)
    const owner = ref<string | null>(null)
    const hydrated = ref(false)

    let storage: KeyValueStorage | null = null
    let remote: WatchPlanRemote | null = null
    /** Bumped on every local change, so a late server answer never overwrites a newer plan. */
    let revision = 0

    const storageKey = computed(() => (owner.value ? STORAGE_KEYS.accountPlan(owner.value) : STORAGE_KEYS.plan))

    function persist(): void {
        revision++
        const data: StoredPlan = { v: 1, plan: plan.value }
        if (owner.value) data.pending = pending.value
        writeJson(storage, storageKey.value, data)
    }

    function read(key: string): StoredPlan {
        const stored = readJson<StoredPlan | null>(storage, key, null)
        const parsed = parseWatchPlan(stored?.plan)
        return { v: 1, plan: parsed?.status === 'active' ? parsed : null, pending: stored?.pending === true }
    }

    function load(key: string): void {
        const stored = read(key)
        plan.value = stored.plan
        pending.value = Boolean(stored.plan && stored.pending)
    }

    /** Reads the guest plan from this device. Safe to call more than once. */
    function hydrate(target: KeyValueStorage | null = getStorage()): void {
        storage = target
        if (!owner.value) load(STORAGE_KEYS.plan)
        hydrated.value = true
    }

    async function send(next: WatchPlan): Promise<void> {
        if (!remote) return
        const current = remote
        const sent = revision
        try {
            const saved = await current.replace(next)
            if (remote !== current || revision !== sent) return
            plan.value = { ...saved, createdAt: saved.createdAt || next.createdAt }
            pending.value = false
            persist()
        }
        catch {
            // Stays pending; attachAccount() sends it next time.
        }
    }

    /** Sends a plan that is still pending (offline create); used before sign-out. */
    async function flush(): Promise<void> {
        if (pending.value && plan.value) await send(plan.value)
    }

    /** Makes `draft` the active plan (replacing any other). */
    async function create(draft: WatchPlanDraft, now: Date = new Date()): Promise<WatchPlan> {
        const next: WatchPlan = {
            id: null,
            targetSlug: draft.targetSlug,
            scope: draft.scope,
            perWeek: clampPerWeek(draft.perWeek),
            reminderDays: normalizeWeekdays(draft.reminderDays),
            reminderTime: draft.reminderDays.length > 0 ? normalizeReminderTime(draft.reminderTime) : null,
            timezone: draft.timezone || 'UTC',
            status: 'active',
            createdAt: now.toISOString(),
        }
        plan.value = next
        pending.value = Boolean(owner.value)
        persist()
        await send(next)
        return plan.value ?? next
    }

    async function finish(status: Exclude<PlanStatus, 'active'>): Promise<WatchPlan | null> {
        const current = plan.value
        if (!current) return null
        plan.value = null
        pending.value = false
        persist()
        if (remote && current.id !== null) {
            try {
                await remote.setStatus(current.id, status)
            }
            catch {
                // The row stays active on the server; the next replace() cancels it.
            }
        }
        return { ...current, status }
    }

    /** "Kijkplan stoppen". Returns the stopped plan so the caller can offer undo (restore). */
    function cancel(): Promise<WatchPlan | null> {
        return finish('cancelled')
    }

    /** Undo of cancel(): makes the same plan active again (same start date). */
    async function restore(previous: WatchPlan): Promise<void> {
        const next: WatchPlan = { ...previous, id: null, status: 'active' }
        plan.value = next
        pending.value = Boolean(owner.value)
        persist()
        await send(next)
    }

    /** The active plan with its titles, next title, position and schedule. */
    function viewAt(today: Date): PlanView | null {
        const current = plan.value
        if (!current) return null
        const catalog = useCatalogStore()
        const progress = useProgressStore()
        const order = orderIndex(catalog.titles, 'release')
        const items = planItems(current, prerequisiteIndex, progress.entries, order)
        const state = planProgress(items, current.targetSlug, progress.watchStatusOf)
        const slots = planSchedule({
            start: startOfDay(new Date(current.createdAt)),
            today,
            total: state.total,
            done: state.done,
            perWeek: current.perWeek,
            days: current.reminderDays,
        })
        return { ...state, plan: current, slots, finish: slots.at(-1) ?? startOfDay(today) }
    }

    /**
     * Marks the plan completed once all its titles and the target are
     * watched. Returns the completed plan, or null when nothing changed.
     */
    async function checkCompletion(today: Date = new Date()): Promise<WatchPlan | null> {
        const view = viewAt(today)
        if (!view?.complete) return null
        return finish('completed')
    }

    /**
     * Switches to the signed-in account: cached plan first, then the server
     * copy. With mergeGuest the guest plan moves into the account when it is
     * newer than the account's active plan; the guest copy is cleared.
     */
    async function attachAccount(next: WatchPlanRemote, options: { mergeGuest?: boolean } = {}): Promise<void> {
        const guest = options.mergeGuest ? read(STORAGE_KEYS.plan).plan : null
        remote = next
        owner.value = next.userId
        load(STORAGE_KEYS.accountPlan(next.userId))
        const cached = pending.value ? plan.value : null

        let account: WatchPlan | null = plan.value
        try {
            account = await next.fetchActive()
        }
        catch {
            // Offline: keep the cached copy.
        }
        if (remote !== next) return

        // Newest intent wins: an unsent account change or the guest plan.
        const candidates = [cached, guest].filter((entry): entry is WatchPlan => entry !== null)
        const local = candidates.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? null
        if (local && (!account || Date.parse(local.createdAt) >= Date.parse(account.createdAt))) {
            const toSend: WatchPlan = { ...local, id: null, status: 'active' }
            plan.value = toSend
            pending.value = true
            persist()
            await send(toSend)
        }
        else {
            plan.value = account
            pending.value = false
            persist()
        }
        if (options.mergeGuest) removeKey(storage, STORAGE_KEYS.plan)
    }

    /** Back to the guest plan after sign-out. */
    function detachAccount(): void {
        remote = null
        owner.value = null
        load(STORAGE_KEYS.plan)
    }

    return {
        plan,
        pending,
        owner,
        hydrated,
        hydrate,
        create,
        flush,
        cancel,
        restore,
        viewAt,
        checkCompletion,
        attachAccount,
        detachAccount,
    }
})
