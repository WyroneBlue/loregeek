import type { WatchStatus } from './progress'
import { directPrerequisites, prerequisiteChain, type ChainOptions, type PrerequisiteIndex } from './prerequisites'

/**
 * Watch plan ("Kijkplan", l6SmiX / Q00P2 / OtqhL).
 *
 * - Scope "all" ("Alles wat nodig is") is the recursive prerequisite chain,
 *   "direct" ("Alleen de directe") only the first level; both minus watched.
 * - The schedule puts titles on the plan's days, at most `perWeek` per ISO
 *   week (Monday start), spread over the days, starting today.
 * - The plan's titles are fixed at creation: the chain minus what was watched
 *   before the plan started. Only the target, scope and creation time are
 *   stored (watch_plans has no title list).
 */

export const PLAN_SCOPES = ['all', 'direct'] as const
export type PlanScope = (typeof PLAN_SCOPES)[number]

export const PLAN_STATUSES = ['active', 'completed', 'cancelled'] as const
export type PlanStatus = (typeof PLAN_STATUSES)[number]

export const PER_WEEK_MIN = 1
export const PER_WEEK_MAX = 14
export const DEFAULT_PER_WEEK = 3
export const DEFAULT_REMINDER_TIME = '20:00'

/** ISO weekdays: 1 = Monday ... 7 = Sunday (watch_plans.reminder_days). */
export const ISO_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const

export function isPlanScope(value: unknown): value is PlanScope {
    return typeof value === 'string' && (PLAN_SCOPES as readonly string[]).includes(value)
}

export function isPlanStatus(value: unknown): value is PlanStatus {
    return typeof value === 'string' && (PLAN_STATUSES as readonly string[]).includes(value)
}

export function clampPerWeek(value: number): number {
    if (!Number.isFinite(value)) return DEFAULT_PER_WEEK
    return Math.min(PER_WEEK_MAX, Math.max(PER_WEEK_MIN, Math.round(value)))
}

/** Sorted, unique ISO weekdays; anything outside 1-7 is dropped. */
export function normalizeWeekdays(days: readonly number[]): number[] {
    return [...new Set(days.filter(day => Number.isInteger(day) && day >= 1 && day <= 7))].sort((a, b) => a - b)
}

/** "HH:MM" from a Postgres time ("20:00:00") or user input; null when invalid. */
export function normalizeReminderTime(value: string | null | undefined): string | null {
    if (!value) return null
    const match = /^(\d{1,2}):(\d{2})/.exec(value)
    if (!match) return null
    const h = Number(match[1])
    const m = Number(match[2])
    if (h > 23 || m > 59) return null
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * Default days for a tempo, spread evenly over the week: 3 -> Mon/Wed/Fri,
 * 2 -> Mon/Thu, 1 -> Mon, 7 or more -> every day.
 */
export function spreadWeekdays(perWeek: number): number[] {
    const n = Math.min(7, clampPerWeek(perWeek))
    return Array.from({ length: n }, (_, i) => 1 + Math.floor((i * 7) / n))
}

/** ISO weekday of a local date (Mon = 1 ... Sun = 7). */
export function isoWeekday(date: Date): number {
    const day = date.getDay()
    return day === 0 ? 7 : day
}

/** Local midnight of the same calendar day. */
export function startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function isSameDay(a: Date, b: Date): boolean {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** Monday of the ISO week that contains `date`. */
export function startOfIsoWeek(date: Date): Date {
    return addDays(startOfDay(date), 1 - isoWeekday(date))
}

/** The prerequisites a plan covers, in the given order, minus `watched`. The target is never included. */
export function planChain(target: string, index: PrerequisiteIndex, scope: PlanScope, options: ChainOptions = {}): string[] {
    return scope === 'direct' ? directPrerequisites(target, index, options) : prerequisiteChain(target, index, options)
}

export interface ScheduleInput {
    /** Number of titles to place. */
    count: number
    perWeek: number
    /** Plan days (ISO weekdays). Empty = spread the tempo evenly (spreadWeekdays). */
    days: readonly number[]
    /** First day that may hold a title (usually today). */
    start: Date
}

/** Days actually used for the schedule: the chosen days, or the even spread for the tempo. */
export function scheduleWeekdays(perWeek: number, days: readonly number[]): number[] {
    const chosen = normalizeWeekdays(days)
    return chosen.length > 0 ? chosen : spreadWeekdays(perWeek)
}

/**
 * The calendar day for every title, in order. Each plan day takes at most
 * ceil(perWeek / days) titles and each ISO week at most `perWeek`, so the
 * remaining part of the first week is filled first. Example: 3 per week on
 * Mon/Wed/Fri from Wednesday 25 November places 8 titles on 25, 27, 30 Nov
 * and 2, 4, 7, 9, 11 Dec.
 */
export function scheduleSlots(input: ScheduleInput): Date[] {
    const perWeek = clampPerWeek(input.perWeek)
    const days = new Set(scheduleWeekdays(perWeek, input.days))
    const perDay = Math.ceil(perWeek / days.size)
    const slots: Date[] = []
    let day = startOfDay(input.start)
    let usedThisWeek = 0
    while (slots.length < input.count) {
        const weekday = isoWeekday(day)
        if (weekday === 1) usedThisWeek = 0
        if (days.has(weekday)) {
            const take = Math.min(perDay, perWeek - usedThisWeek, input.count - slots.length)
            for (let i = 0; i < take; i++) slots.push(day)
            usedThisWeek += Math.max(0, take)
        }
        day = addDays(day, 1)
    }
    return slots
}

/** Day the last title is planned; `start` when there is nothing to plan. */
export function finishDate(input: ScheduleInput): Date {
    return scheduleSlots(input).at(-1) ?? startOfDay(input.start)
}

export interface PlanEntry {
    status: WatchStatus
    /** ISO timestamp of the last change. */
    at: string
}

export interface PlanDefinition {
    targetSlug: string
    scope: PlanScope
    /** ISO timestamp the plan was made. */
    createdAt: string
}

/**
 * The plan's titles (without the target): the chain at creation time, i.e.
 * the full chain minus titles that were already watched before the plan was
 * made. Titles watched afterwards stay in the plan (they count as done).
 */
export function planItems(
    plan: PlanDefinition,
    index: PrerequisiteIndex,
    entries: Readonly<Record<string, PlanEntry>>,
    order?: ReadonlyMap<string, number>,
): string[] {
    const created = Date.parse(plan.createdAt)
    return planChain(plan.targetSlug, index, plan.scope, { order }).filter((slug) => {
        const entry = entries[slug]
        if (entry?.status !== 'watched') return true
        return !(Date.parse(entry.at) < created)
    })
}

export interface PlanProgress {
    items: string[]
    /** items + target. */
    total: number
    /** Items done (watched or skipped) plus the target when watched. */
    done: number
    /** Next title to watch (an item, then the target); null when complete. */
    nextSlug: string | null
    /** 1-based position of nextSlug in items + target ("1 van 8"). */
    position: number
    complete: boolean
}

/**
 * Progress through a plan. An item counts as done when watched or skipped
 * (the user chose to leave it); the target only when watched. The plan is
 * complete when every item is done and the target is watched.
 */
export function planProgress(items: readonly string[], target: string, statusOf: (slug: string) => WatchStatus | undefined): PlanProgress {
    const itemDone = (slug: string) => {
        const status = statusOf(slug)
        return status === 'watched' || status === 'skipped'
    }
    const sequence = [...items, target]
    const targetWatched = statusOf(target) === 'watched'
    const doneItems = items.filter(itemDone).length
    const nextItem = items.find(slug => !itemDone(slug))
    const nextSlug = nextItem ?? (targetWatched ? null : target)
    return {
        items: [...items],
        total: sequence.length,
        done: doneItems + (targetWatched ? 1 : 0),
        nextSlug,
        position: nextSlug ? sequence.indexOf(nextSlug) + 1 : sequence.length,
        complete: nextSlug === null,
    }
}

export interface PlanScheduleInput {
    /** Plan creation day. */
    start: Date
    today: Date
    /** items + target. */
    total: number
    done: number
    perWeek: number
    days: readonly number[]
}

/**
 * The plan's slots as they stand today. On track (or ahead), the schedule
 * from the start day holds. When behind (fewer titles done than were due
 * before today), the open titles are re-planned from today.
 */
export function planSchedule(input: PlanScheduleInput): Date[] {
    const original = scheduleSlots({ count: input.total, perWeek: input.perWeek, days: input.days, start: input.start })
    const today = startOfDay(input.today)
    const dueBeforeToday = original.filter(slot => slot < today).length
    if (input.done >= dueBeforeToday) return original
    const done = Math.min(input.done, input.total)
    return [
        ...original.slice(0, done),
        ...scheduleSlots({ count: input.total - done, perWeek: input.perWeek, days: input.days, start: today }),
    ]
}

export type WeekDayState = 'none' | 'past' | 'today' | 'planned'

export interface WeekDay {
    date: Date
    /** ISO weekday (1 = Monday). */
    weekday: number
    state: WeekDayState
    /** Titles planned that day. */
    count: number
}

/**
 * PlanWeekStrip (OtqhL): Monday to Sunday of the current week with the
 * planned slots. A planned day today is "today", later ones "planned",
 * earlier ones "past"; days without a slot are "none".
 */
export function weekStrip(slots: readonly Date[], today: Date): WeekDay[] {
    const monday = startOfIsoWeek(today)
    return ISO_WEEKDAYS.map((weekday) => {
        const date = addDays(monday, weekday - 1)
        const count = slots.filter(slot => isSameDay(slot, date)).length
        let state: WeekDayState = 'none'
        if (count > 0) state = isSameDay(date, today) ? 'today' : date < startOfDay(today) ? 'past' : 'planned'
        return { date, weekday, state, count }
    })
}
