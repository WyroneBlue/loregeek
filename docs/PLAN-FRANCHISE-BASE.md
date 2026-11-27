# Franchise base: one environment per subdomain

Status: plan, not built. Written 2026-11-27, updated 2026-11-28. Supersedes `docs/PLAN-MULTI-FRANCHISE.md` (path-based, `/mcu/timeline`).

Update 2026-11-28 (owner's decision): one app, one database, one Vercel project. A franchise must be taken offline or updated in one go without affecting the others, and without a deploy. Therefore:
- On/off lives in the database as a status per franchise (`live`, `maintenance`, `hidden`), switched from the admin. The code register only maps hosts to franchises.
- Content changes go into a concept first and are published per franchise in one transaction, with a version history and rollback (section 1b).
- One central admin on `admin.loregeek.com` for all franchises, with a franchise switcher on the content pages.
- Design frames (design/canon-keeper.pen, row next to the other admin screens): "Desktop · Admin franchises", "Desktop · Admin franchise in onderhoud zetten", "Desktop · Admin franchise publiceren", "Desktop · Admin titels met franchisekeuze".

Scope is the base only. The app learns which franchise it serves from the host. MCU is the only franchise with content; `wizarding`, `fastfurious` and `starwars` exist as hidden rows. Content for other franchises (titles, recaps, quiz, badges, per-franchise wording, explore views, motifs, seeding, manifest, favicon, canonical tags) is out of scope.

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
- Add `status text not null default 'hidden' check (status in ('live', 'maintenance', 'hidden'))`; only `mcu` is `live`.
  - `live`: reachable for everyone.
  - `maintenance`: visitors get a maintenance page (HTTP 503 with `Retry-After`); accounts, progress and other franchises keep working.
  - `hidden`: visitors get a 404; admins can still open it to test.
  - Switching to `live` is refused when the franchise has no published version.
  - Every status change is written to `admin_audit_log`.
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
- "franchises public read" becomes `using (status <> 'hidden')`, so the client can tell maintenance from not found.
- Add `fn_franchise_live(franchise_id)` (stable, security definer, pinned `search_path`) to the read policies of `titles`, `quiz_questions`, `universes`, `locations`, `timeline_branches`, `upcoming_releases`, `badges` (null or live). Admin reads go through the service role and are not affected.
- Extend `scripts/check-rls.ts`: anon cannot read an inactive franchise or its titles.

Also update `types/supabase.ts`, `scripts/seed.ts`, `scripts/lib/seedMapping.ts`, and replace the hardcoded `mcuFranchiseId` in `server/admin/resources.ts`.

## 1b. Concept and publish

Goal: update one franchise in one go, invisible to visitors until published, with rollback.

- Admin writes already go through one function, `fn_admin_write` (`supabase/migrations/20261127000000_loregeek_redesign.sql:620`, service role only) [V]. Instead of writing live rows, it records the change as a pending change.
- New `content_changes(id, franchise_id, entity, table_name, row_key, op, payload jsonb, created_by, created_at)`: the concept of a franchise is the set of its pending changes. The admin shows the count per franchise ("8 wijzigingen klaar").
- New `franchise_versions(id, franchise_id, version int, published_at, published_by, summary jsonb, changes jsonb, inverse jsonb, unique (franchise_id, version))`.
- `fn_publish_franchise(p_franchise_id, p_admin_id)` (security definer, service role only): runs the checks, applies all pending changes of that franchise in one transaction, stores the applied changes plus their before-images (`inverse`) as a new version, empties the concept and writes `admin_audit_log`. If anything fails, nothing changes.
- Checks before publish: every title has a place in the timeline and a poster, slugs are unique, references resolve. A failed check blocks publishing and names the rows.
- `fn_rollback_franchise(p_franchise_id, p_version, p_admin_id)`: applies the inverses down to that version and records the rollback as a new version, so history is never rewritten.
- Other franchises are never touched: every change row carries `franchise_id`, and the functions only act on one franchise.
- Tables with a `title_id` but no `franchise_id` get their franchise through the title.
- Bulk imports (seed, TMDB) write into the concept too, so a big content drop goes live in one publish.
- Not in this round: a visual diff per field and scheduled publishing.

## 2. Franchise resolution

Register in code, `shared/franchise/registry.ts`: `FRANCHISE_REGISTRY` (`key`, `slug`, `aliases`) and `BASE_DOMAINS = ['loregeek.com']`. It only maps hosts to franchises; whether a franchise is reachable is its `status` in the database. Code, not DB, because Nitro, the browser and the static builds (Capacitor, E2E) all need the mapping synchronously. A unit test keeps register and DB rows in sync.

| key | slug | aliases |
|---|---|---|
| mcu | mcu | |
| wizarding | harrypotter | hp, harry-potter |
| fastfurious | fastfurious | ff, fast-furious |
| starwars | starwars | sw, star-wars |

Adding a franchise: a register entry, a theme block in `app/assets/css/tokens.css`, and a migration that inserts the row as `hidden`. After deploy it shows up in the admin as hidden; going live is a status switch.

Status lookup: `getFranchiseStatus(key)` in `server/utils/franchise.ts` reads `franchises.status` with an in-memory cache of 30 seconds per server instance, so a switch in the admin is live everywhere within 30 seconds without a deploy. The admin endpoint that changes the status clears the cache of the instance that handles it.

Pure resolver `resolveFranchiseHost(rawHost)` in `shared/franchise/resolveHost.ts` returns `{ kind: 'franchise', key, slug, canonicalHost, via }`, `{ kind: 'root' }` or `{ kind: 'unknown' }`. Normalise: lowercase, trim, drop trailing dot, strip `:port`, reject anything outside `[a-z0-9.-]`.

| Host | Result |
|---|---|
| apex or `localhost` | root (picker) |
| `admin.loregeek.com` or `admin.localhost` | admin |
| `www.` + apex | redirect to apex |
| `<label>.loregeek.com` or `<label>.localhost` | lookup in slug and aliases |
| `<label>---<project>-git-<branch>.vercel.app` | lookup of the part before `---` |
| `*.vercel.app` without `---` | `mcu` (preview default) |
| IP literal | `mcu` outside production only (E2E runs on 127.0.0.1) |
| anything else | unknown |

The resolver is pure and knows nothing about status; the middleware applies the status afterwards.

Middleware `server/middleware/00.franchise.ts` (sorts before `cors.ts` and `rate-limit.ts`):
- Host from `getRequestHost(event, { xForwardedHost })`; trust the forwarded header only when `process.env.VERCEL` is set.
- Sets `event.context.franchise` (typed in `server/types/franchise.d.ts`).
- Alias: 308 to `https://<slug>.<base>` plus path and query for GET/HEAD; no redirects on preview hosts.
- Unknown: 404, never a default franchise. JSON `{ code: 'unknown_host' }` under `/api`, a small static page otherwise.
- Status, after resolving a franchise:
  - `live`: continue.
  - `maintenance`: 503 with `Retry-After`; JSON `{ code: 'maintenance' }` under `/api`, a static maintenance page otherwise.
  - `hidden`: 404, the same response as an unknown host.
  - Admins pass `maintenance` and `hidden`, so they can test before going live. The check reads the Supabase session cookie and `profiles.is_admin`; it only runs on hosts that are not live, so live traffic pays nothing.
- Root: serves the shell (picker, listing only live franchises); franchise-scoped API routes return 404 via `requireFranchise(event)` in `server/utils/franchise.ts`.
- Admin host: serves the admin. `/admin` on a franchise host redirects to `admin.<base>`. Admin API routes take the franchise as a parameter (Zod enum from the register) and keep `requireAdmin`.

Capacitor fallback (no subdomain in the app):
- Build-time `runtimeConfig.public.nativeFranchise = 'mcu'` (app id `com.loregeek.mcu`).
- `useApi` adds `X-Loregeek-Franchise` on native only.
- The server honours that header only when `Origin` is in `CAPACITOR_ORIGINS` and the value is a known key; the status rules above apply to it too. Everywhere else the host wins.
- The app shows its own maintenance screen when the API answers `{ code: 'maintenance' }`.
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
- Supabase allow list: exact `https://<slug>.loregeek.com/confirm` and `/reset-password` per franchise in the register (also hidden ones, so admins can test), plus `https://admin.loregeek.com/confirm`; no wildcards. Aliases need no entry. Site URL `https://loregeek.com`. Local: `http://mcu.localhost:3000/confirm` and siblings in `supabase/config.toml`.
- API auth stays bearer-only. Build the CORS allowlist from the register's canonical origins.

## 5. Local dev

1. No Vite config change: Vite 7.1.5 allows `localhost`, any `*.localhost` and IP literals by default.
2. `npm run dev`, then open `http://mcu.localhost:3000`. `localhost:3000` shows the picker, `127.0.0.1:3000` gives MCU.
3. Hidden franchises: sign in as an admin on that host (for example `hp.localhost:3000`, which redirects to `harrypotter.localhost:3000`), or set the status in the local database. Local test accounts exist only in the local database: `admin@loregeek.local` (admin) and `test@loregeek.local`; they are not in the seed, so a `supabase db reset` removes them.
4. The admin runs on `admin.localhost:3000`.
5. Connection refused: run `nuxt dev --host 127.0.0.1`. Do not use a bare `--host` (it sets `allowedHosts: true`).
6. Safari or tools that do not resolve `*.localhost` [A]: add the names to `/etc/hosts`.
7. Local Supabase: add the redirect URLs from section 4, then restart the stack.

## 6. Rounds

| Round | Change | Test |
|---|---|---|
| 1 | Register and resolver in `shared/franchise/`, no behaviour change | `tests/unit/franchise.resolve.test.ts`: ports, case, trailing dot, aliases, `---` form, apex, www, admin host, IP, junk |
| 2 | Migration (status column, franchise_id, `profile_franchise_state`), types, seed, `check-rls`, admin resources | `supabase db reset`, `npm run db:check-rls` (anon cannot read a hidden franchise), seed mapping tests, register-vs-rows test |
| 3 | Middleware, context, status handling (503/404, admin pass), alias redirect, unknown host, admin host, `render:html` plugin | Vitest on the handler with a stubbed status; new Playwright lane on a real `nuxt build` server: `data-franchise` in raw HTML, 308 from alias, 404 for `foo.localhost`, 404 for a hidden franchise, 503 for maintenance |
| 4 | Client plugin, `useFranchise`, picker, `useFranchiseScope`, maintenance screen in the app | Existing E2E lane on `mcu.localhost` |
| 5 | Admin: page "Franchises" (status control with confirmation), franchise switcher on the content pages | Status change from the admin reaches the subdomain within 30 s; switching to live without a published version is refused; audit log row written |
| 6 | Concept and publish (section 1b): `content_changes`, `franchise_versions`, `fn_publish_franchise`, `fn_rollback_franchise`, admin publish dialog and history | Publish applies all changes or none; rollback restores the previous version; a change in franchise A never touches franchise B |
| 7 | Cookie domain, CORS from register, Supabase URLs, Capacitor header | Unit test for header acceptance; manual sign-in on two production subdomains and the admin host |
| 8 | README, release checklist, Vercel domain steps | Read-through |

## 7. Decisions

Decided on 2026-11-28 "op advies, gebruiker gaf vrije hand": the owner gave a free hand, so the recommendations below are the decisions. Any of them can be revisited.

1. Android: one app per franchise, each with its own app id (now `com.loregeek.mcu`) and its own store listing and release moment. The franchise header mechanism also allows one app with a switcher later.
2. Bare `localhost:3000` shows the picker, mirroring production. `127.0.0.1:3000` stays MCU for the tests.
3. The apex `loregeek.com` answers with a temporary 302 to `mcu.loregeek.com` while MCU is the only live franchise. It shows the picker (live franchises only) once a second franchise is live.
4. No wildcard DNS for now. Apex, `admin`, `mcu` and the aliases are added as explicit Vercel domains, so unknown hosts never reach the app; wildcard later.
5. Nothing but the app lives under `loregeek.com`, because every subdomain can read the shared session cookie. Marketing or a blog goes on another domain.
6. XP, level and leaderboard stay global.
7. Maintenance screens are designed: "Mobile · Onderhoud (in de app)" (states row, mobile) and "Web · Onderhoudspagina (subdomein)" (states row, desktop). The web page is a static page from the middleware with only the brand bar; its button retries the same address, so it never loops through the apex redirect.
8. Leaderboard and friends' activity keep showing a franchise in maintenance; only its content routes are closed.

Not verified: whether the service worker's cached shell carries the right attribute on a second subdomain; whether `Domain=localhost` cookies work; whether the redesign migration is already applied remotely.
