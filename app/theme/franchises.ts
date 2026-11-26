/**
 * Non-CSS theme tokens per franchise environment. The CSS tokens live in
 * app/assets/css/tokens.css under [data-franchise="<key>"]. Only `mcu` is
 * built; the other keys exist so the theme axis is explicit.
 */
export type FranchiseKey = 'mcu' | 'wizarding' | 'fastfurious' | 'starwars'

export interface FranchiseTheme {
    key: FranchiseKey
    /** Lucide icon key for the Explore tab. */
    iconExplore: 'orbit'
    /** Production host of this environment. */
    domain: string
}

export const DEFAULT_FRANCHISE: FranchiseKey = 'mcu'

export const FRANCHISES: Partial<Record<FranchiseKey, FranchiseTheme>> = {
    mcu: {
        key: 'mcu',
        iconExplore: 'orbit',
        domain: 'mcu.loregeek.com',
    },
}

/**
 * Resolves the franchise from a hostname by its first label
 * (mcu.loregeek.com -> mcu). Unknown hosts, localhost and IPs fall back to
 * the default franchise.
 */
export function franchiseFromHost(hostname: string): FranchiseKey {
    const sub = hostname.toLowerCase().split('.')[0]
    const match = Object.values(FRANCHISES).find(f => f?.domain.split('.')[0] === sub)
    return match?.key ?? DEFAULT_FRANCHISE
}

export function getFranchise(key: FranchiseKey): FranchiseTheme {
    return FRANCHISES[key] ?? FRANCHISES[DEFAULT_FRANCHISE]!
}
