import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { BASE_SECURITY_HEADERS } from './shared/securityHeaders'
import { catalogLocalizedPlugin } from './scripts/lib/catalogLocalizedPlugin'

// E2E builds (see playwright.config.ts) use their own build and output dirs so
// a running dev server and its .nuxt are never touched.
const e2eBuildDir = process.env.NUXT_BUILD_DIR
const e2eOutputDir = process.env.NUXT_OUTPUT_DIR
// /dev/* pages (component gallery) exist only in dev and E2E builds.
const enableDevPages = process.env.LOREGEEK_DEV_PAGES === '1'

const devLocales = enableDevPages || process.env.NODE_ENV !== 'production'

// Per-feature locale files: i18n/locales/<code>/<feature>.json.
const FEATURE_LOCALE_FILES = [
    'common', 'nav', 'components', 'home', 'auth', 'onboarding', 'timeline',
    'social', 'profile', 'title', 'quiz', 'explore', 'search', 'plan', 'share',
    'phone',
]
// admin and dev are internal (staff-only) and stay English: only en and nl ship
// them; every other locale resolves those namespaces through fallbackLocale 'en'.
const INTERNAL_LOCALE_FILES = ['admin']
const featureFiles = (code: string, dev: boolean, internal = false) =>
    [
        ...FEATURE_LOCALE_FILES,
        ...(internal ? INTERNAL_LOCALE_FILES : []),
        ...(internal && dev ? ['dev'] : []),
    ].map(f => `${code}/${f}.json`)

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
    // Agent worktrees, design assets and test output live inside the repo; never watch them
    // (watching them exhausts file handles and crashes the dev server with EMFILE).
    ignore: ['.claude/**', 'design/**', 'test-results/**', 'playwright-report/**', '.output*/**', '.nuxt-*/**', 'android/**'],
    compatibilityDate: '2025-07-15',
    devtools: { enabled: true },

    ...(e2eBuildDir ? { buildDir: e2eBuildDir } : {}),

    modules: [
        // Strip /dev/* routes from production builds.
        (_options, nuxt) => {
            nuxt.hook('pages:extend', (pages) => {
                if (nuxt.options.dev || enableDevPages) return
                for (let i = pages.length - 1; i >= 0; i--) {
                    if (pages[i]!.path.startsWith('/dev')) pages.splice(i, 1)
                }
            })
        },
        '@nuxt/eslint',
        '@pinia/nuxt',
        '@nuxtjs/supabase',
        '@tresjs/nuxt',
        '@vite-pwa/nuxt',
        '@nuxtjs/i18n',
    ],

    i18n: {
        langDir: 'locales',
        locales: [
            { code: 'en', name: 'English', files: featureFiles('en', devLocales, true) },
            { code: 'nl', name: 'Nederlands', files: featureFiles('nl', devLocales, true) },
            { code: 'es', name: 'Español', files: featureFiles('es', false) },
            { code: 'pt', name: 'Português', files: featureFiles('pt', false) },
            { code: 'it', name: 'Italiano', files: featureFiles('it', false) },
            { code: 'tr', name: 'Türkçe', files: featureFiles('tr', false) },
            { code: 'ar', name: 'العربية', dir: 'rtl', files: featureFiles('ar', false) },
            { code: 'zh', name: '中文', files: featureFiles('zh', false) },
            { code: 'ja', name: '日本語', files: featureFiles('ja', false) },
        ],
        defaultLocale: 'en',
        strategy: 'no_prefix',
        // The active locale is owned by `settings.language` (persisted in
        // localStorage) and applied via plugins/i18n-sync.client.ts. Leaving
        // browser detection on adds a second source of truth (the ck_locale
        // cookie) that overrides the stored preference on a fresh load, so the
        // app boots in the cookie's locale instead of the user's choice.
        detectBrowserLanguage: false,
        vueI18n: 'i18n.config.ts',
    },

    css: [
        '@fontsource-variable/inter',
        '@fontsource-variable/big-shoulders',
        '~/assets/css/main.css',
    ],

    runtimeConfig: {
        // TMDB: prefer the v4 read access token (sent as a Bearer header); the
        // v3 api_key (query parameter) is the fallback.
        tmdbReadToken: process.env.TMDB_READ_TOKEN,
        tmdbApiKey: process.env.TMDB_API_KEY,
        anthropicApiKey: process.env.ANTHROPIC_API_KEY,
        // Paid AI calls per user per 24 hours (server/utils/aiQuota.ts); override with NUXT_AI_DAILY_QUOTA.
        aiDailyQuota: 20,
        // "Jouw verhaal" (AI recaps) on/off, independent of review moderation; override with NUXT_AI_RECAPS_ENABLED=false.
        aiRecapsEnabled: true,
        // Extra CORS origin for /api/* besides the Capacitor origins, e.g.
        // https://mcu.loregeek.com (server/utils/cors.ts); override with NUXT_WEB_ORIGIN.
        webOrigin: process.env.NUXT_WEB_ORIGIN || '',
        supabase: {
            serviceKey: process.env.SUPABASE_SERVICE_KEY
        },
        public: {
            appName: 'Loregeek',
            // Absolute API origin for the static native build; empty means same origin.
            apiBase: process.env.NUXT_PUBLIC_API_BASE || '',
            // E2E/dev builds only: honour window.__LOREGEEK_NATIVE_STUB__ (app/plugins/native/platform.ts).
            nativeStub: enableDevPages,
            supabase: {
                url: process.env.SUPABASE_URL,
                key: process.env.SUPABASE_KEY
            }
        }
    },

    app: {
        head: {
            htmlAttrs: { 'data-franchise': 'mcu' },
            link: [
                { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
                { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
                { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
            ],
        },
    },

    ssr: false,

    supabase: {
        redirect: false,
        redirectOptions: {
            login: '/login',
            callback: '/confirm',
            exclude: ['/*'],
        }
    },

    pwa: {
        // Also active in E2E builds so the offline test can use the service worker
        // (Playwright blocks service workers by default, see playwright.config.ts).
        registerType: 'autoUpdate',
        manifest: {
            id: '/',
            name: 'Loregeek',
            short_name: 'Loregeek',
            description: 'Watch the MCU in the right order, without spoilers.',
            theme_color: '#070A12',
            background_color: '#070A12',
            display: 'standalone',
            orientation: 'any',
            start_url: '/',
            scope: '/',
            icons: [
                { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
                { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
                { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
                { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
        },
        workbox: {
            navigateFallback: '/',
            // Never answer API calls (or the auth callback) with the app shell.
            navigateFallbackDenylist: [/^\/api\//],
            globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2}'],
            cleanupOutdatedCaches: true,
            runtimeCaching: [
                {
                    // Posters through our same-origin proxy (and TMDB images used directly).
                    urlPattern: ({ url }: { url: URL }) => url.pathname.startsWith('/api/poster/') || url.hostname === 'image.tmdb.org',
                    handler: 'CacheFirst',
                    options: {
                        cacheName: 'loregeek-posters',
                        expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
                        cacheableResponse: { statuses: [0, 200] },
                    },
                },
                {
                    // Self-hosted fonts (also precached; this covers any not in the manifest).
                    urlPattern: ({ url }: { url: URL }) => url.pathname.endsWith('.woff2'),
                    handler: 'CacheFirst',
                    options: {
                        cacheName: 'loregeek-fonts',
                        expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
                        cacheableResponse: { statuses: [0, 200] },
                    },
                },
            ],
        },
    },

    ...(e2eOutputDir ? { nitro: { output: { dir: e2eOutputDir } } } : {}),

    // Web deploy only: base security headers on every response (the Vercel
    // preset turns these into CDN headers, so static files get them too). The
    // CSP is added per HTML document in server/plugins/security-headers.ts.
    // The static Capacitor build ignores route rules.
    routeRules: {
        '/**': { headers: { ...BASE_SECURITY_HEADERS } },
    },

    vite: {
        // Keep the E2E build's Vite cache apart from the dev server's.
        ...(e2eBuildDir ? { cacheDir: `node_modules/.cache/vite-${e2eBuildDir.replace(/^\./, '')}` } : {}),
        server: {
            watch: { ignored: ['**/.claude/**', '**/design/**', '**/android/**', '**/test-results/**', '**/.output*/**', '**/.nuxt-*/**'] },
        },
        plugins: [
            tailwindcss(),
            tsconfigPaths(),
            // Per-language posters and synopses out of the entry bundle, loaded lazily per locale.
            catalogLocalizedPlugin(),
        ]
    },

    tres: {
        // The Tres devtools read back GPU pixels every frame (GPU stall warnings); opt in when needed.
        devtools: process.env.TRES_DEVTOOLS === '1',
    }
})