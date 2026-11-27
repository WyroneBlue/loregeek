# Franchise base: one environment per subdomain

Status: plan, not built. Written 2026-11-27. Supersedes `docs/PLAN-MULTI-FRANCHISE.md` (path-based, `/mcu/timeline`).

Scope is the base only. The app learns which franchise it serves from the host. MCU is the only franchise with content; `wizarding`, `fastfurious` and `starwars` exist as switched-off rows. Content for other franchises (titles, recaps, quiz, badges, per-franchise wording, explore views, motifs, seeding, manifest, favicon, canonical tags) is out of scope.

[V] = verified in code at the time of writing, [A] = assumption.

## 0. Starting point

- `ssr: false` (`nuxt.config.ts:126`) [V]. Nitro still renders the HTML shell per request on the web deploy, so the theme can be set there without a flash.
- `franchises` and `titles.franchise_id` already exist (`supabase/migrations/20250101000000_initial_schema.sql:8-17,28`) [V]. The redesign migration made franchise mean "environment" and left only `mcu` (`20261127000000_loregeek_redesign.sql:30-32,175-186`) [V].
- A client-only first version exists: `app/plugins/franchise.client.ts`, `app/composables/useFranchise.ts`, `app/theme/franchises.ts`. `franchiseFromHost` falls back to `mcu` for any unknown host (`app/theme/franchises.ts:31-35`) [V]; this plan replaces that with "unknown host is never served".
- Another session works on branch `rebuild/loregeek`. Do each round in its own worktree; `nuxt.config.ts` is the shared hot file.

## 1. Data model

New idempotent migration `supabase/migrations/20261128000000_franchise_base.sql`, local stack first.

`franchises`:
- `code` is the stable key, theme key and `data-franchise` value: `mcu`, `wizarding`, `fastfurious`, `starwars`.
- `slug` is the canonical subdomain label: `mcu`, `harrypotter`, `fastfurious`, `starwars`.
- Add `is_active boolean not null default false`; only `mcu` is true.
- Aliases are routing and live in the code register, not in the DB.
- `color_primary` and `color_accent` are deprecated; the theme lives in CSS tokens.

Already have `franchise_id`: `titles`, `quiz_questions`, `upcoming_releases` (not null), `badges` (nullable). All badges are NULL today; set `mcu` on the 16 MCU-specific badges, keep `first_watch` NULL as cross-franchise.

Add `franchise_id bigint not null references franchises(id)`, backfilled to `mcu`, indexed:
- `universes`: `unique(code)` becomes `unique(franchise_id, code)`.
- `locations`: keep `code` globally unique (`title_locations` has an FK on it).
- `timeline_branches`.
- `watch_plans`: the one-active-plan index moves from `(user_id)` to `(user_id, franchise_id) where status = 'active'`.

New `profile_franchise_state(user_id, franchise_id, here_title_id, primary key (user_id, franchise_id))` with own-row RLS, filled from `profiles.here_title_id`. Drop the profiles column after the client has switched.

Scoped through `title_id`, no new column: `title_videos`, `retcons`, `context_summaries`, `title_tickets`, `title_locations`, `progress`, `ratings`, `reviews`, `review_reports`, `review_submissions`, `generated_recaps`, `recap_reads`, `quiz_answers`.

Stay global: `profiles` (XP, level, username), `friends`, `notifications`, `notification_preferences`, `push_subscriptions`, `user_badges`, `xp_events`, `quiz_scores`, `ticket_providers`, `app_config`, `admin_audit_log`, `ai_requests`, `easter_egg_discoveries`.

`titles.slug` stays globally unique (FK from `watch_plans.target_slug`, seed upserts on it).

Franchise vs `universe_code`: franchise is the environment; `universe_code` is a universe inside one franchise (Fox, Sony, Raimi, Webb within MCU).

RLS: franchise is a content scope, never a security boundary.
- User tables keep `auth.uid() = user_id`.
- "franchises public read" becomes `using (is_active)`.
- Add `fn_franchise_active(franchise_id)` (stable, security definer, pinned `search_path`) to the read policies of `titles`, `quiz_questions`, `universes`, `locations`, `timeline_branches`, `upcoming_releases`, `badges` (null or active).
- Extend `scripts/check-rls.ts`: anon cannot read an inactive franchise or its titles.

Also update `types/supabase.ts`, `scripts/seed.ts`, `scripts/lib/seedMapping.ts`, and replace the hardcoded `mcuFranchiseId` in `server/admin/resources.ts`.

## 2. Franchise resolution

Register in code, `shared/franchise/registry.ts`: `FRANCHISE_REGISTRY` (`key`, `slug`, `aliases`, `enabled`) and `BASE_DOMAINS = ['loregeek.com']`. Code, not DB, because Nitro, the browser and the static builds (Capacitor, E2E) all need it synchronously. A unit test keeps register and DB rows in sync.

| key | slug | aliases | enabled |
|---|---|---|---|
| mcu | mcu | | yes |
| wizarding | harrypotter | hp, harry-potter | no |
| fastfurious | fastfurious | ff, fast-furious | no |
| starwars | starwars | sw, star-wars | no |

`LOREGEEK_ENABLE_FRANCHISES=all` turns switched-off franchises on for dev and preview; ignored when `VERCEL_ENV=production`.

Pure resolver `resolveFranchiseHost(rawHost)` in `shared/franchise/resolveHost.ts` returns `{ kind: 'franchise', key, slug, canonicalHost, via }`, `{ kind: 'root' }` or `{ kind: 'unknown' }`. Normalise: lowercase, trim, drop trailing dot, strip `:port`, reject anything outside `[a-z0-9.-]`.

| Host | Result |
|---|---|
| apex or `localhost` | root (picker) |
| `www.` + apex | redirect to apex |
| `<label>.loregeek.com` or `<label>.localhost` | lookup in slug and aliases |
| `<label>---<project>-git-<branch>.vercel.app` | lookup of the part before `---` |
| `*.vercel.app` without `---` | `mcu` (preview default) |
| IP literal | `mcu` outside production only (E2E runs on 127.0.0.1) |
| disabled franchise, anything else | unknown |

Middleware `server/middleware/00.franchise.ts` (sorts before `cors.ts` and `rate-limit.ts`):
- Host from `getRequestHost(event, { xForwardedHost })`; trust the forwarded header only when `process.env.VERCEL` is set.
- Sets `event.context.franchise` (typed in `server/types/franchise.d.ts`).
- Alias: 308 to `https://<slug>.<base>` plus path and query for GET/HEAD; no redirects on preview hosts.
- Unknown: 404, never a default franchise. JSON `{ code: 'unknown_host' }` under `/api`, a small static page otherwise.
- Root: serves the shell (picker); franchise-scoped API routes return 404 via `requireFranchise(event)` in `server/utils/franchise.ts`.

Capacitor fallback (no subdomain in the app):
- Build-time `runtimeConfig.public.nativeFranchise = 'mcu'` (app id `com.loregeek.mcu`).
- `useApi` adds `X-Loregeek-Franchise` on native only.
- The server honours that header only when `Origin` is in `CAPACITOR_ORIGINS` and the value is an enabled key. Everywhere else the host wins.
- The header only picks a public catalogue. Identity comes from the bearer token alone; no service-role route may derive a user or privilege from it.

## 3. Client

- `server/plugins/franchise-html.ts` on `render:html` rewrites `data-franchise` on `<html>` (baked as `mcu` in `nuxt.config.ts`). No inline script, so CSP hashes stay untouched.
- `app/plugins/00.franchise.ts` (`enforce: 'pre'`) runs the same shared resolver on `window.location.hostname` (or the native default) and fills `useState('franchise')`; it only touches the attribute if it differs (static builds).
- `useFranchise()` returns `{ kind, key, theme }`; `app/theme/franchises.ts` re-exports from `shared/franchise`.
- `<html data-franchise="<key>">` drives the tokens in `app/assets/css/tokens.css`.
- `app/app.vue`: `kind === 'root'` renders a `FranchisePicker` instead of `NuxtLayout`.
- Web API calls are same-origin, so the host scopes them. Direct Supabase reads use a `useFranchiseScope()` helper (`franchises!inner(code)` + `.eq('franchises.code', key)`), e.g. `app/plugins/progress-sync.client.ts` and the `quiz_questions` queries.

## 4. Auth and sessions

- Session is already cookie-based through `@nuxtjs/supabase` (`useSsrCookies: true`, sameSite lax, secure).
- `supabase.cookieOptions.domain = process.env.LOREGEEK_COOKIE_DOMAIN`: `.loregeek.com` in production; unset (host-only) for preview, dev, Capacitor and E2E. In dev you sign in once per `*.localhost` host.
- Auth links use `window.location.origin` (`app/composables/useAuth.ts`), so they return to the subdomain they started on.
- Supabase allow list: exact `https://<slug>.loregeek.com/confirm` and `/reset-password` per enabled franchise, no wildcards. Aliases need no entry. Site URL `https://loregeek.com`. Local: `http://mcu.localhost:3000/confirm` and siblings in `supabase/config.toml`.
- API auth stays bearer-only. Build the CORS allowlist from the register's canonical origins.

## 5. Local dev

1. No Vite config change: Vite 7.1.5 allows `localhost`, any `*.localhost` and IP literals by default.
2. `npm run dev`, then open `http://mcu.localhost:3000`. `localhost:3000` shows the picker, `127.0.0.1:3000` gives MCU.
3. `LOREGEEK_ENABLE_FRANCHISES=all` in `.env.local` opens `hp.localhost:3000` (redirects to `harrypotter.localhost:3000`) and `ff.localhost:3000`.
4. Connection refused: run `nuxt dev --host 127.0.0.1`. Do not use a bare `--host` (it sets `allowedHosts: true`).
5. Safari or tools that do not resolve `*.localhost` [A]: add the names to `/etc/hosts`.
6. Local Supabase: add the redirect URLs from section 4, then restart the stack.

## 6. Rounds

| Round | Change | Test |
|---|---|---|
| 1 | Register and resolver in `shared/franchise/`, no behaviour change | `tests/unit/franchise.resolve.test.ts`: ports, case, trailing dot, aliases, `---` form, apex, www, IP, disabled, junk |
| 2 | Migration, types, seed, `check-rls`, admin resources | `supabase db reset`, `npm run db:check-rls`, seed mapping tests, register-vs-rows test |
| 3 | Middleware, context, alias redirect, unknown host, `render:html` plugin | Vitest on the handler; new Playwright lane on a real `nuxt build` server: `data-franchise` in raw HTML, 308 from alias, 404 for `foo.localhost` |
| 4 | Client plugin, `useFranchise`, picker, `useFranchiseScope` | Existing E2E lane on `mcu.localhost` |
| 5 | Cookie domain, CORS from register, Supabase URLs, Capacitor header | Unit test for header acceptance; manual sign-in on two production subdomains |
| 6 | README, release checklist, Vercel domain steps | Read-through |

## 7. Open questions (recommendation in brackets)

1. One Android app per franchise, or one app with a switcher? (Per franchise for now; matches the app id.)
2. Bare `localhost:3000`: picker or MCU? (Picker, to mirror production.)
3. Apex while only MCU is live? (Temporary 302 to `mcu.loregeek.com`; picker once a second franchise is on.)
4. Wildcard DNS now? (No. Add apex, `mcu` and aliases as explicit Vercel domains; wildcard later.)
5. Anything besides the app under `loregeek.com`? (No: every subdomain can read the shared session cookie.)
6. XP, level, leaderboard: global or per franchise? (Global.)

Not verified: whether the service worker's cached shell carries the right attribute on a second subdomain; whether `Domain=localhost` cookies work; whether the redesign migration is already applied remotely.
