import { z } from 'zod'
import { nonEmptyString, slugSchema } from './common'

export const ticketProviderSchema = z.strictObject({
    code: slugSchema,
    name: nonEmptyString,
    base_url: z.url(),
    country_codes: z.array(z.string().regex(/^[A-Z]{2}$/)).min(1),
})
export const ticketProvidersSchema = z.array(ticketProviderSchema)

export type TicketProvider = z.infer<typeof ticketProviderSchema>
