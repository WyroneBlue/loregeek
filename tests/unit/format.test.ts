import { describe, expect, it } from 'vitest'
import { calendarDaysBetween, formatDateIntl, formatRelativeDaysIntl, splitRuntime } from '~/utils/format'

describe('format helpers', () => {
    it('splits runtimes into hours and minutes', () => {
        expect(splitRuntime(142)).toEqual({ h: 2, m: 22 })
        expect(splitRuntime(126)).toEqual({ h: 2, m: 6 })
        expect(splitRuntime(45)).toEqual({ h: 0, m: 45 })
        expect(splitRuntime(120)).toEqual({ h: 2, m: 0 })
        expect(splitRuntime(-5)).toEqual({ h: 0, m: 0 })
    })

    it('counts calendar days, not 24h blocks', () => {
        expect(calendarDaysBetween(new Date(2026, 10, 26, 23, 30), new Date(2026, 10, 27, 0, 10))).toBe(1)
        expect(calendarDaysBetween(new Date(2026, 10, 26), new Date(2026, 10, 23))).toBe(-3)
    })

    it('formats dates and relative days per locale', () => {
        const now = new Date(2026, 10, 26, 12)
        expect(formatDateIntl(new Date(2026, 10, 24), 'nl')).toBe('24 nov')
        expect(formatRelativeDaysIntl(new Date(2026, 10, 27), 'nl', now)).toBe('morgen')
        expect(formatRelativeDaysIntl(new Date(2026, 10, 29), 'en', now)).toBe('in 3 days')
    })
})
