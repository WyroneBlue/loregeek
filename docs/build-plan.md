# Loregeek build plan

`ROOT` = `/Users/ymaro/Private Projects/canon-keeper`. Every path below is under `ROOT/`. Nothing was edited or run; counts were checked against the data files, the migration was not executed.

## 0. Findings that shape the plan

- **Counts check out after dedup.** Kernfilms 40, Hoofdverhaal 61 (per phase 6/7/11/15/13/9), Alles 68 (362.8 h, 5 titles without runtime), Infinity Saga 24 with Agent Carter, Black Panther chain 8.
- **Duplicates are wider than slugs suggest.** 23 titles in `data/mcu-titles.json` duplicate `data/multiverse-titles.json`: 18 under different slugs (13 Fox, 5 Sony) and 5 under the same slug (3 Raimi, 2 Amazing). `retcons-seed.json` and `locations.json` need a sweep for the 18 old slugs.
- **Security holes in the current RLS**, all fixed in the one migration:
  - `friends insert own` allows inserting `status='accepted'` directly.
  - `fn_create_notification` is SECURITY DEFINER and callable by any signed-in user for any user.
  - `profiles update own` lets users edit their own `xp_total` and `level_int`.
  - `xp_events` and `user_badges` are client-insertable.
  - `profiles` (including `city`, `is_admin`) is readable by every signed-in user.
  - `ratings` exposes per-user rows publicly.
- **Logic bugs that die with the rewrite:**
  - Watch XP is re-awarded on every tap (`app/pages/timeline.vue` `handleMarkWatched`).
  - Home counts progress with `id = chronology_index`.
  - Local fallback ids depend on the mode.
  - Mode is stored under two keys (`ck:mode`, `experience_mode`).
  - The OAuth callback `/confirm` is configured but the page does not exist.
- **Styling stack is half-dead.** `tailwind.config.js` is a v3 config that Tailwind v4 never loads. `@nuxt/ui` and `@nuxtjs/tailwindcss` are installed but unused. Fonts come from a blocking Google Fonts `@import`.
- **Android is further away than the brief implies.** There is no `android/` folder (`cap add android` never ran). SpoilerGuard only exposes `GUARD_ON`/`GUARD_OFF`; the four proposed intents do not exist yet.
- **No test tooling exists** (no vitest, Playwright or zod in `package.json`).

## 1. Reuse-or-rewrite decisions

| Subject | Decision | Why |
|---|---|---|
| Old schema (8 migrations) | Keep untouched; add exactly one new migration on top | Already applied; every change is additive or a data fix |
| `supabase/schema.sql` | Delete | Stale snapshot that drifts from the migrations |
| `types/supabase.ts` | Adapt | Update by hand to the new schema, or regenerate if a local stack is available |
| `useXP.ts` | Split | Pure parts (500 XP/level, level names, 100/150/200/25) move to `shared/xp.ts`; `streak_3`/`streak_7` removed; client-side `awardXP` deleted |
| XP awarding | Move to DB triggers and one RPC | Idempotent via a dedupe key; client can no longer write XP |
| Data JSON | Keep as seed and offline source | Fix in place, validate with Zod in tests, seed and admin routes |
| Runtime data source | Supabase first, bundled JSON as fallback | Admin edits titles in the DB |
| Client identity key | Slug everywhere | Removes the mode-dependent id bug; `title_id` only at the DB boundary |
| Progress | Local-first store | Design requires guest mode ("alleen op dit apparaat") and transfer on login |
| User themes (6 in `useSettings`) | Remove | Not in the design; replaced by the franchise token axis |
| Decorative layers (particles, portal/bifrost transitions, glass cards, glow) | Delete | No-slop rule; they also delay navigation |
| 3D scenes | Keep, adapt | Lazy-load, two shapes, quality presets, reduced motion |
| Locale files | Split per feature (`i18n/locales/en/*.json`) | Lets parallel phases work without merge conflicts |

## 2. Phase overview

| # | Phase | Runnable result | Tier |
|---|---|---|---|
| 0 | Foundation | `/dev/components` renders every base component; counts test green | opus |
| 1 | Migration + server base | Migration applies on a local stack; RLS smoke script green | opus |
| 2 | Timeline, progress, spoiler filter | Guest can tick titles on `/timeline` | opus |
| 3 | Home, title page, recap | Home → title → recap flow works | opus |
| 4 | Auth + onboarding | 5-step onboarding, login, local-to-account transfer | opus |
| 5 | Profile + settings | Profile, settings, export, delete account | opus/sonnet |
| 6 | Watch plan + jump-in | Black Panther plan shows 7 + goal | opus |
| 7 | Search | Search screen and desktop dropdown | sonnet |
| 8 | Badges, notifications, friends, ranking | Badge earned and level-up flows | opus |
| 9 | Quiz + reviews | Quiz per watched title; spoiler-collapsed reviews | opus |
| 10 | Ontdek + 3D | Three 3D views plus fallback | opus |
| 11 | Easter eggs + multiverse | Extras page, multiverse pages | sonnet |
| 12 | Share, calendar, PWA | Share card, .ics, install prompt, offline | sonnet |
| 13 | Android: SpoilerGuard + widget | Plugin stubs on web, native on device | opus |
| 14 | Admin | All 10 admin screens with validation | opus/sonnet |
| 15 | Hardening | Locale fill, a11y and perf pass, dead code gone | sonnet/haiku |

- **Parallel lanes after phase 2:** A = 3 → 6; B = 4 → 5; C = 7; D = 14; E = content authoring.
- **After those:** phases 8 → 9 and 10 → 11 run in parallel; phase 12 then 13 close.

## 3. Phase 0: foundation

**Screens:** NxVtt, PUfB2, w36cS4, HewKi.

**Tooling** (sonnet)
- Add `zod`, `vitest`, `@playwright/test`, `lucide-vue-next`, self-hosted Big Shoulders and Inter (fontsource or `public/fonts`).
- Remove `@nuxt/ui`, `@nuxtjs/tailwindcss`, `autoprefixer`, `tailwind.config.js`, `app.config.ts`.
- Scripts: `typecheck`, `lint`, `test`, `test:e2e`.
- `playwright.config.ts`: chromium headless shell, 1 worker, images/fonts/media aborted, Supabase requests stubbed.
- E2E serves its own static build on a separate port with `buildDir` `.nuxt-e2e`, so a running dev server and its `.nuxt` are never touched.

**Tokens and theme axis** (opus)
- `app/assets/css/tokens.css`: every token from the THEME TOKENS list as `--lg-*` under `:root, [data-franchise="mcu"]` (colours, scrims, fonts, display weight/style/tracking, font sizes, radii, gutters).
- `app/assets/css/main.css`: `@import "tailwindcss"` plus `@theme inline` mapping utilities to the variables; breakpoints `tablet` 768 and `desktop` 1200; focus ring 2 px accent with offset 2 px; reduced-motion block.
- `--lg-font-brand` sits outside the theme block and never switches; `font-display` does switch.
- `app/theme/franchises.ts`: non-CSS tokens per franchise (`iconExplore: 'orbit'`, `domain`). Only `mcu` is filled.
- `app/plugins/franchise.client.ts`: sets `data-franchise` on `<html>` from the subdomain, default `mcu`.
- `scripts/check-style-rules.ts`, run in `lint`: fails on hex colours, pixel radii, font names, blur, glow and gradient classes in `app/components` and `app/pages`.

**Layout shell** (opus)
- `app/layouts/default.vue` adapt: skip link, content max 1124, toast region.
- `app/components/layout/BottomNav.vue` adapt: 4 labelled tabs (Home, Tijdlijn, Ontdek, Profiel), safe-area padding, shown below 768.
- `app/components/layout/TabletNav.vue` new: top nav with a search icon.
- `app/components/layout/DesktopNav.vue` new: top bar with search field.
- `app/layouts/auth.vue` new; `app/layouts/admin.vue` adapt in phase 14.
- `app/error.vue` shell (404 content in phase 5).

**Base components** in `app/components/ui/` (opus for Sheet/Dialog/Toast, sonnet for the rest; all parallel)
- New: `Button` (primary/secondary/ghost, five states), `IconButton`, `Chip`, `Input` (label, hint, error, show password), `Dialog`, `Toast` + `useToast` (4 s, above nav, `role=status`, undo), `InfoBar`, `EmptyState`, `Skeleton`, `ProgressBar`, `StatusCheck`, `SpoilerCover`, `BadgeMedal`, `Avatar`, `Logo` (inline SVG, `currentColor`), `Wordmark`, `HeroTitle`, `ListRow`, `SearchField`.
- Adapt: `BottomSheet` → `Sheet` (focus trap, Esc, `aria-modal`, no blur), `SegmentedControl` (radiogroup), `ToggleSwitch`, `PosterCard` → `Poster`, `StarRating`, `XPBar`.
- `SpoilerCover` does not render its slot when covered. The current `SpoilerGuard.vue` blurs content that stays in the DOM.
- `app/pages/dev/components.vue`: dev-only gallery of all states; this is the Playwright target.

**i18n** (sonnet, haiku for key moves)
- Split into `i18n/locales/{en,nl}/<feature>.json`; nl copy from the design, en default.
- Other 7 locales stay registered and fall back to en until phase 15.
- RTL: logical properties only in new components.
- `@intlify/eslint-plugin-vue-i18n` `no-raw-text` on `app/`; unit test for en/nl key parity.
- `app/composables/useFormat.ts`: runtime, dates and relative days via `Intl`. Replaces four copies of `formatRuntime`.
- Product name from `runtimeConfig.public.appName = 'Loregeek'`; PWA manifest and `<title>` updated.

**Typed data layer** (opus)
- `shared/schemas/*.ts`: Zod schemas for titles, multiverse titles, locations, context summaries, quiz questions, retcons, ticket providers, universes, branches, badges.
- `shared/catalog/` pure functions: `modes`, `phases`, `order`, `progress`, `prerequisites`, `spoilers`, `badges`, `quiz`, `heroTitle`, plus `shared/xp.ts`.
- `app/data/catalog.ts`: the single place that imports the JSON, typed via `z.infer`.

**Data-file fixes in this phase** (sonnet, content drafts need sign-off)
- Dedup: remove the 23 duplicates from `mcu-titles.json` (leaves 68). Carry `poster_url`, `trailer_url` and `retcon_notes` into `multiverse-titles.json` where missing. Sweep `retcons-seed.json` and `locations.json` for the 18 old slugs; `universes.json` already uses the multiverse slugs.
- Agent Carter: `phase: "Phase 2"`, `saga: "Infinity Saga"`.
- Brand New Day: rewrite `retcon_notes`.
- New field `retcon_mention_slugs` on every title with a retcon note.
- New fields `series_key` and `season_number` (Loki 1/2, Daredevil: Born Again 1/2).
- `context-summaries.json`: Doomsday entry with `prerequisite_slugs` and `summary: null`.
- `quiz-questions.json`: fix distractors (question 1 uses FRIDAY/EDITH/KAREN). New `data/spoiler-terms.json` (term → introducing slug) drives the data check.
- `locations.json`: new `description_safe` and `spoiler_after_slug`; the existing `description` becomes the extended text. 49 texts, drafted in lane E.
- New `data/badges-seed.json`: 17 = 10 artifact + 7 milestone.
- Delete `data/titles.sample.json` and the empty `scripts/seed-data.ts`.

**Acceptance**
- `tests/unit/catalog.counts.test.ts` asserts the following:

| Check | Expected |
|---|---|
| Modes | 40 / 61 / 68 |
| Multiverse | 27 = 13 + 6 + 3 + 2 + 3 |
| Infinity Saga | 24 |
| Hours in Alles | "± 363" |
| Badges | 17 = 10 + 7 |
| Recaps | 20 |
| Locations | 49 |
| Quiz questions | 35 |
| Black Panther chain | 8 |

- Quiz spoiler-term test green; schema tests parse all nine files.
- Playwright: gallery renders at 390, 768 and 1280; nav variant per breakpoint; every interactive element at least 44 px; focus ring visible.

## 4. Phase 1: the one migration + server base

**File:** `supabase/migrations/20261127000000_loregeek_redesign.sql`. All policies live in this file; nothing is deferred.

### Data steps (run first)
- **Title dedup, different slugs (18):** repoint `progress`, `ratings`, `reviews`, `xp_events`, `title_locations`, `retcons`, `quiz_questions` and `context_summaries` to the surviving row (keep `watched` on conflict), then delete the old row.
  - Fox: `x-men-fox→x-men`, `x2-x-men-united-fox→x2-x-men-united`, `x-men-the-last-stand-fox→x-men-the-last-stand`, `x-men-origins-wolverine-fox→x-men-origins-wolverine`, `x-men-first-class-fox→x-men-first-class`, `the-wolverine-fox→the-wolverine`, `x-men-days-of-future-past→x-men-days-of-future-past-fox`, `deadpool→deadpool-fox`, `x-men-apocalypse-fox→x-men-apocalypse`, `logan→logan-fox`, `deadpool-2→deadpool-2-fox`, `dark-phoenix-fox→dark-phoenix`, `the-new-mutants-fox→the-new-mutants`.
  - Sony: `venom`, `venom-let-there-be-carnage`, `morbius`, `madame-web`, `venom-the-last-dance` → same slug with `-sony`.
- **Title dedup, same slug (5):** set `universe_code` to `raimi-verse` or `webb-verse` and clear `saga`.
- Agent Carter phase and saga; Brand New Day `retcon_notes`.
- Recalculate XP for all profiles at the end.

### Schema changes
**`profiles`**
- Add `display_name text` (1–40 characters).
- Add `show_in_global_ranking boolean not null default false`.
- Add `share_progress_with_friends boolean not null default true`.
- Add `experience_mode text not null default 'in_depth'` (`simple`, `in_depth`, `extreme`). Needed for mode-dependent badges and "22 van 61" on friends.
- Add `here_title_id bigint references titles(id) on delete set null`. This is the "Hier ben je" anchor for jump-in.
- Username: backfill to lowercase and valid (otherwise null), drop the old unique constraint, add a unique index on `lower(username)` and `check (username ~ '^[a-z0-9_]{3,20}$')`.
- `avatar_url` becomes a TMDB poster path: null non-matching values, add a format check.
- Drop `streak_current` and `streak_last_date`.

**`badges`**
- Add `category text not null check (category in ('artifact','milestone'))`, `rule jsonb not null`, `sort_order int`.
- `icon` becomes an icon key (no emoji).
- Move `phase_1_complete` holders to `caps_shield`, then delete `phase_1_complete`, `streak_7`, `binge_master`.
- Upsert 17 rows:
  - Artifacts (10): `caps_shield`, `mjolnir`, `eye_of_agamotto`, `web_shooters` (4 films including Brand New Day), `heart_shaped_herb`, `pym_particles`, `ten_rings`, `darkhold`, `tesseract`, `infinity_gauntlet`.
  - Milestones (7): `first_watch`, `half_way`, `completionist` (all 61), `infinity_saga`, `multiverse`, `lore_master`, `watcher_found`.

**`xp_events`**
- Delete `streak` rows; check becomes `watch`, `review`, `quiz`, `badge`, `rating`.
- Add `dedupe_key text not null`, backfill, delete duplicates, unique `(user_id, dedupe_key)`.

**`notifications`**
- Delete `streak` rows; check becomes `new_release`, `ticket_available`, `badge`, `level_up`, `friend`, `quiz`, `plan_reminder`.
- `title` becomes nullable; text is rendered client-side from `type` + `data`.

**`reviews`:** add `contains_spoilers boolean not null default false`.

**`locations`:** add `description_safe text`, `spoiler_after_title_id bigint references titles(id) on delete set null`, `lat`, `lng`.

**`titles`:** add `series_key text`, `season_number int`. The existing unused `retconned_by bigint[]` is reused for the titles a retcon note mentions.

**`context_summaries`**
- Add `status text not null default 'published'` (`draft`, `published`) and `updated_at`.
- Unique `(title_id, status)`.
- `summary_text` becomes nullable, so Doomsday can carry prerequisites without a recap.

**`quiz_questions`:** `title_id` not null with `on delete cascade`; column grant hides `correct_index` from clients.

**`friends`:** `check (user_id <> friend_id)`; unique index on the unordered pair.

**`progress`:** add `updated_at` with touch trigger.

**`ticket_providers`:** add `is_active boolean not null default true`; delete `vue_uk` and `uci` to match the 10 in the seed file.

**`app_config`:** insert `spoilerguard_url` = `""` (the SpoilerGuard website; renamed from `spoilerguard_download_url` on 2026-11-27, before the migration ever ran remotely); delete the unused `badge_icons` and `theme`.

**`title_rating_stats`:** recreate without `security_invoker`, so aggregates still work once `ratings` is own-rows only.

### New tables
| Table | Columns |
|---|---|
| `watch_plans` | `id`, `user_id`, `target_slug` (FK `titles(slug)`), `scope` (`all`/`direct`), `per_week` (1–14), `reminder_days smallint[]` (1–7), `reminder_time time`, `timezone`, `status` (`active`/`completed`/`cancelled`), timestamps; one active plan per user |
| `notification_preferences` | `user_id` pk, `new_release`, `ticket_available`, `friend`, `badge_level`, `plan_reminder`, `quiz` (booleans), `push_enabled`, `quiet_hours_start`, `quiet_hours_end` |
| `push_subscriptions` | `id`, `user_id`, `platform` (`android`/`web`), `token`, `created_at`; unique `(user_id, token)` |
| `quiz_answers` | `user_id`, `question_id`, `first_answer_index`, `first_correct`, `answered_at`; pk `(user_id, question_id)` |
| `recap_reads` | `user_id`, `title_id`, `read_at`; pk on both |
| `easter_egg_discoveries` | `user_id`, `code` (6 stones, `the_watcher`, `stan_lee`, `snap`), `found_at`, `count` |
| `admin_audit_log` | `id`, `admin_id`, `entity`, `entity_id`, `action`, `summary`, `created_at` |

### Functions and triggers (SECURITY DEFINER, fixed `search_path`)
- `trg_progress_xp`: awards 100 or 150 on becoming `watched`, removes the event when un-watched.
- `trg_ratings_xp`: 25 on first rating.
- `trg_user_badges_xp`: 200 plus a `badge` notification.
- `fn_recalc_xp`: same formula; inserts a `level_up` notification when the level rises.
- `fn_answer_quiz(question_id, answer)`: checks the title is watched, records the first answer, awards 25 only on a correct first attempt.
- `fn_find_profile_by_username`, `fn_username_available`, `fn_friend_profiles`, `fn_leaderboard(scope)`. These honour the two privacy flags.
- `trg_friends_notify`; `fn_dispatch_release_notifications` and `fn_dispatch_plan_reminders`, scheduled only if `pg_cron` exists.
- `fn_create_notification`: revoke execute from `public`, `anon`, `authenticated`.

### RLS, final state for every table
| Table | Policies |
|---|---|
| `franchises`, `titles`, `title_videos`, `retcons`, `badges`, `ticket_providers`, `title_tickets`, `upcoming_releases`, `locations`, `title_locations`, `universes`, `timeline_branches`, `app_config` | Public select; writes by service role only (unchanged) |
| `context_summaries` | Select where `status = 'published'` (replaced) |
| `quiz_questions` | Public select; `correct_index` excluded by column grant |
| `profiles` | Select own (replaced); insert own; update own, limited by column grants to profile and preference fields; no delete |
| `progress` | Select, insert, update, delete own (unchanged) |
| `user_badges` | Select own; insert policy dropped |
| `xp_events` | Select own; insert policy dropped |
| `quiz_scores` | Select own, insert own (unchanged) |
| `quiz_answers` | Select own; writes only via `fn_answer_quiz` |
| `friends` | Select both parties; insert own with `status = 'pending'`; update by recipient with `status = 'accepted'`; delete either party |
| `notifications` | Select own; update own, column grant on `read` only |
| `notification_preferences` | Select, insert, update own |
| `push_subscriptions` | Select, insert, delete own |
| `ratings` | Select own (replaced public read); insert, update, delete own |
| `reviews` | RLS on, no policies, no client grants (hardening 2): list, own review, delete and report go through `/api/reviews*` with the service role |
| `review_reports` | Select own (unchanged) |
| `generated_recaps` | RLS on, no policies (server only, unchanged) |
| `watch_plans` | Select, insert, update, delete own |
| `recap_reads` | Select, insert own |
| `easter_egg_discoveries` | Select, insert, update own |
| `admin_audit_log` | RLS on, no policies |
| `review_submissions`, `ai_requests` | RLS on, no policies; written only by `fn_claim_review_submission` / `fn_claim_ai_request` (service role) |

### Server base (sonnet unless noted)
- `types/supabase.ts` adapt; `scripts/seed.ts` adapt (Zod-validated, slug → id mapping, new fields, badges).
- `server/utils/validate.ts` new; apply hard Zod validation to all 26 admin routes through one `defineAdminCrud` helper (opus for the helper).
- `app/composables/useApi.ts` new: base URL from `runtimeConfig.public.apiBase` plus the auth header. Replaces `adminFetch` and `authedFetch`.
- `server/api/tmdb/enrich.post.ts`: switch to `requireAdmin`.
- `scripts/check-rls.ts`: anon plus two test users against a local stack.
- **Local stack only:** `npx supabase@2 start` (config.toml is still CLI v2 format), `npx supabase@2 db reset`, `npm run db:seed`, `npm run db:check-rls`. Both scripts read URL and keys from `supabase status` and refuse non-local URLs; the seed reaches a remote project only with `--remote` plus `LOREGEEK_CONFIRM_REMOTE=<project host>` (MUST 1 still applies); `check-rls` never does.

**Acceptance:** `supabase db reset` on a local stack succeeds; RLS script proves a user cannot read another profile, insert XP, self-accept a friendship or read `correct_index`; typecheck green.

## 5. Feature phases

### Phase 2: timeline, progress, spoiler filter
- **Screens:** UrceJ, w6jgO, VJxpe, sezDc, JqgOi, h51uD, V3eUC, HwuDK/NrJ3X, GBuB5/oL06g, E1Hudx/bER4c, Ya8LK.
- **Create:** `app/stores/catalog.ts`, `progress.ts`, `profile.ts`, `settings.ts`; `app/components/timeline/TitleRow.vue`, `FilterSheet.vue`, `FilterRail.vue`, `PhaseJumpList.vue`, `HereMarker.vue`.
- **Adapt:** `app/pages/timeline.vue` (template rewritten, logic to stores), `PhaseHeader.vue`, `TimelineProgress.vue`, `useSpoilerGuard.ts` → `useSpoilerFilter.ts`.
- **Delete:** `TimelineCard`, `Filters`, `FilterGroup`, `ControlsSheet`, `ModeSelector`, `ParticleBackground`, `ParticleField`, `PhaseBackground`, `PhaseTransition`, `PortalRing`, `TimelineIntro`, `LayoutIcon`, `ScrollPosition`, `TransitionOverlay`, `useTransitionEffects`, `stores/onboarding.ts`.
- **Logic:**
  - Tap on circle marks watched, tap on row opens the title; optimistic with undo toast.
  - Skipped titles leave the denominator ("2 van 60").
  - Hours always shown with "±".
  - Filter is mode + type + status + saga.
  - Guest progress lives in localStorage under `loregeek:*`, with a one-time read of the old keys.
  - Old slug redirects for the 18 renamed titles.
- **Acceptance:** unit tests for progress, "Hier ben je" and filters. Playwright as guest: tick Thor, counter goes 3 → 4, toast, undo; empty state; rail on desktop, sheet on mobile.
- **Parallel:** stores (opus) first; then rows/filters (opus) and the deletions (haiku).

### Phase 3: home, title page, recap
- **Screens:** C44ko2, ygmiY, e2k0Ij, f4HOeX/I3AUo, LD68K, Fg5Ht, QXBPz, M80gz3, d3TY0/A6lU0, lZU4j, G5tCIq/lgn8O, u3tm0/vAH07, YJleN, Jka4F, JxjbL, RQSEb, bafer/t4gfam, yLQzc/M4uuqe.
- **Create:** `app/components/home/NextUpCard.vue`, `CountdownCard.vue`, `PhaseProgressCard.vue`; `app/components/title/RecapSheet.vue`, `TrailerSheet.vue`, `TicketsSheet.vue`, `SeasonTabs.vue`, `RetconNote.vue`.
- **Replace:** `app/pages/index.vue` (current page is a marketing hero with glow).
- **Adapt:** `app/pages/title/[slug].vue`, `TitleHero`, `TitleActions`, `PreviouslyOn` (logic into `RecapSheet`), `Videos`, `CastCarousel`, `RelatedTitles`, `StreamingLink`, `TicketLinks`, `useContextSummaries`, `useTMDB`, `server/utils/tmdb.ts`, `server/api/tmdb/[tmdbId]/videos.get.ts`, `server/api/summary/generate.post.ts`.
- **Logic:**
  - One primary action per state.
  - Recap default is "Voor mij" and never auto-switches (remove the jump to `detailed`). **Replaced 2026-12-02 by "Jouw verhaal"**, see the decision under phase 6.
  - Trailers: only Trailer and Teaser. **Amended 2026-12-10:** curated scene clips from allowlisted official channels appear in the recap surfaces and as "Sleutelmomenten" on the title page (`data/key-moments.json`, `shared/catalog/clips.ts`, checked with `npm run clips:check`); the TMDB trailer feed still never shows clips.
  - Director and cast from TMDB credits.
  - Retcon block only when this title and all mentioned titles are watched.
  - Release-day hero uses a typographic title card until the user reaches that phase.
  - Hero title size from `shared/catalog/heroTitle.ts`.
  - Recap is a sheet on mobile, a dialog on desktop.
- **Acceptance:** unit tests for retcon visibility, hero-title sizes, key-art rule, video filter. Playwright: home → Thor → recap opens on "Voor mij"; Doomsday shows the upcoming state.
- **Parallel:** home (opus), title page (opus), sheets (sonnet).

### Phase 4: auth + onboarding
- **Screens:** Av0In/YYJP7, gOWWu, I8XVpr/lronJ, TmIH0/o8ReYi, UvNUt, yeC6n, V2ANM, yhqhg..y5xLN, G4Cat..IkhjM, QYLSd.
- **Create:** `app/pages/signup.vue`, `forgot-password.vue`, `check-email.vue`, `reset-password.vue`, `choose-username.vue`, `confirm.vue`; `app/middleware/auth.ts`, `username.global.ts`; `app/components/onboarding/Step*.vue`.
- **Replace:** `app/pages/onboarding.vue` (4 steps, hardcoded counts 25/45/65+).
- **Adapt:** `app/pages/login.vue`, `useAuth.ts`, `app/plugins/profile.client.ts` (stop deriving the username from the email).
- **Delete:** `app/plugins/onboarding.client.ts` (empty).
- **Logic:**
  - Steps 2–4 are saved locally; the account step comes last.
  - "Later" keeps guest mode with the dismissible info bar, which returns after the fifth tick.
  - On login, local progress and mode are merged into the account.
  - Username availability via `fn_username_available`.
- **Acceptance:** unit test for the local → account merge. Playwright: full guest onboarding lands on the timeline with the chosen titles ticked; login error state; username validation.
- **Parallel:** auth pages (sonnet) and onboarding (opus).

### Phase 5: profile + settings
- **Screens:** zJDEI/FXCI5, GZ0Yj, sYP7n/t7WkIb, Q1PAu/Xx6Lv, q0Da1, ukFQC/peA6a, G9cbK/S1ndWV, EwDEu/BdYHq.
- **Create:** `app/pages/settings/index.vue`, `settings/data.vue`, `settings/delete-account.vue`, `profile/edit.vue`; `app/components/settings/LanguageSheet.vue`; `server/api/account/export.get.ts`, `server/api/account/index.delete.ts`.
- **Replace:** `app/pages/profile/index.vue` (emoji, local artifacts, activity feed), `ui/SettingsPanel.vue`.
- **Adapt:** `useSettings.ts` (themes and nine unused settings removed), `app/error.vue`.
- **Logic:** avatar is a poster from the timeline; privacy toggles write the two profile flags; "Minder beweging" overrides the system preference; TMDB attribution; journey-complete screen when all 61 are watched.
- **Acceptance:** Playwright: language switch flips copy and `dir` for Arabic; reduced-motion toggle; 404 page. Unit test for export shape.
- **Parallel:** settings (sonnet), profile (opus), account routes (sonnet).

### Phase 6: watch plan + jump-in
- **Screens:** xUfE6, l6SmiX/Q00P2, V93qA, OtqhL.
- **Create:** `app/pages/plan/new.vue`, `app/stores/watchPlan.ts`, `app/components/plan/JumpInSheet.vue`, `PlanList.vue`, `PlanWeekStrip.vue`.
- **Logic:**
  - Recursive prerequisite chain minus watched; "Alleen de directe" is level one only.
  - Finish date from tempo.
  - Jump-in sets `here_title_id` and leaves earlier titles open. It is never a primary button. After confirming, "Wat vooraf ging" opens on the target (since 2026-12-02; it used to set the recap default to "Alleen gemist").
  - **"Jouw verhaal" (decision 2026-12-02, replaces the hardening-2 recap row and the three levels):** "Wat vooraf ging" has two tabs. "Jouw verhaal" is one AI-written story of the whole prerequisite chain, built server-side from the viewer's own progress (`shared/catalog/recapStory.ts`, `POST /api/summary/generate`): unseen titles covered (direct prerequisites in full), seen titles one sentence only where they connect, never the target or later titles, never invented text for titles without a recap. "Per titel" is the curated list of the chain with an "Alleen gemist" filter. The story tab exists only with AI on (key set and `NUXT_AI_RECAPS_ENABLED` not off, `GET /api/summary/status`); guests see a sign-in prompt there. Without AI there are no tabs, only the list. The sheet opens on the story when its tab is shown and never switches by itself. The title-page row shows while the title is unwatched and its chain has any recap text (`recapRowVisible`). Design: section "RECAP · JOUW VERHAAL" in `design/loregeek.pen`.
- **Acceptance:** unit test: Black Panther gives 8, minus Iron Man gives 7 + goal; direct gives 1. Playwright: create a plan, home shows the plan card.
- **Tier:** opus; plan UI and jump-in sheet are parallel.

### Phase 7: search
- **Screens:** YSu1y/avToc, Y1gAF.
- **Create:** `app/pages/search.vue`, `app/components/search/SearchDropdown.vue`, `shared/catalog/search.ts`.
- **Logic:** local search over the catalogue in the current mode; own screen on mobile and tablet, dropdown on desktop.
- **Acceptance:** unit test ("iron" returns 3); Playwright for the no-result state.
- **Tier:** sonnet.

### Phase 8: badges, notifications, friends, ranking
- **Screens:** kEP3S, dcwhr/OO3KV, DXUky, PoPDJ, papEw/n5FUbQ, QNmlV, IQRAc, WGqbT, QwKCf, nj606, W4fQ4r.
- **Create:** `app/pages/profile/badges.vue`, `settings/notifications.vue`; `app/components/badges/BadgeSheet.vue`, `BadgeEarned.vue`; `server/api/badges/evaluate.post.ts`.
- **Adapt:** `friends.vue`, `leaderboard.vue`, `notifications.vue`, `useBadges.ts` (read only), `useNotifications.ts`.
- **Delete:** `useArtifacts.ts`, `ui/BadgeCard.vue`.
- **Logic:**
  - Badge rules run from `shared/catalog/badges.ts` on both client (progress display) and server (awarding).
  - Badge names via i18n.
  - Level-up is a toast plus a list item.
  - No friend-activity type; `quiz` type stays unused.
  - "Iedereen" only lists users who opted in.
- **Acceptance:** unit tests per badge rule (Infinity Saga 24, Multiverse needs 3 universes, Kenner needs 20 reads, Hoofdverhaal needs 61). Playwright with stubbed data: badge sheet, empty states.
- **Parallel:** badges (opus), notifications (sonnet), friends and ranking (sonnet).

### Phase 9: quiz + reviews
- **Screens:** soeRZ, qTbjQ/igbwv, lcvex, huoq6, DuUq6, review block of Jka4F.
- **Replace:** `app/pages/quiz/index.vue`.
- **Adapt:** `title/Reviews.vue`, `TitleRating.vue`, `useReviews.ts`, `useRatings.ts`, `server/utils/moderation.ts`, `server/api/reviews/*.ts`.
- **Logic:**
  - Only questions from watched titles; answers checked through `fn_answer_quiz`; retry gives no XP.
  - Review form has a "contains spoilers" checkbox.
  - The classifier also estimates `contains_spoilers` and never rejects on it. Clean reviews currently skip the classifier, so the estimate needs its own call.
  - Spoiler reviews collapse for viewers who have not seen the title or miss a later one.
- **Acceptance:** unit tests for unlocks and collapse rule. Playwright: locked phase shows "Kijk eerst …".
- **Acceptance (bundle):** the client build output (`.output/public`) contains no `"correct_index"`; quiz questions come from the database without that column, answers come back from `fn_answer_quiz`.
- **Parallel:** quiz (opus), reviews (opus).

### Phase 10: Ontdek + 3D
- **Screens:** u7ZLCF/gqSgh, LRGUI/nPwc3, o782P/gdXg9, zsPX2/f4RRnq, zEyZR, OJBCX/mqcvj, h8FzR.
- **Create:** `app/pages/explore/index.vue`, `explore/worlds.vue`, `explore/earth.vue`; `app/components/three/View3dSettings.vue`, `Unavailable.vue`; `app/composables/useWebglSupport.ts`.
- **Adapt:** `timeline/Universe.vue`, `UniverseScene.vue`, `planet/SolarSystemScene.vue`, `EarthGlobeScene.vue`, `LocationPanel.vue`, `ViewSettingsPanel.vue`, `useLocations.ts`.
- **Keep:** `usePlanetLayout`, `usePlanetMode`, `usePlanetSurface`, `usePointerGesture`, `useSceneInteraction`, `useEarthGlobe`, `useRenderStats`, `useWatcherSpawn`, `useFocusMode`, `dev/FpsOverlay.vue`.
- **Delete:** `app/pages/planet.vue` (moves to `explore/worlds`), `timeline/PlanetView.vue` and `planet/PlanetScene.vue` once folded in, seven of the nine layouts.
- **Logic:**
  - All 3D is lazy-loaded so three.js leaves the main chunk.
  - Settings per device: shape, movement, quality, prev/next, poster titles.
  - Reduced motion: camera jumps, stars and nebulae freeze.
  - Location text: safe base always, extended only after `spoiler_after_slug` or with the filter off.
- **Acceptance:** unit test for location visibility. Playwright: hub renders; WebGL disabled shows the fallback; main bundle contains no three.js.
- **Tier:** opus.

### Phase 11: easter eggs + multiverse
- **Screens:** kYhDT/CZjH4, xO0Xm, LYouF, EeSbg, kStpo, L023zT/sVENi, WLTrD.
- **Create:** `app/pages/explore/extras.vue`, `explore/multiverse/index.vue`, `explore/multiverse/[code].vue`.
- **Adapt:** `useEasterEggs.ts` (sync to the new table), `InfinityStone`, `SnapEffect`, `StanLeeCameo`, `WatcherDiscovery`, `TheWatcherSprite`, `useUniverses.ts`.
- **Delete:** `TheWatcher3D.vue` and the `watcherStyle` setting, if the scene does not need it.
- **Logic:** multiverse counts come from `multiverse-titles.json` and never count toward progress; locked branches show "Vrij na een titel in Fase X" without a name; snap shows only the message under reduced motion.
- **Acceptance:** unit test for branch unlock and universe counts (13/6/3/2/3). Playwright: locked branches leak no title names in the DOM.
- **Tier:** sonnet; the two halves are parallel.

### Phase 12: share, calendar, PWA
- **Screens:** U7KkSB, wWQXb, i008x, cErMu, NXThq, l7B34J.
- **Create:** `shared/ics.ts`, `app/composables/useShareCard.ts`, `useInstallPrompt.ts`; `app/components/share/ShareCard.vue`, `title/CalendarSheet.vue`, `home/InstallCard.vue`.
- **Adapt:** `nuxt.config.ts` PWA block (name, colours, orientation `any`, runtime caching for posters and fonts), icons in `public/`.
- **Logic:** share image rendered on canvas at 1080×1920 and 1080×1080 through the existing poster proxy, watched titles only; `.ics` with all-day VEVENT and VALARM one day before, plus Google and Outlook links; offline banner.
- **Acceptance:** unit test on the `.ics` output; Playwright: offline reload still shows the timeline.
- **Tier:** sonnet; all three parts are parallel.

### Phase 13: Android — SpoilerGuard + widget
> Superseded for SpoilerGuard by the user decision of 2026-11-27 (section 8): SpoilerGuard is only a link. The widget and plan reminders below still apply.
- **Screens:** ga4Vw, T3LI4R, eTuRM, Uo70z, cyArJ, CPlGQ.
- **Create:** `android/` via `cap add android`; local plugins `SpoilerGuardPlugin` and `WidgetBridgePlugin` with web stubs in `app/plugins/native/`; `app/pages/settings/phone-protection.vue`; `app/components/title/PhoneProtectionSheet.vue`.
- **Logic:**
  - Plugin methods `getStatus`, `upsertTitle`, `setWatched`, `removeTitle`.
  - Manifest `<queries>` entry.
  - All SpoilerGuard UI is hidden on web and iOS.
  - An empty download URL shows "Nog niet openbaar beschikbaar".
  - Widget shows next title, progress and next release; refreshes after each tick and daily.
  - Plan reminders as local notifications.
- **Acceptance:** typecheck with stubs. Playwright: three states driven by a stubbed plugin. Device check is manual.
- **Tier:** opus; plugin and widget are parallel. Blocked on open questions 1 and 5.

### Phase 14: admin
- **Screens:** v3Uh2X, xliJX, lIdMV, pbjJL, Yfw2L, zvSYE, Uy3WX, YwzuE, YVIR5, H4n9wU.
- **Adapt:** `app/layouts/admin.vue`, all 8 pages in `app/pages/admin/`, `admin/AuthGuard.vue` → route middleware, `admin/FormModal.vue`, `useAdmin.ts`.
- **Replace:** `admin/JsonForm.vue` with typed forms.
- **Create:** `app/pages/admin/titles/[id].vue`, `server/api/admin/overview.get.ts`, `server/api/admin/recaps/draft.post.ts`, `shared/schemas/editorialWarnings.ts`.
- **Logic:**
  - Hard validation on required fields, enums and formats.
  - Editorial rules (release year → phase) are warnings that still allow saving.
  - "Concept laten schrijven" reuses `summary/generate.post.ts` and always stores a draft.
  - Turning a feature flag off asks for confirmation.
  - Every write lands in the audit log.
- **Acceptance:** unit tests: Agent Carter "Pre-Phase 1" warns but saves; a bad enum is rejected. Playwright with stubbed API: flag confirm dialog.
- **Tier:** opus for titles and recaps, sonnet for the other pages; all pages are parallel.

### Phase 15: hardening
- Fill the 7 remaining locales (haiku).
- Accessibility pass with axe in Playwright (sonnet).
- Bundle budget check; remove `gsap` and `useScrollAnimation` if nothing uses them (sonnet).
- README (haiku).
- **Acceptance:** all four scripts green; no raw-text lint hits; no axe violations on the ten core screens.

## 6. Build-note coverage

| Note | Phase |
|---|---|
| Scrap `streak_7`, `binge_master`, streak XP, `streak` type; add `infinity_saga`, `multiverse` | 0 (xp), 1, 8 |
| Badge names via i18n | 8 |
| Privacy flags and "Iedereen" ranking | 1, 5, 8 |
| Locations: safe text + extended with `spoiler_after_slug` | 0, 1, 10 |
| Quiz per `title_slug`, only watched titles | 1, 9 |
| Agent Carter phase → Fase 2 | 0, 1 |
| Notifications: `level_up` toast + item, `quiz` unused, no friend activity | 1, 8 |
| Agent Carter saga; Infinity Saga badge counts 24 | 0, 1, 8 |
| Multiverse badge: 3 universes outside Earth-616 | 1, 8 |
| Count sources 68 / multiverse; Netflix and ABC stay | 0 |
| Reviews `contains_spoilers` and collapse | 1, 9 |
| Quiz distractors, data check, retry without XP | 0, 1, 9 |
| Multiverse branches: locked without title name | 11 |
| Hours are a lower bound (± 363) | 0, 2 |
| Dedup Fox and Sony into `multiverse-titles.json` | 0, 1 |
| Admin validation: hard vs warnings | 1, 14 |
| Moderation estimates `contains_spoilers` | 9 |
| Artifacts merged into badges, 17 total, Infinity Gauntlet, Web-shooters | 0, 1, 8 |
| Director and cast from TMDB credits | 3 |
| Retcon block visibility; Brand New Day note | 0, 3 |
| Recap default "Voor mij" (replaced by "Jouw verhaal", 2026-12-02) | 3 |
| Trailers: Trailer and Teaser only (recap clips curated, 2026-12-10) | 3 |
| Release-day hero without characters | 3 |
| `profiles`: `display_name`, username rules, avatar = poster | 1, 4, 5 |
| Notification preferences | 1, 8 |
| `plan_reminder` type, drop `streak` | 1, 6, 13 |
| Badge definitions (61, 3 universes, 20 recaps) | 1, 8 |
| Watch plan chain, Doomsday prerequisites, `watch_plans` | 0, 1, 6 |
| Direct jump-in | 1, 6 |
| Android widget | 13 |
| Sharing | 12 |
| Calendar | 12 |
| 3D settings and reduced motion | 10 |
| Admin recaps as draft | 1, 14 |
| `spoilerguard_url` (was `spoilerguard_download_url`) | 1, 13 |
| Recap after jump-in (opens "Wat vooraf ging" since 2026-12-02) | 6 |
| Feature flag confirmation | 14 |
| Brand: name Loregeek / LOREGEEK | 0 (user-facing only; rest is question 1) |
| Brand: Logo as inline SVG with `currentColor` | 0 |
| Brand: one environment per subdomain | 0 (`franchise.client.ts`) |
| Brand: theme axis as CSS variables on root | 0 |
| Brand: wordmark uses `font-brand`, headings `font-display` | 0 |
| Brand: motifs and per-franchise explore screen | Out of scope, not approved |
| Brand: franchise in the data model | Question 2 |
| Theme tokens (MCU column) | 0 |

## 7. Risks and open questions

1. **Renaming repo, packages, code and app id.** The plan renames only user-facing text and uses new `loregeek:` storage keys. The Android id `app.canonkeeper.mcu` must be settled before phase 13, because the widget and SpoilerGuard contract depend on it.
2. **Franchise in the data model.** The plan leaves `franchises` and `titles.franchise_id` untouched and reads only `universe_code`. The seed currently creates pseudo-franchises (`fox-xmen`, `ssu`, `blade-verse`) for multiverse titles, which mixes the two concepts.
3. **Content sign-off.** These are editorial and need your approval: the 8 Doomsday prerequisites, 49 spoiler-free location texts with their `spoiler_after_slug`, rewritten quiz distractors, the Brand New Day retcon note, and the retcon mention lists. Drafts can be produced in lane E.
4. **Content language.** Overviews, quiz, recaps and retcons are Dutch; locations are English; the default locale is English. The plan keeps content single-language in v1. Per-locale content would mean extra columns or files.
5. **SpoilerGuard receiving side.** The four intents must be built in the `spoiler-guard` repo first, and a status query needs a return channel. Phase 13 cannot finish without it.
6. **Existing user data.** The migration deletes streak XP and three badges, merges duplicate titles, and nulls invalid usernames and non-poster avatars. This is fine before launch; confirm there are no real users.
7. **Push delivery.** The plan builds in-app notifications plus Android local notifications for plan reminders. Remote push (FCM or Web Push) is not built; the tables are there for it.
8. **API host for the native app.** The Capacitor build is static and needs an absolute API base URL. Apple sign-in also needs provider setup on your side.
9. **Design conflicts, resolved as follows unless you object:**
   - The breakpoints note says 3 bottom tabs, the component has 4. Plan builds 4.
   - The quiz mock uses Mark Ruffalo as a distractor, the note forbids later actors. Plan follows the note.
   - The Components frame still mentions the old shield logo. Plan follows the brand note.
   - "First time per question" is read as first attempt only, so guessing cannot farm XP.

### Critical Files for Implementation
- /Users/ymaro/Private Projects/canon-keeper/supabase/migrations/20250101000000_initial_schema.sql
- /Users/ymaro/Private Projects/canon-keeper/data/mcu-titles.json
- /Users/ymaro/Private Projects/canon-keeper/app/composables/useTitles.ts
- /Users/ymaro/Private Projects/canon-keeper/app/pages/timeline.vue
- /Users/ymaro/Private Projects/canon-keeper/nuxt.config.ts
## 8. Decisions and review rules (added 2026-11-26)

### User decisions
- **Rename everything to Loregeek:** package name, Capacitor app id (`com.loregeek.mcu`), app name, storage keys (`loregeek:*`), PWA manifest, user-facing text. The repo folder itself is renamed last, at a quiet moment, because other sessions and the running dev server use the current path.
- **No real users** in Supabase: the migration may delete streak XP and the 3 dropped badges, merge duplicate titles and null invalid usernames/avatars.
- **Editorial content as drafts, user approves per block:** Doomsday prerequisites, 49 spoiler-free location texts with `spoiler_after_slug`, quiz distractors, Brand New Day retcon note, retcon mention lists. A test that depends on unapproved content is reported as "green on draft content".
- **Franchise = environment:** `franchises` becomes the environment list (mcu, later wizarding/fastfurious/starwars). `universe_code` keeps Earth-616/Fox/Sony/Raimi/Webb/Blade. The pseudo-franchises (`fox-xmen`, `ssu`, `blade-verse`, ...) are removed in the migration; multiverse titles get `franchise_id = mcu` plus their `universe_code`.

### MUST (review gate)
1. **Remote database gate.** The migration runs on the local stack only (`npx supabase`, Docker). Never `supabase db push`, `link`, or SQL against the remote project without explicit user approval in that session, after a backup/dump.
2. **Parallel lanes.**
   - One git worktree per lane (or serialize); never two agents in one working tree on overlapping files.
   - At most 2 headless E2E runs at the same time, each with its own port and its own buildDir (`.nuxt-e2e-<lane>`).
   - One review round = one phase = one commit on main after the lane merges; rounds go to the reviewer one at a time.

### SHOULD
3. **Badges are mode-independent.** Badge sets are fixed lists (Hoofdverhaal 61, Infinity Saga 24, Halverwege = 31 of Hoofdverhaal, artifact lists), whatever mode the user picks. `profiles.experience_mode` is only for display (friends "22 van 61") and syncing the mode.
4. **Account deletion and export.** Every new user table (`watch_plans`, `notification_preferences`, `push_subscriptions`, `quiz_answers`, `recap_reads`, `easter_egg_discoveries`) references the user with `on delete cascade`; `admin_audit_log.admin_id` uses `on delete set null`. The export route includes all of them. Phase 1 and phase 5 acceptance: the RLS script proves a deleted user leaves no rows.
5. **`title_rating_stats`** is a definer view exposing only `title_id`, average and count. Reviewer star ratings on review cards come through the service-role reviews route. Reviewer fields are limited to `display_name`, `username`, `avatar_url` (never `city`/`is_admin`).
- **Quiz answers stay server-side (phase 1).** `quizQuestions` and `spoilerTerms` live in `server/data/quiz.ts` (seed, server routes, tests), never in `app/`.
- **Bundled on purpose:** location extended descriptions (`locations.json` `description`) and recaps (`context-summaries.json`) ship in the client bundle via `app/data/catalog.ts`. They are spoilers, not secrets: the UI shows them only when the spoiler rules allow (`locationTexts`, recap visibility).

### SMALL
6. The `correct_index` column grant makes `select('*')` on `quiz_questions` fail for clients: the quiz composable selects explicit columns, covered by a test.
7. Phase 0 proceeds with content as drafts; do not report the quiz spoiler-term test as green on unapproved distractors without saying so.

### Review decisions after phase 2
- **Phase 10:** the List/3D toggle returns on /timeline per the approved frames ("Mobile · Tijdlijn 3D · Viewport galaxy", OJBCX/mqcvj "TIJDLIJN | Lijst | 3D"). The 3D timeline is a view of the timeline; Ontdek hosts worlds and earth.
- **Phase 14:** DB overlay of the catalog together with admin; bundled data stays the offline fallback. Acceptance: an admin edit to a title shows in the app after reload.
- **Phase 15 (if cheap):** the empty state names the active filter ("Geen series in Fase 1"), as in the frame.
- **Sync rule:** pending local changes always win on sync (latest user intent); watched-wins applies only to the guest-to-account merge.

### Decisions in phase 5
- **Journey complete (G9cbK / S1ndWV):** complete = all 61 Hoofdverhaal (`in_depth`) titles watched, whatever mode is active; skipped titles do not count. The screen opens once, right after the tick that completes it on this device (`app/plugins/journey-complete.client.ts`, rule in `shared/catalog/journey.ts`, flag `loregeek:journey-complete-shown`); a sync or reload with a finished journey never opens it. The profile links to `/journey-complete` while the journey is complete.
- **Delete account:** the frame's single button is kept, but it stays disabled until the user types their username (e-mail when there is none); the server checks the same rule (`shared/account.ts`) before deleting the auth user. ON DELETE CASCADE removes every user row; the client then signs out locally and clears all `loregeek:*` keys.
- **Privacy toggles** live in Settings (as in zJDEI / FXCI5), not in profile edit.
- **Settings and data/delete are pages** (`/settings/data`, `/settings/delete-account`) instead of sheets, so they have a URL and work with the back button.
- **Deferred:** notification settings row (phase 8), "Spoilers op je telefoon" row (phase 13, Android only; web shows the Android-only note), badge earned dates and "Alle 17 badges" link (phase 8), community counts (phase 8).

### Decisions in phase 8
- **Awarding is server-side only:** `POST /api/badges/evaluate` evaluates `shared/catalog/badges.ts` against the database (watched progress, `recap_reads`, `easter_egg_discoveries`, rule JSON from `badges`) and inserts missing `user_badges` with the service role (`ON CONFLICT DO NOTHING`, so the trigger's 200 XP and badge notification happen once). The client calls it after each accepted progress/anchor change (debounced 800 ms), after recap reads and after an extra is found; client-side evaluation is display only. Guests see progress and a sign-in prompt.
- **Spoiler-safe badge sheet:** the "next title" line appears only for badges whose public text already names the set (`BADGES_WITH_PUBLIC_SET`); Darkhold, Tesseract and Infinity Gauntlet only list watched titles plus counts, and their how-to text never names the titles.
- **XP display:** `profiles.xp_total` plus the optimistic delta of watch changes the server has not counted (pending, or sent but not refetched); every pending change remembers the status the server knew (`from`). After each flush the profile is refetched; a higher level shows a toast (the `level_up` list item comes from `fn_recalc_xp`).
- **"Hier ben je" offline:** for accounts the anchor is cached in the per-account progress cache and queued like progress (`progress.setHere`, sent by `flushPending`); `useHereAnchor` reads that local value, so "Hier ben je" works offline.
- **Sign-out on a shared device:** every `loregeek:*:<userId>` key is removed (progress, plan, badges); device preferences, guest state and the catalogue overlay stay. Pending changes are flushed first; when some are still unsent, a confirmation shows "Je hebt nog N wijzigingen die niet zijn opgeslagen".
- **Desktop Community (W4fQ4r)** is `/friends` at ≥ 1200 px (friends left, ranking card right); `/leaderboard` stays the standalone ranking (nj606).
- **Deferred:** remote push delivery (the switch only stores `push_enabled`), "Deel dit" on the badge celebration (phase 12 sharing), guest recap reads (not tracked locally), friend request rows show `@username` instead of level and "22 van 61" (`fn_friend_profiles` only returns progress for accepted friends).

### Review decision after phase 8
- **Easter egg discoveries are client-reported on purpose.** `easter_egg_discoveries` is insertable by the user, so someone could insert `the_watcher` and earn De Watcher (+200 XP) without finding it. Discoveries happen client-side by nature; the impact is one badge and 200 XP. This is a conscious choice, not a bug.

### Decisions in phase 9
- **No "correct_index" in the client:** `fn_answer_quiz` returns `{ correct, correct_option, first_attempt, xp_awarded }` (the jsonb key was renamed in the phase 1 migration, local stack only). The client selects `QUIZ_INDEX_COLUMNS` / `QUIZ_QUESTION_COLUMNS` (`shared/catalog/quiz.ts`); question text is fetched only for unlocked question ids. `tests/e2e/bundle.spec.ts` greps the lane's static build for `correct_index` and every question text on each E2E run. Offline there is no quiz (nothing bundled).
- **Quiz hub per main phase (soeRZ):** questions unlock per watched title; a locked phase and the result screen name exactly one unwatched title, the first title with questions in that phase (release order). Guests see the hub with a sign-in bar; Start leads to login, the round (`/quiz/[phase]`) requires an account. "Opnieuw" restarts the round; XP only counts when the server reports a correct first attempt.
- **Reviews route:** `GET /api/reviews?slug=` (guests have no slug → id map) returns `{ title_id, reviews, total, stats }`; no user ids; reviewer fields `display_name`, `username`, `avatar_url` plus the reviewer's own star rating (service role); stats from `title_rating_stats`.
- **Spoilers:** the frame's "Bevat spoilers over latere titels" control is a switch. `contains_spoilers` = switch OR classifier estimate; every review that passes the hard-reject heuristics gets one classifier call for status + estimate (hardening 2; before that clean reviews were auto-approved with a separate estimate call); without an API key the estimate is null and only the switch counts; `reviews.moderation` stores both. Spoilers never reject. A spoiler review collapses per `shouldCollapseReview` REGARDLESS of the viewer's spoiler-filter setting (reviewer decision); the author's own review never collapses.
- **Rating and reviewing need a watched title:** the title page shows the rating card and "Schrijf een review" only for watched titles (otherwise one line "Markeer als gezien om een cijfer of review te geven"). `POST /api/reviews` returns 403 without a watched progress row, and the `trg_ratings_require_watched` trigger on `ratings` denies client writes for unwatched titles (check-rls covers both cases).
- **Placement on the title page:** watched title → rating card and reviews right after the status (Jka4F); released but not watched → after synopsis and cast, before "Hoort bij"; upcoming titles → none.
- **Badge labels:** `hyphens-auto` + `break-normal` instead of `break-words` (`<html lang>` comes from the i18n plugin), so "Hoofdverhaal uit" hyphenates as HOOFDVER-HAAL at 390 instead of breaking mid-word.
- **Deferred:** a quiz entry point (Ontdek, phase 10; until then the desktop breadcrumb reads "Naar de quiz" instead of "Ontdek"); paging beyond the 50 newest reviews ("Toon alle N reviews" expands the loaded list); the review "⋯" menu has one action (report, with a confirmation).

### Decisions in hardening 2 (server/security)
- **AI spend:** `POST /api/summary/generate` validates its body with Zod, claims a slot in `ai_requests` through `fn_claim_ai_request` (per user, 24 h, `runtimeConfig.aiDailyQuota`, default 20) before any model call, and shares one promise between identical concurrent requests (same cache key, per instance). Over quota: 429 `ai_quota_exceeded`. Cache hits and the no-key fallback never claim.
- **Reviews are server-only:** clients have no grants on `reviews`; `GET /api/reviews/mine` and `DELETE /api/reviews/:id` replace the direct own-row read/delete. Reports only for approved reviews, max 20 per user per day, response `{ reported: true }`.
- **Review rate limit is atomic:** `fn_claim_review_submission` counts and logs under a per-user advisory lock.
- **Moderation:** heuristics only reject; everything else gets exactly one classifier call. Without an API key every such review is `flagged` for manual review.
- **Error bodies:** public routes return `{ statusCode, message, data: { code } }` with codes from `server/utils/errors.ts`; raw database messages only go to the server log.
- **TMDB proxy:** only tmdb ids from the bundled catalogue (`server/utils/tmdbCatalog.ts`); `TMDB_READ_TOKEN` as Bearer, `TMDB_API_KEY` only as fallback; errors never carry the URL. `GET /api/tmdb/:id` was unused and is removed.
- **CORS on `/api/*`:** allowlist `https://localhost`, `capacitor://localhost`, `NUXT_WEB_ORIGIN` (and the origin of `NUXT_PUBLIC_API_BASE`); preflights 204/403; `/api/poster/*` keeps `*`.

### Review decision after hardening 2
- **SpoilerGuard sync record on sign-out:** `loregeek:spoilerguard-synced` is kept until its title list is empty. Sign-out wipes the account's watched state but keeps the list of synced titles, so the next sync resends everything and removes what is no longer wanted. Hard-deleting it would orphan blocks in SpoilerGuard, because the sync only sends changes. The kept data is the list of synced titles, not the watch history.
- **Unknown API paths** return a 404 JSON error (`server/api/[...].ts`) instead of the SPA page.

### User decision 2026-11-27: SpoilerGuard is a link
- **SpoilerGuard is a separate product with its own website.** Loregeek links to the SpoilerGuard website; no data is exchanged. People choose there between the browser extension and the Android app.
- **One block, every platform** (web, Android, iOS), in `app/components/settings/SpoilerGuardSheet.vue`: the copy "SpoilerGuard blokkeert spoilers in je hele browser of op je Android-telefoon. Kies op de website wat bij je past: browserextensie of Android-app." and a secondary "Naar SpoilerGuard" link (new tab / system browser, `rel="noopener noreferrer"`). Empty URL: "Binnenkort beschikbaar", no link.
- **Where:** Settings > Spoilers, row "Spoilers buiten Loregeek" (opens the sheet); onboarding step 4, one muted line with the link under the filter choice (never the primary action). The title page row "Spoilers op je telefoon" is removed, to keep the title page focused.
- **URL:** `app_config.spoilerguard_url` (renamed in place in the redesign migration, which never ran remotely), read once per session by `useSpoilerGuardUrl`; admin validation is "empty or https".
- **Removed:** the native `SpoilerGuardPlugin` and its ContentProvider contract (`docs/spoilerguard-contract.md`), the manifest `<queries>`, the signing-certificate pin and the `spoilerGuardCertSha256` build property, the sync and batching, the phone-protection store, composable, status page and states, the keyword sheet and title row, and the sign-out handling of `loregeek:spoilerguard-synced`. Existing installs drop that key and `loregeek:phone-protection` once on start (`removeRetiredKeys` in `app/utils/storage.ts`, run by the settings store hydrate). This replaces the phase 13 SpoilerGuard plan, open question 5 and the hardening 2 review decision on the sync record.
- **Kept:** `WidgetBridgePlugin`, the home-screen widget and the local plan reminders.

### User decision 2026-11-27: Watcher glow exception
- The Watcher hides as a dark silhouette with two small additive eye lights and soft nebula-tinted haze; pointer hover or keyboard focus on him (or his button) brings his own lights up and thins the haze. The eye lights and haze are additive "glow", which the no-glow rule otherwise forbids. The user explicitly accepted this as an exception for the Watcher only (it recreates the hide-and-seek feel of the old app). Everything else keeps the no-glow rule.

### Decision 2026-11-28: the Watcher bust
- **Hidden bust with hover reveal stays.** It follows the user's own design (.pen section "DE WATCHER · BUSTE IN DE SCÈNE", note U6UptF): nearly black, half dissolved in theme-coloured mist, thin rim, weak eyes; brighter on hover or focus. The eye lights and mist use additive blending as a **deliberate exception to the no-glow rule**, limited to this easter egg and the hidden stones. The UI itself stays glow-free.
