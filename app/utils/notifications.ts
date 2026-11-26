/**
 * In-app notifications (papEw / n5FUbQ / qp6sb). The database stores only
 * `type` + `data` (title may be null); the text is rendered here from i18n,
 * so it follows the interface language. Pure: the translator and the name
 * lookups are passed in (unit-testable).
 *
 * Types in use: new_release, ticket_available, badge, level_up, friend,
 * plan_reminder. `quiz` exists in the schema but is not sent yet; there is no
 * friend-activity type.
 */
import { XP_PER_LEVEL, XP_VALUES, levelFromXp } from '#shared/xp'

export const NOTIFICATION_TYPES = ['new_release', 'ticket_available', 'badge', 'level_up', 'friend', 'plan_reminder', 'quiz'] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]

export interface AppNotification {
    id: number
    type: NotificationType
    data: Record<string, unknown>
    read: boolean
    createdAt: string
}

export interface NotificationRow {
    id: number
    type: string
    data: unknown
    read: boolean
    created_at: string | null
}

export function isNotificationType(value: unknown): value is NotificationType {
    return typeof value === 'string' && (NOTIFICATION_TYPES as readonly string[]).includes(value)
}

/** Drops unknown (legacy) types; `data` becomes an object. */
export function parseNotification(row: NotificationRow): AppNotification | null {
    if (!isNotificationType(row.type)) return null
    const data = row.data && typeof row.data === 'object' && !Array.isArray(row.data) ? row.data as Record<string, unknown> : {}
    return { id: row.id, type: row.type, data, read: row.read === true, createdAt: row.created_at ?? new Date(0).toISOString() }
}

/** vue-i18n's t(): named values plus an optional plural count. */
export type Translate = (key: string, values?: Record<string, unknown>, plural?: number) => string

export interface NotificationTextDeps {
    t: Translate
    /** Title name for a slug (data.slug / data.target_slug). */
    titleName(slug: string): string | null
    /** Title name for a database id (data.title_id) when there is no slug. */
    titleNameById?(id: number): string | null
    /** Translated badge name (badgeNames.<code>). */
    badgeName(code: string): string
    /** Display name or @username of another user (friend notifications). */
    personName(userId: string): string | null
    /** Current XP, for "nog 300 XP tot level 3" while the user is still on that level. */
    currentXp: number
}

const K = 'social.notifications.text'

function str(value: unknown): string | null {
    return typeof value === 'string' && value.length > 0 ? value : null
}

function num(value: unknown): number | null {
    const n = typeof value === 'string' ? Number(value) : value
    return typeof n === 'number' && Number.isFinite(n) ? n : null
}

function titleOf(data: Record<string, unknown>, deps: NotificationTextDeps): string | null {
    const slug = str(data.slug) ?? str(data.target_slug)
    if (slug) return deps.titleName(slug)
    const id = num(data.title_id)
    return id !== null ? deps.titleNameById?.(id) ?? null : null
}

/** The one line of text for a notification, in the current language. */
export function notificationText(item: AppNotification, deps: NotificationTextDeps): string {
    const { t } = deps
    const data = item.data
    switch (item.type) {
        case 'new_release': {
            const title = titleOf(data, deps)
            if (!title) return t(`${K}.newReleaseUnknown`)
            const days = num(data.days_until)
            return days !== null && days > 0 ? t(`${K}.newReleaseIn`, { title, n: days }, days) : t(`${K}.newReleaseToday`, { title })
        }
        case 'ticket_available': {
            const title = titleOf(data, deps)
            return title ? t(`${K}.tickets`, { title }) : t(`${K}.ticketsUnknown`)
        }
        case 'badge': {
            const code = str(data.badge_code)
            return code ? t(`${K}.badge`, { badge: deps.badgeName(code), xp: XP_VALUES.badge }) : t(`${K}.badgeUnknown`, { xp: XP_VALUES.badge })
        }
        case 'level_up': {
            const level = num(data.level) ?? levelFromXp(deps.currentXp)
            if (levelFromXp(deps.currentXp) === level) {
                const xp = level * XP_PER_LEVEL - deps.currentXp
                return t(`${K}.levelUpNext`, { level, xp, next: level + 1 })
            }
            return t(`${K}.levelUp`, { level })
        }
        case 'friend': {
            const userId = str(data.user_id)
            const name = (userId && deps.personName(userId)) || t(`${K}.someone`)
            return data.kind === 'accepted' ? t(`${K}.friendAccepted`, { name }) : t(`${K}.friendRequest`, { name })
        }
        case 'plan_reminder': {
            const title = titleOf(data, deps)
            return title ? t(`${K}.planReminder`, { title }) : t(`${K}.planReminderUnknown`)
        }
        case 'quiz':
            return t(`${K}.quiz`)
    }
}

/** Where tapping a notification goes. */
export function notificationTarget(item: AppNotification): string | null {
    const data = item.data
    switch (item.type) {
        case 'new_release':
        case 'ticket_available': {
            const slug = str(data.slug)
            return slug ? `/title/${slug}` : '/timeline'
        }
        case 'plan_reminder':
            return '/'
        case 'badge':
            return '/profile/badges'
        case 'level_up':
            return '/profile'
        case 'friend':
            return '/friends'
        case 'quiz':
            return '/quiz'
    }
}

/** Unread friend requests get the "Bekijk verzoek" action (papEw). */
export function isFriendRequest(item: AppNotification): boolean {
    return item.type === 'friend' && item.data.kind !== 'accepted'
}

export type NotificationGroup = 'today' | 'week' | 'earlier'

function startOfDay(date: Date): number {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** "Vandaag", "Deze week" (last 7 days) or "Eerder", by local calendar day. */
export function notificationGroup(createdAt: string, now: Date = new Date()): NotificationGroup {
    const days = Math.round((startOfDay(now) - startOfDay(new Date(createdAt))) / 86_400_000)
    if (days <= 0) return 'today'
    if (days < 7) return 'week'
    return 'earlier'
}

/**
 * Short time label: "zojuist", "10 min geleden", "3 uur geleden",
 * "Gisteren", a weekday ("ma") within a week, else a date ("24 nov").
 */
export function notificationTimeLabel(createdAt: string, now: Date, locale: string, t: Translate): string {
    const at = new Date(createdAt)
    const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000)
    const days = Math.round((startOfDay(now) - startOfDay(at)) / 86_400_000)
    if (days <= 0) {
        if (minutes < 1) return t('social.notifications.time.justNow')
        if (minutes < 60) return t('social.notifications.time.minutes', { n: minutes }, minutes)
        const hours = Math.floor(minutes / 60)
        return t('social.notifications.time.hours', { n: hours }, hours)
    }
    if (days === 1) return t('social.notifications.time.yesterday')
    if (days < 7) {
        // "ma" -> "Ma" (frame papEw); locale-aware first letter.
        const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(at)
        return weekday.charAt(0).toLocaleUpperCase(locale) + weekday.slice(1)
    }
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(at)
}
