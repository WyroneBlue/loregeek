import {
    calendarDaysBetween,
    formatDateIntl,
    formatRelativeDaysIntl,
    formatTimeAgoIntl,
    splitRuntime,
} from '~/utils/format'

/**
 * Locale-aware formatting for runtimes ("2u 22m" / "2h 22m"), dates and
 * relative days. Runtime units come from i18n (common.format.*); dates and
 * relative days use Intl with the active locale.
 */
export function useFormat() {
    const { t, locale } = useI18n()

    function formatRuntime(minutes: number | null | undefined): string {
        if (minutes == null || minutes <= 0) return ''
        const { h, m } = splitRuntime(minutes)
        if (h === 0) return t('common.format.runtimeMinutes', { m })
        if (m === 0) return t('common.format.runtimeHours', { h })
        return t('common.format.runtime', { h, m })
    }

    function formatDate(value: Date | string | number, options?: Intl.DateTimeFormatOptions): string {
        return formatDateIntl(value, locale.value, options)
    }

    /** "18 december", with the year when it is not this year ("5 mei 2028"). */
    function formatReleaseDate(value: Date): string {
        const year = value.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
        return formatDate(value, { day: 'numeric', month: 'long', year })
    }

    function formatRelativeDays(value: Date | string | number, now?: Date | string | number): string {
        return formatRelativeDaysIntl(value, locale.value, now)
    }

    function formatTimeAgo(value: Date | string | number, now?: Date | string | number): string {
        return formatTimeAgoIntl(value, locale.value, now)
    }

    function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
        return new Intl.NumberFormat(locale.value, options).format(value)
    }

    return { formatRuntime, formatDate, formatReleaseDate, formatRelativeDays, formatTimeAgo, formatNumber, daysBetween: calendarDaysBetween }
}
