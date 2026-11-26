import { z } from 'zod'

// Zod 4 probes `new Function('')` to decide on JIT-compiled parsers. In the
// browser the Content-Security-Policy (no 'unsafe-eval', see
// shared/securityHeaders.ts) blocks that probe and reports a violation, so the
// client runs Zod without JIT. Every schema module imports this file, so the
// setting is in place before the first parse. The server keeps JIT.
if (typeof window !== 'undefined') z.config({ jitless: true })

/** Kebab-case identifier used for titles, locations and other catalogue keys. */
export const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected a kebab-case slug')

/** Snake-case code, used for badges and easter eggs. */
export const codeSchema = z.string().regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/, 'Expected a snake_case code')

export const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Expected a #RRGGBB colour')

export const isoDateSchema = z.iso.date()

export const nonEmptyString = z.string().trim().min(1)
