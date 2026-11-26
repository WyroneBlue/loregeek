/**
 * Zod validation for server routes. Invalid input becomes a 400 with field
 * errors: { statusCode: 400, data: { fieldErrors: { "path.to.field": ["message"] } } }.
 *
 * Named readZodBody/getZodQuery/getZodParams so they do not shadow h3's own
 * readValidatedBody/getValidatedQuery auto-imports.
 */
import { createError, getQuery, getRouterParams, readBody, type H3Error, type H3Event } from 'h3'
import type { z } from 'zod'

export type FieldErrors = Record<string, string[]>

/** Groups Zod issues by dotted field path ("_" for the root). */
export function zodFieldErrors(error: z.ZodError): FieldErrors {
    const fieldErrors: FieldErrors = {}
    for (const issue of error.issues) {
        const key = issue.path.length > 0 ? issue.path.map(String).join('.') : '_'
        ;(fieldErrors[key] ??= []).push(issue.message)
    }
    return fieldErrors
}

export function validationError(error: z.ZodError, statusMessage = 'Validation failed'): H3Error {
    return createError({
        statusCode: 400,
        statusMessage,
        message: statusMessage,
        data: { fieldErrors: zodFieldErrors(error) },
    })
}

/** Parses input or throws a 400 with field errors. */
export function parseOrThrow<T extends z.ZodType>(schema: T, input: unknown, statusMessage?: string): z.output<T> {
    const result = schema.safeParse(input)
    if (!result.success) throw validationError(result.error, statusMessage)
    return result.data
}

export async function readZodBody<T extends z.ZodType>(event: H3Event, schema: T): Promise<z.output<T>> {
    let body: unknown
    try {
        body = await readBody(event)
    } catch {
        throw createError({ statusCode: 400, statusMessage: 'Invalid JSON body', message: 'Invalid JSON body' })
    }
    return parseOrThrow(schema, body ?? {}, 'Invalid body')
}

export function getZodQuery<T extends z.ZodType>(event: H3Event, schema: T): z.output<T> {
    return parseOrThrow(schema, getQuery(event), 'Invalid query')
}

export function getZodParams<T extends z.ZodType>(event: H3Event, schema: T): z.output<T> {
    return parseOrThrow(schema, getRouterParams(event, { decode: true }), 'Invalid route parameters')
}
