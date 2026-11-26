/**
 * Watch plan reminders as Android local notifications (phase 13).
 *
 * The plan stores ISO weekdays, a wall-clock time and the IANA timezone it was
 * made in (stores/watchPlan.ts). The device may be in another zone, so the
 * reminders are concrete instants for the next REMINDER_HORIZON_DAYS days,
 * computed in the plan's zone and rescheduled on every app start and change.
 * notification_preferences.plan_reminder off = nothing; a reminder inside the
 * quiet hours is skipped (never moved to an odd hour).
 */

/** Reminders are scheduled this many days ahead (a sliding window, refreshed on each start). */
export const REMINDER_HORIZON_DAYS = 28
/** Notification ids for plan reminders: REMINDER_ID_BASE + index (cancelled as a block). */
export const REMINDER_ID_BASE = 7100
export const REMINDER_ID_MAX = REMINDER_ID_BASE + REMINDER_HORIZON_DAYS

export interface ReminderPlan {
    /** ISO weekdays, 1 = Monday ... 7 = Sunday. */
    reminderDays: readonly number[]
    /** "HH:MM", or null without reminders. */
    reminderTime: string | null
    timezone: string
}

export interface ReminderPrefs {
    plan_reminder: boolean
    /** "HH:MM" or null. */
    quiet_hours_start: string | null
    quiet_hours_end: string | null
}

function parseTime(value: string | null): { hour: number, minute: number } | null {
    const match = value ? /^(\d{1,2}):(\d{2})/.exec(value) : null
    if (!match) return null
    const hour = Number(match[1])
    const minute = Number(match[2])
    if (hour > 23 || minute > 59) return null
    return { hour, minute }
}

/** True when `time` falls in [start, end); a window may cross midnight (22:00–07:00). */
export function inQuietHours(time: string, start: string | null, end: string | null): boolean {
    const at = parseTime(time)
    const from = parseTime(start)
    const to = parseTime(end)
    if (!at || !from || !to) return false
    const minutes = at.hour * 60 + at.minute
    const a = from.hour * 60 + from.minute
    const b = to.hour * 60 + to.minute
    if (a === b) return false
    return a < b ? minutes >= a && minutes < b : minutes >= a || minutes < b
}

/** A usable IANA zone, or UTC. */
export function safeTimeZone(zone: string): string {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: zone })
        return zone
    }
    catch {
        return 'UTC'
    }
}

interface ZonedParts {
    year: number
    month: number
    day: number
    hour: number
    minute: number
    second: number
}

function zonedParts(date: Date, zone: string): ZonedParts {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    }).formatToParts(date)
    const get = (type: string) => Number(parts.find(part => part.type === type)?.value ?? 0)
    return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') }
}

/** Offset of `zone` from UTC at `date`, in ms (positive east of Greenwich). */
function zoneOffset(date: Date, zone: string): number {
    const p = zonedParts(date, zone)
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
    return asUtc - (date.getTime() - date.getMilliseconds())
}

/** The instant at which the wall clock in `zone` shows the given date and time. */
export function zonedTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, zone: string): Date {
    const guess = Date.UTC(year, month - 1, day, hour, minute)
    const first = zoneOffset(new Date(guess), zone)
    let instant = guess - first
    const second = zoneOffset(new Date(instant), zone)
    if (second !== first) instant = guess - second
    return new Date(instant)
}

/**
 * Reminder instants within REMINDER_HORIZON_DAYS days from `now`, in order.
 * Empty when the plan has no reminders, plan_reminder is off, or the time is
 * inside the quiet hours.
 */
export function reminderSchedule(plan: ReminderPlan | null, prefs: ReminderPrefs, now: Date, horizonDays: number = REMINDER_HORIZON_DAYS): Date[] {
    if (!plan || !prefs.plan_reminder || plan.reminderDays.length === 0) return []
    const time = parseTime(plan.reminderTime)
    if (!time || !plan.reminderTime) return []
    if (inQuietHours(plan.reminderTime, prefs.quiet_hours_start, prefs.quiet_hours_end)) return []

    const zone = safeTimeZone(plan.timezone)
    const days = new Set(plan.reminderDays)
    const today = zonedParts(now, zone)
    const result: Date[] = []
    for (let offset = 0; offset <= horizonDays; offset++) {
        const day = new Date(Date.UTC(today.year, today.month - 1, today.day + offset))
        const isoWeekday = day.getUTCDay() === 0 ? 7 : day.getUTCDay()
        if (!days.has(isoWeekday)) continue
        const at = zonedTimeToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), time.hour, time.minute, zone)
        if (at.getTime() > now.getTime()) result.push(at)
    }
    return result
}
