import { z } from 'zod'
import { nonEmptyString, slugSchema } from './common'

/**
 * Official YouTube channels a key-moment clip may come from (user decision
 * 2026-12-10: global studio channels only, never fan, regional or licensed
 * channels). `authorUrl` is what YouTube oEmbed returns for the channel and is
 * what scripts/verify-clips.ts checks every clip against.
 */
export const CLIP_CHANNELS = {
    marvel: { name: 'Marvel Entertainment', authorUrl: 'https://www.youtube.com/@marvel' },
    spiderman: { name: 'Spider-Man', authorUrl: 'https://www.youtube.com/@spiderman' },
} as const

export type ClipChannel = keyof typeof CLIP_CHANNELS
export const CLIP_CHANNEL_KEYS = Object.keys(CLIP_CHANNELS) as [ClipChannel, ...ClipChannel[]]

/** Most moments one title shows, most important first. */
export const MAX_MOMENTS_PER_TITLE = 4

/** YouTube ids are 11 characters of [A-Za-z0-9_-]. */
export const youtubeKeySchema = z.string().regex(/^[\w-]{11}$/, 'Expected an 11-character YouTube id')

export const keyMomentSchema = z.strictObject({
    /** Kebab-case id, unique within its title. */
    id: slugSchema,
    /** Our own short label (Dutch, like the recap texts); never the YouTube title. */
    label: nonEmptyString,
    youtube_key: youtubeKeySchema,
    channel: z.enum(CLIP_CHANNEL_KEYS),
    /** Optional start and end second within the video. */
    start: z.number().int().nonnegative().optional(),
    end: z.number().int().positive().optional(),
}).refine(moment => moment.start === undefined || moment.end === undefined || moment.start < moment.end, {
    message: 'start must be before end',
    path: ['end'],
})

export const titleKeyMomentsSchema = z.strictObject({
    title_slug: slugSchema,
    moments: z.array(keyMomentSchema).min(1).max(MAX_MOMENTS_PER_TITLE),
})

export const keyMomentsSchema = z.array(titleKeyMomentsSchema).superRefine((entries, ctx) => {
    const titles = new Set<string>()
    entries.forEach((entry, i) => {
        if (titles.has(entry.title_slug)) {
            ctx.addIssue({ code: 'custom', message: `Duplicate title ${entry.title_slug}`, path: [i, 'title_slug'] })
        }
        titles.add(entry.title_slug)
        const ids = new Set<string>()
        entry.moments.forEach((moment, j) => {
            if (ids.has(moment.id)) ctx.addIssue({ code: 'custom', message: `Duplicate moment ${moment.id}`, path: [i, 'moments', j, 'id'] })
            ids.add(moment.id)
        })
    })
})

export type KeyMoment = z.infer<typeof keyMomentSchema>
export type TitleKeyMoments = z.infer<typeof titleKeyMomentsSchema>
