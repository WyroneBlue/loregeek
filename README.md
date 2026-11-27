# Loregeek

Loregeek (formerly Canon Keeper) helps you watch the MCU in the right order without spoilers. It runs as a web app (Vercel, `mcu.loregeek.com`) and as an Android app (Capacitor, app id `com.loregeek.mcu`).

## Stack

- Nuxt 4 (SPA, `ssr: false`), Vue 3, TypeScript, Tailwind 4, Pinia
- Supabase (Postgres + RLS + Auth)
- `@nuxtjs/i18n` (en/nl, plus es/pt/it/tr/ar/zh/ja)
- TresJS / three.js (lazy-loaded 3D views)
- `@vite-pwa/nuxt` (PWA)
- Capacitor 7 (Android: SpoilerGuard plugin, home-screen widget, local notifications)
- Zod, Anthropic SDK (review moderation and recap drafts, server only), TMDB (server proxy)
- Vitest, Playwright (+ axe)

## Setup

```bash
npm install
cp env.example .env   # then fill in the values
npm run dev
```

Keys read by `nuxt.config.ts` (`runtimeConfig`):

| Key | Use |
|---|---|
| `SUPABASE_URL` | Supabase project URL (public) |
| `SUPABASE_KEY` | Supabase anon key (public) |
| `SUPABASE_SERVICE_KEY` | Service role key, server only |
| `TMDB_API_KEY` | TMDB, server only |
| `ANTHROPIC_API_KEY` | Anthropic, server only |
| `NUXT_PUBLIC_API_BASE` | Absolute API origin for the static native build; empty = same origin |

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Nuxt dev server |
| `npm run build` | Production build (`nuxt build`) |
| `npm run typecheck` | `nuxt typecheck` |
| `npm run lint` | ESLint on `app/`, `server/`, `shared/`, `scripts/`, `tests/` and the root configs (no raw text in any `app/**/*.vue`), then `scripts/check-style-rules.ts` (`npm run lint:all` lints the whole repo) |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright E2E (see lanes below) |
| `npm run db:seed` | Seed the database (`scripts/seed.ts`) |
| `npm run db:check-rls` | Check RLS policies (`scripts/check-rls.ts`) |
| `npm run cap:build` | `nuxt generate` into `.output-cap`, then `cap sync` for native |

## Local Supabase

Needs Docker. Use the CLI via npx:

```bash
npx supabase@2 start
npx supabase@2 status
npx supabase@2 db reset      # applies supabase/migrations locally
npm run db:seed
npm run db:check-rls
npx supabase@2 stop
```

**Warning:** never run `db push`, `link` or SQL against the remote project without explicit approval and a backup first. See [docs/release-checklist.md](docs/release-checklist.md).

## E2E lanes

- Each lane is a static `nuxi generate` build in `.nuxt-e2e-<lane>` / `.output-e2e-<lane>`, served by `scripts/e2e-serve.mjs`.
- Env: `E2E_LANE` (default `phase0`), `E2E_PORT` (default `4310`), `E2E_SKIP_BUILD=1` to reuse the previous build.
- Supabase is stubbed; images, fonts and media are blocked.
- Run at most 2 lanes in parallel, each with its own lane and port, for example `E2E_LANE=a E2E_PORT=4311 npm run test:e2e`.
- Install the browser once: `npx playwright install chromium-headless-shell`.
- Phase 15 specs: `a11y.spec.ts` (axe on the ten core screens at 390 and 1280), `security.spec.ts` (the CSP, incl. the 3D views), `bundle.spec.ts` (entry JS gzip budget, no three.js/gsap in the entry). `fonts-screens.spec.ts` (real-font screenshots) only runs with `E2E_SCREENSHOT_DIR` set.

## Android

```bash
npm run cap:build
cd android && ./gradlew assembleDebug
```

App id: `com.loregeek.mcu`. Release steps are in the release checklist.

## Docs

- [docs/build-plan.md](docs/build-plan.md): phases, decisions and review rules
- [docs/content-drafts.md](docs/content-drafts.md): editorial drafts and their approval status
- [docs/spoilerguard-contract.md](docs/spoilerguard-contract.md): proposed Loregeek to SpoilerGuard integration
- [docs/release-checklist.md](docs/release-checklist.md): everything to do before going live
- [docs/PLAN-MULTI-FRANCHISE.md](docs/PLAN-MULTI-FRANCHISE.md): older (Dutch) plan for supporting other franchises beyond the MCU

## Credits

- 3D model of The Watcher (`public/models/watcher/watcher.glb`): "Watcher(Textured)(Rigged)" by 3D MODELS ([@3dworldz](https://sketchfab.com/3dworldz)) on [Sketchfab](https://sketchfab.com/3d-models/watchertexturedrigged-5c923cf9f5c64190abe79941bfa41c0d), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Optimised with gltf-transform (WebP textures, quantised meshes, 1.63 MB to 474 KB); the original export is not in the repo. Credited in the app under Settings > About; details in `public/models/watcher/CREDITS.txt`. It depicts a Marvel character, so it falls under the same IP/rights check as the posters (see the release checklist).

## Security

- Service, TMDB and Anthropic keys are server only; the client gets just the Supabase URL and anon key.
- Row Level Security on all tables, verified by `npm run db:check-rls`.
- Public TMDB and poster proxy routes are rate limited per IP, in memory per server instance (`server/middleware/rate-limit.ts`: TMDB 60/min, posters 300/min; 429 with `Retry-After`).
- The web deploy sends security headers: CSP per HTML document with hashed inline scripts and the Supabase origin from runtime config (`server/plugins/security-headers.ts`), plus `X-Frame-Options`, `nosniff`, `Referrer-Policy` and `Permissions-Policy` on every response (`routeRules`). Definitions in `shared/securityHeaders.ts`; the static Capacitor build has none of these.
