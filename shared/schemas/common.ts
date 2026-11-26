import { z } from 'zod'

/** Kebab-case identifier used for titles, locations and other catalogue keys. */
export const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected a kebab-case slug')

/** Snake-case code, used for badges and easter eggs. */
export const codeSchema = z.string().regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/, 'Expected a snake_case code')

export const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Expected a #RRGGBB colour')

export const isoDateSchema = z.iso.date()

export const nonEmptyString = z.string().trim().min(1)
