/**
 * Who may force a hidden extra into view with the URL hooks (`?watcher=1`
 * with `&watcherSpot` / `&watcherDepth`, `?stones=turn,depth,height`): only an
 * admin account. Automated test builds (LOREGEEK_DEV_PAGES=1, runtimeConfig
 * public.nativeStub; never deployed) may too, so Playwright needs no account.
 * Everyone else, local dev included, gets the normal chance. Pure, so the
 * rule is unit-tested; useForcedExtras wires in the build and the account.
 */
export interface ForceCheck {
    /** An automated test build (runtimeConfig public.nativeStub). */
    testBuild: boolean
    /** Whether the signed-in account is an admin (the server decides). */
    isAdmin: () => Promise<boolean>
}

export async function mayForceExtras(check: ForceCheck): Promise<boolean> {
    if (check.testBuild) return true
    try {
        return await check.isAdmin()
    }
    catch {
        return false
    }
}
