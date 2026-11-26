import {
    calendarDaysBetween,
    formatDateIntl,
    formatRelativeDaysIntl,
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

    function formatRelativeDays(value: Date | string | number, now?: Date | string | number): string {
        return formatRelativeDaysIntl(value, locale.value, now)
    }

    return { formatRuntime, formatDate, formatRelativeDays, daysBetween: calendarDaysBetween }
}
