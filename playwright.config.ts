import { defineConfig } from '@playwright/test'

/**
 * E2E setup (see docs/build-plan.md, phase 0 + section 8):
 * - Browser: Playwright's chromium headless shell (headless, no `channel`).
 *   Install once with `npx playwright install chromium-headless-shell`.
 * - One worker; images, fonts and media are aborted and Supabase is stubbed
 *   in tests/e2e/fixtures.ts.
 * - The app is a static `nuxi generate` build in its own build dir
 *   (.nuxt-e2e-<lane>) and output dir, served by scripts/e2e-serve.mjs on its
 *   own port. A running dev server and its .nuxt are never touched.
 *   Each parallel lane uses its own E2E_LANE (and therefore port + dirs).
 * - E2E_SKIP_BUILD=1 reuses the previous build for quick reruns.
 */
const LANE = process.env.E2E_LANE ?? 'phase0'
const PORT = Number(process.env.E2E_PORT ?? 4310)
const BASE_URL = `http://127.0.0.1:${PORT}`

/** Static build output of this lane (checked by tests/e2e/bundle.spec.ts). */
export const E2E_OUTPUT_DIR = `.output-e2e-${LANE}`

/** Fake Supabase host baked into the E2E build; every request to it is stubbed. */
export const SUPABASE_STUB_URL = 'http://supabase.e2e.test'

export default defineConfig({
    testDir: 'tests/e2e',
    outputDir: `test-results/${LANE}`,
    workers: 1,
    fullyParallel: false,
    retries: 0,
    forbidOnly: !!process.env.CI,
    reporter: [['list']],
    timeout: 30_000,
    use: {
        baseURL: BASE_URL,
        browserName: 'chromium',
        headless: true,
        serviceWorkers: 'block',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    webServer: {
        command: 'node scripts/e2e-serve.mjs',
        url: BASE_URL,
        reuseExistingServer: false,
        timeout: 600_000,
        stdout: 'pipe',
        env: {
            NUXT_BUILD_DIR: `.nuxt-e2e-${LANE}`,
            NUXT_OUTPUT_DIR: E2E_OUTPUT_DIR,
            E2E_PORT: String(PORT),
            E2E_SKIP_BUILD: process.env.E2E_SKIP_BUILD ?? '',
            LOREGEEK_DEV_PAGES: '1',
            SUPABASE_URL: SUPABASE_STUB_URL,
            SUPABASE_KEY: 'e2e-anon-key',
            NUXT_PUBLIC_APP_NAME: 'Loregeek',
            NUXT_TELEMETRY_DISABLED: '1',
        },
    },
})
