/**
 * Collectibles: the one place that maps between the `collectibles` table
 * (snake_case columns) and the contract (shared/schemas/collectible.ts), plus
 * the rule for deleting one. Used by the public route and the admin routes.
 */
import { createError, type H3Error } from 'h3'
import type { Collectible, CollectibleNames } from '../../shared/schemas/collectible'

/** The columns of a `collectibles` row that the contract uses (no timestamps). */
export interface CollectibleRow {
    code: string
    franchise_id: number
    set_code: string
    names: CollectibleNames
    model_url: string
    model_node: string
    colour: string
    placement_mode: 'random' | 'fixed'
    placement_area: string | null
    placement_slot: string | null
    sort_order: number
    enabled: boolean
}

export const COLLECTIBLE_COLUMNS = 'code, franchise_id, set_code, names, model_url, model_node, colour, placement_mode, placement_area, placement_slot, sort_order, enabled'

/** Table row -> contract. `franchise` is the code of the row's franchise_id. */
export function collectibleFromRow(row: CollectibleRow, franchise: string): Collectible {
    return {
        code: row.code,
        franchise,
        set: row.set_code,
        names: row.names,
        model: { url: row.model_url, node: row.model_node },
        colour: row.colour,
        placement: row.placement_mode === 'fixed' && row.placement_area !== null
            ? { mode: 'fixed', area: row.placement_area, slot: row.placement_slot }
            : { mode: 'random' },
        sort_order: row.sort_order,
        enabled: row.enabled,
    }
}

/** Contract -> table row. `franchiseId` is the id of the item's franchise code. */
export function collectibleToRow(item: Collectible, franchiseId: number): CollectibleRow {
    const fixed = item.placement.mode === 'fixed' ? item.placement : null
    return {
        code: item.code,
        franchise_id: franchiseId,
        set_code: item.set,
        names: item.names,
        model_url: item.model.url,
        model_node: item.model.node,
        colour: item.colour,
        placement_mode: item.placement.mode,
        placement_area: fixed?.area ?? null,
        placement_slot: fixed?.slot ?? null,
        sort_order: item.sort_order,
        enabled: item.enabled,
    }
}

/**
 * Discoveries are stored under the collectible's code, so an item that has
 * been found is not deleted: 409, the admin disables it instead.
 */
export function collectibleDeleteConflict(code: string, discoveries: number): H3Error | null {
    if (discoveries <= 0) return null
    const message = `Collectible ${code} has been found by ${discoveries} user(s); disable it instead of deleting it`
    return createError({
        statusCode: 409,
        statusMessage: 'Collectible has discoveries',
        message,
        data: { code: 'collectible_has_discoveries', discoveries },
    })
}
