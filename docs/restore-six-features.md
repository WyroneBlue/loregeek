# Loregeek: restore plan for six dropped features

Status: plan only. Nothing in the repo was changed. All findings are code-confirmed by reading the
current tree (branch `main`, HEAD `6ab33bd`) and the old app (`1403ab2`); nothing was run or
verified live. Paths are relative to `/Users/ymaro/Private Projects/loregeek`.

Note: while this plan was written, another session changed `app/components/timeline/Universe.vue`,
`app/stores/view3d.ts`, `app/utils/storage.ts` and all nine `i18n/locales/*/timeline.json` in the
working tree. The line numbers below for `Universe.vue` were read before those edits and may have
shifted; re-check them before building items 4 and 6.

Shared conventions for every item:

- Code in English. User-visible text in `i18n/locales/<code>/<feature>.json` for all 9 locales
  (en, nl, es, pt, it, tr, ar, zh, ja). `tests/unit/i18n.parity.test.ts` fails when a key or a
  placeholder is missing in any locale, so every new key lands in all 9 files in the same commit.
- Spoiler rule of the product: covered content is **not rendered** (not blurred), see
  `app/composables/useSpoilerFilter.ts:1-10`. Pure rules live in `shared/catalog/spoilers.ts`.
- Existing sheets are reused: `UiResponsiveSheet` (sheet below 1200 px, dialog on desktop),
  `TitleTrailerSheet`, `TitleRecapSheet`, `UiSheet`, `usePopover` + `lg-popover` motion.
- No migration is needed for any of the six items in the recommended variants.

---

## 1. AI recap ("Previously on", written by Claude)

### Current state
- `app/components/title/RecapSheet.vue:1-113`: three levels, per-title fixed texts, no server call.
- `app/composables/useRecap.ts:15-22,52-62`: texts come from the bundled
  `data/context-summaries.json` (21 entries, 20 with text, **all Dutch**, so every other locale
  reads Dutch recaps today).
- `shared/catalog/recap.ts:14,55-78`: "Voor mij" = at most `FOR_ME_LIMIT = 2` watched titles that
  have a recap.
- `server/api/summary/generate.post.ts` still exists and is **called by nobody** (only docs and
  tests reference it). Quota and dedupe are in place: `claimAiRequest` (`:236`),
  `server/utils/aiQuota.ts`, `fn_claim_ai_request` (migration `20261127000000:1242`), default 20 per
  user per 24 h (`nuxt.config.ts:96`). Cache table `generated_recaps` (server only).
- Model: `RECAP_MODEL = 'claude-sonnet-5'` (`server/utils/recapAi.ts:9`), `thinking: disabled`
  (`:36`). The review classifier uses `claude-haiku-4-5` (`server/utils/moderation.ts:60`).
- Old client: `1403ab2:app/components/title/PreviouslyOn.vue` (auto-generated on mount, scope tabs,
  login prompt, fallback note).

### Gaps between the old route and today's design (must be fixed before wiring it up)
1. **Scope semantics.** Route `for-me` = one-line reminders of seen titles plus the **full text of
   missed (unwatched) titles** (`generate.post.ts:95`, prompt `:205-216`). Today's "Voor mij" is
   watched-only (`recap.ts:67-71`, footnote `recapNoteKey` `:98-101`). As is, the route would put
   unwatched content under "Bevat alleen titels die je al hebt gezien".
2. **Direct prerequisites only** (`generate.post.ts:68-78`); the client uses the recursive chain
   (`recap.ts:57`).
3. **Model knowledge can leak.** System prompt says "You are an MCU expert" (`:194`) and never
   limits the model to the supplied facts.
4. **Empty or refused output is cached.** `writeRecapText` returns `''` when there is no text block
   (`recapAi.ts:40`); the route upserts it into `generated_recaps` without checking
   (`generate.post.ts:253-269`). `stop_reason` (`refusal`, `max_tokens`) is never read.
5. **Progress race.** The route reads `progress` from the database (`:84-88`); the client may hold
   unsent ticks. The quiz already solves this with `progress.flushPending()`
   (`app/pages/quiz/[phase].vue:241`).

### Target behaviour
- The sheet keeps its three levels and the fixed per-title texts as the instant default (guests,
  offline, no key).
- New block at the top of the **"Voor mij"** level: "Jouw verhaal tot nu toe" with a button
  "Schrijf mijn recap". On click: one flowing story in the UI language, built from the published
  recaps of **watched** titles in the recursive prerequisite chain of the target (direct
  prerequisites first, then by recency, capped at 8 titles), no longer limited to two titles.
- States: idle (button), loading (skeleton + "wordt geschreven"), ready (story + note "Door AI
  geschreven op basis van onze recaps van titels die je zag" + the per-title list below), fallback
  (list only + a quiet note), quota (429 `ai_quota_exceeded`: "Daglimiet bereikt, morgen weer"),
  error with retry, guest (one line with a sign-in link), offline (block hidden).
- Explicit button instead of the old auto-generate: protects quota and spend. The result is kept
  in session state per `slug + level + locale + watched-hash`, so reopening shows it at once.
- "Gedetailleerd" and "Alleen gemist" stay fixed-text in this round (decision 1).

### Server changes
- `shared/schemas/recapRequest.ts`: body becomes `{ title_id, level: 'for_me' | 'detailed' |
  'missed', locale }`; drop `mode` (`per-title` is what the fixed list already shows). The server
  maps `level` to the existing `generated_recaps.scope` values (`for-me`, `detailed`,
  `missed-only`), so the check constraint (`20260706140000_recap_scope.sql`) stays untouched.
- `generate.post.ts`: recursive chain; for `for_me` covered = chain ∩ watched ∩ has published text;
  never the target title's own recap; the watched set comes **only** from `progress` in the
  database (the client sends no list). Hash input gets a version prefix (`v2:<level>:<ids>`), so
  rows written with the old semantics can never match.
- Prompt: "Use only the facts listed below. Do not add events, characters or outcomes from your own
  knowledge. Never mention titles that are not listed." Keep the 350-word cap.
- `server/utils/recapAi.ts`: return `{ text, stopReason }`; treat `refusal`, `max_tokens` and empty
  text as a failure (existing catch returns the curated fallback, nothing is cached).
- Optional global breaker: count `ai_requests` of the last 24 h with the service role and fall back
  to curated text above `runtimeConfig.aiGlobalDailyCap` (no migration). The per-key monthly cap in
  the Anthropic Console stays mandatory (`docs/release-checklist.md:46`).

### Model recommendation
- Viewer recaps: **`claude-haiku-5-5`** ($0.10 / $0.50 per MTok; `claude-sonnet-5` is $2 / $10).
  A recap is roughly 1.5k tokens in and 600 out: about $0.0005 on Haiku 5.5 against $0.009 today.
  At the full quota of 20 per day that is about $0.01 per user per day.
- `thinking: { type: 'disabled' }` stays valid on Haiku 5.5 at effort `high` or lower (its default
  is `medium`), so the current call shape keeps working.
- Do **not** move this code to `claude-sonnet-5-5` unchanged: `thinking: disabled` returns a 400
  there (it needs `{ type: 'between_tools' }`).
- Haiku 5.5 has no server-side refusal fallback: the `stop_reason` guard above is required.
- The system prompt is far below the minimum cacheable prefix, so prompt caching brings nothing;
  the `generated_recaps` table is the cost lever (a cache hit claims no quota).
- Admin drafts (`server/api/admin/recaps/draft.post.ts`) share `writeRecapText`: split the constant
  (`RECAP_MODEL` viewer, `RECAP_DRAFT_MODEL` admin) and leave the admin model as it is.
- Out of scope, worth a ticket: `moderation.ts:60` still uses `claude-haiku-4-5` ($1 / $5).

### Files
`shared/schemas/recapRequest.ts`, `shared/catalog/recap.ts` (pure `aiRecapSources`),
`server/api/summary/generate.post.ts`, `server/utils/recapAi.ts`, `app/composables/useRecap.ts`
(new `useAiRecap`), `app/components/title/RecapSheet.vue`, `nuxt.config.ts` (optional cap),
`i18n/locales/*/title.json`, `docs/build-plan.md` (decision note).

### i18n keys (`title.json`, under `recap.ai`)
`heading`, `generate`, `loading`, `note`, `sources` ("Based on {n} titles"), `fallback`, `quota`,
`error`, `retry`, `signIn`, `signInAction`.

### Spoiler rule
AI text exists only on "Voor mij"; its inputs are published recaps of titles the **database** says
the user watched; the target title is never an input; the prompt forbids outside knowledge; drafts
never reach the prompt (already so, `generate.post.ts:139-141`).

### Tests
- Unit `tests/unit/recap.ai.test.ts`: source selection (watched only, recursive, cap, target
  excluded), hash versioning, body schema.
- Unit (server, style of `tests/unit/hardening2.server.test.ts`): claim before the model call, cache
  hit claims nothing, refusal / truncated / empty output is not cached, prompt carries the
  "only these facts" line.
- E2E `tests/e2e/recap-ai.spec.ts`: signed-in stub + mocked route: button, story, per-title list
  still there; 429 shows the quota line; guest sees the sign-in line; request body carries no
  watched list.
- RLS: nothing new (`scripts/check-rls.ts:374-386,417` already cover `ai_requests` and
  `generated_recaps`).

Migration: no. Effort: **M**.

Risks: only 20 of 98 titles have a published recap, so stories stay thin until content grows
(optional: also feed the bundled `overview` of watched chain titles without a recap); the sheet
reads the **bundled** recaps while the route reads `context_summaries` in the database, so the two
can differ after an admin publish; hallucination despite the prompt.

---

## 2. Retcon links between titles

### Current state
- `data/retcons-seed.json`: 11 entries, parsed at `app/data/catalog.ts:47`, seeded at
  `scripts/seed.ts:122-127` into `retcons` (public read). **No importer** in `app/`, `server/` or
  `shared/`.
- Of the 11: 5 point at multiverse titles, 5 link two Earth-616 titles, 1 is a self-reference
  (`ms-marvel` → `ms-marvel`) that duplicates that title's `retcon_notes`.
- Title page: `TitleRetconNote` at `app/pages/title/[slug].vue:94`, gated by `isRetconVisible`
  (`shared/catalog/spoilers.ts:12-16`, used at `[slug].vue:386`).
- Descriptions are Dutch free text in the data file (same for the 15 `retcon_notes`).
- Old app: "caused by / causes" block (`1403ab2:app/pages/title/[slug].vue:74-92`) and a tag on
  cards (`1403ab2:app/components/ui/RetconTag.vue`).

### Target behaviour
- Title page: the "Later aangepast" card gets two lists under the note: **"Aangepast door"**
  (this title is the affected one: link to the source title + description) and **"Past aan"**
  (this title is the source: link to the affected title + description).
- Timeline rows: a small "Later aangepast" tag in the meta area (same place and weight as the
  missed / queued tags, `TitleRow.vue:46-56`), only when at least one note or link of that title is
  visible to this viewer.
- Source: the bundled `retcons` array (works for guests and offline). The `retcons` table and the
  seed stay as they are.

### Spoiler rule
A link shows only when **both** its source and its affected title are watched (plus any
`mention_slugs`), independent of the spoiler-filter setting, exactly like the note. The tag follows
the same rule, because the tag alone already says "a later title changes this". Hidden links are
not rendered.

### Data / schema
- `shared/schemas/retcon.ts`: optional `mention_slugs` (default empty) for descriptions that name a
  third title. No migration (`seedMapping.ts:83-90` ignores the field).
- Remove the `ms-marvel` self-reference from `data/retcons-seed.json`.
- Text language: decision 2.

### Files
`shared/catalog/spoilers.ts` (`visibleRetconLinks`, `hasVisibleRetcon`), `shared/schemas/retcon.ts`,
`data/retcons-seed.json`, `app/components/title/RetconNote.vue` (or a sibling `RetconLinks.vue`),
`app/pages/title/[slug].vue:94,386`, `app/composables/useTimeline.ts:29-39,122-125`,
`app/components/timeline/TitleRow.vue`, `i18n/locales/*/title.json`, `i18n/locales/*/timeline.json`.

### i18n keys
`titlePage.retcon.changedBy`, `titlePage.retcon.changes`, `titlePage.retcon.linkLabel`,
`timeline.row.retcon`; with decision 2 = translate: `titlePage.retcon.items.<source>__<affected>`
(10 keys).

### Tests
- Unit, extend `tests/unit/title.spoilers.test.ts`: both watched → visible; one missing → hidden;
  multiverse target; tag flag; data test that every retcon slug exists and no self-reference is left.
- E2E, extend `tests/e2e/home-title.spec.ts`: guest ticks Homecoming and No Way Home → Homecoming
  shows "Aangepast door Spider-Man: No Way Home" as a link, the row shows the tag; with only
  Homecoming ticked the text is absent from the DOM.
- RLS: nothing new.

Migration: no. Effort: **S** (plus translations).

Risks: 10 links is little content; Dutch-only data text if decision 2 goes the other way.

---

## 3. Cast photos and character names

### Current state
- `server/utils/tmdb.ts:16` `CAST_LIMIT = 5`; `:111-121` `names()`; `:123-128`
  `TmdbCredits.cast: string[]`; `:136-157` three fetch paths (movie, season, series).
- `server/api/tmdb/[tmdbId]/credits.get.ts`: cached 24 h, key `credits:<id>:<type>:<season>`.
- `app/composables/useTMDB.ts:10-14,26-36`: `cast: string[]`, `parseCredits`.
- `app/pages/title/[slug].vue:191-196`: one line of names under `UiSpoilerCover`.
- Visibility `isCastVisible` (`spoilers.ts:118-120`): filter off, watched, "Hier ben je" or revealed.
- `fetchTmdbTitle` (`tmdb.ts:99-102`) already reads `character` and `profile_path` for enrichment.
- CSP already allows TMDB images (`shared/securityHeaders.ts:71`); the TMDB notice exists
  (`i18n/locales/en/profile.json:98`).
- Old UI: `1403ab2:app/components/title/CastCarousel.vue`.

### Target behaviour
- `cast: Array<{ name: string, character: string | null, profile_path: string | null }>`, up to 10.
- New `app/components/title/CastList.vue`: horizontal scroller on mobile, wrapping grid on desktop;
  photo (TMDB `w185`), actor name, character line; neutral placeholder when there is no photo or
  the image fails (`hideBrokenImage`); `loading="lazy"`; fixed image box so nothing shifts.

### Spoiler rule (three tiers, new pure function `castDetail`)
| Viewer state | Shown |
|---|---|
| Watched, or spoiler filter off, or revealed with "Toon toch" | photos, names and characters, up to 10 |
| "Hier ben je" title, not watched | top 5 photos and actor names, **no character names**, one muted line "Rollen zie je nadat je de titel hebt gezien" |
| Later unwatched title | whole section under the existing synopsis cover (unchanged) |

Today the "Hier ben je" title already shows 5 actor names, so tier 2 is no regression. Character
strings are never rendered for an unwatched title unless the user reveals it.

### Server and caching
- Map `name`, `character`, `profile_path`; accept a path only when it matches
  `^/[A-Za-z0-9_-]+\.(jpg|png)$`; the client builds the URL (`app/utils/images.ts`).
- New cache key prefix `credits:v2:` (Nitro would otherwise serve the old shape for 24 h);
  `parseCredits` accepts both shapes during the switch.
- No database change; nothing is stored.

### Files
`server/utils/tmdb.ts`, `server/api/tmdb/[tmdbId]/credits.get.ts`, `app/composables/useTMDB.ts`,
`shared/catalog/spoilers.ts`, `app/composables/useCastVisible.ts`,
`app/components/title/CastList.vue` (new), `app/pages/title/[slug].vue:191-196`,
`app/utils/images.ts`, `i18n/locales/*/title.json`.

### i18n keys
`titlePage.cast.as` ("as {character}"), `titlePage.cast.rolesHidden`, `titlePage.cast.listLabel`.

### Tests
- Unit: `castDetail` matrix in `tests/unit/title.spoilers.test.ts`; `parseCredits` old and new
  shape and path validation in `tests/unit/title.logic.test.ts`; server mapping for the three paths.
- E2E, extend `tests/e2e/home-title.spec.ts` (`:105`, `:183` already assert the cast): watched Thor
  shows cards with a character; "Hier ben je" shows 5 names and no character text in the DOM; a
  later title stays covered; a failing image shows the placeholder. `tests/e2e/a11y.spec.ts` for
  the list.
- RLS: nothing.

Migration: no. Effort: **M**.

Risks: TMDB billing order can put a surprise actor in the top 5 of an unwatched title (photo and
name only, same exposure as today's names); more third-party image requests on the title page.

---

## 4. Quick actions from the list and the 3D view

### Current state
- `app/components/timeline/TitleRow.vue:13-59`: link + `UiStatusCheck`, nothing else.
- `app/components/timeline/Universe.vue:162-170` (mobile selected card: link + check) and
  `:336-344` (desktop dock: "Markeer als gezien" + "Open").
- Title page has everything: queue / skip toggles (`TitleActions.vue:35-53`), status change with
  toasts (`[slug].vue:505-529`), trailer (`:223-230`), recap (`:221`, row condition `:142`).
- `useTimeline.toggleWatched` (`useTimeline.ts:193-204`) duplicates part of that toast logic.
- Old: Skip / Trailer / Recap buttons on every card and one synopsis line on desktop
  (`1403ab2:app/components/timeline/TimelineCard.vue:39-76,127-176`); old 3D panel had Skip,
  Trailer and "Previously On" (`1403ab2:app/components/timeline/Universe.vue:268-334`).

### Target behaviour
- One shared action set, defined once as a pure function `quickActionsFor(title, status, recap)`:
  Queue / Remove from queue, Skip / Unskip, Trailer, "Wat vooraf ging", Open title. Upcoming
  titles: Queue and Trailer only (mirrors `TitleUpcomingPanel`).
- **List rows:** a "⋯" icon button (44 px target, muted) after the status circle. Desktop: popover
  menu (`usePopover`, `lg-popover`). Below 1200 px: `UiSheet` with the same items as large rows.
  Long-press on touch may open the same sheet as a shortcut, never as the only way in.
- **3D mobile panel:** the same "⋯" inside the selected-title card (`Universe.vue:157-171`); the
  panel height does not change, so scene insets and framing stay as they are.
- **3D desktop dock:** three icon buttons with tooltips (Skip, Trailer, Recap) next to
  "Markeer als gezien" and "Open" (`:336-344`), same tooltip pattern as the camera rail.
- **Sheets:** exactly one `TitleTrailerSheet` and one `TitleRecapSheet` per page (timeline list and
  Universe), driven by a target slug; never one per row.
- **Shared logic:** move `setStatus` + toast texts out of `[slug].vue:505-529` into
  `app/composables/useTitleStatusActions.ts`; title page, list and 3D all use it.
- Desktop synopsis line: decision 3.

### Spoiler rule
The menu holds actions only, no synopsis. "Wat vooraf ging" appears under the same condition as on
the title page (`status !== 'watched' && hasRecap && rowLevel`), so it never falls back to
"Gedetailleerd". A synopsis line, if chosen, renders only when `!isCovered(slug)`.

### Files
`app/components/timeline/TitleRow.vue`, `app/pages/timeline.vue`,
`app/components/timeline/Universe.vue`, `app/pages/title/[slug].vue` (use the shared composable),
new `app/components/title/QuickActionsMenu.vue`, new `app/composables/useTitleStatusActions.ts`
and `useQuickActions.ts`, `app/composables/useTimeline.ts:193-204`,
`i18n/locales/*/timeline.json`.

### i18n keys
`timeline.row.more` ("More actions for {title}"), `timeline.quick.title`, `timeline.quick.recap`.
Reuse `titlePage.actions.*`, `titlePage.links.trailer` and `titlePage.toast.*` for the rest.

### Tests
- Unit `tests/unit/quickActions.test.ts`: item matrix per status and release state; toast key per
  transition.
- E2E `tests/e2e/timeline.spec.ts`: ⋯ → Skip changes the counter denominator and shows the undo
  toast; Trailer opens `trailer-sheet`; Recap opens `recap-sheet` on `for_me`; keyboard (Enter,
  arrows, Esc returns focus); 390 px opens the sheet. `tests/e2e/timeline-3d-v2.spec.ts`: dock
  buttons, and `data-scene-insets` unchanged on mobile. `tests/e2e/a11y.spec.ts` and
  `tests/e2e/jump-tooltips.spec.ts` for the new controls.
- RLS: nothing.

Migration: no. Effort: **M to L** (three surfaces plus the refactor).

Risks: two 44 px targets side by side on a 390 px row; one shared menu instance must anchor to the
pressed row (98 rows); the poster view-transition and list motion must not regress.

---

## 5. Quiz over all phases and saved totals

### Current state
- Hub `app/pages/quiz/index.vue:35-63`: one card per main phase, from `phaseQuizSummaries`
  (`shared/catalog/quiz.ts:147-172`).
- Round `app/pages/quiz/[phase].vue:166-169` accepts only a phase number; `roundQuestions`
  (`quiz.ts:182-195`) returns every unlocked question of the phase in title order.
- Server rules: `fn_answer_quiz` (migration `20261127000000:916-968`) refuses unwatched titles and
  gives 25 XP only for a correct first answer; first answers are stored in `quiz_answers`
  (`:509-516`, read-own policy `:1471-1474`, no client writes; `scripts/check-rls.ts:214-250`).
- `fetchAnsweredIds` exists and is unused (`app/composables/useQuiz.ts:42-46`).
- `quiz_scores` is a leftover from the first schema (`20250101000000:239-253`): users may insert
  their own rows, the app never reads or writes it.
- Content: 35 questions over 27 titles, phases 1 to 5.
- Old: "Alle fases" = shuffle, 10 questions; totals in `localStorage` counting every answer
  (`1403ab2:app/pages/quiz/index.vue`).

### Target behaviour
- Hub: a totals strip (Beantwoord, Goed, Score %) above the cards, then an **"Alle fases"** card,
  then the phase cards.
- Route `/quiz/all` on the same page file (param `all`). Round: unlocked questions from every
  phase, unanswered ones first, seeded shuffle, capped at 10. "Opnieuw" replays the same set.
- Rules unchanged and enforced by the server: watched titles only, no XP on a retry or on a
  question answered in any earlier round (same question id, same `quiz_answers` row).
- Result line names exactly one unwatched title (the first one with questions in release order).
- Guests: card visible, Start leads to login, totals hidden.

### Totals storage (decision 4)
Derive from `quiz_answers`: answered = row count, correct = `first_correct` count, score =
correct / answered. One read-own query, no migration, cannot be forged, same on every device,
consistent with XP. The meaning is "first attempts" (the old app counted every answer).
Not recommended: `quiz_scores` (client-insertable, so forgeable). Dropping that table is a separate
cleanup (touches `scripts/check-rls.ts:79,436` and `shared/account.ts:29`).

### Files
`shared/catalog/quiz.ts` (`mixedRoundQuestions`, `quizTotals`, seeded shuffle, all-phase summary),
`app/composables/useQuiz.ts` (`fetchAnswerStats`), `app/pages/quiz/index.vue`,
`app/pages/quiz/[phase].vue:166-169,200-209,244,322-326`, `app/utils/quizCopy.ts`,
`i18n/locales/*/quiz.json`.

### i18n keys (`quiz.json`)
`quiz.all.title`, `quiz.all.status`, `quiz.all.startLabel`, `quiz.totals.label`,
`quiz.totals.answered`, `quiz.totals.correct`, `quiz.totals.score`, `quiz.totals.note`
("First attempts only"), `quiz.totals.empty`, `quiz.result.headingAll`,
`quiz.round.desktopHeadingAll`, `quiz.result.unlockNextAll`.

### Tests
- Unit `tests/unit/quiz.mixed.test.ts`: watched only; unanswered first; cap 10; same seed gives the
  same order; totals maths including zero answered.
- E2E, extend `tests/e2e/quiz-reviews.spec.ts`: totals and the card on the hub; `/quiz/all` mixes
  two phases; "Opnieuw" gives no XP; guest goes to login. `tests/e2e/bundle.spec.ts` keeps passing
  (no answers or question text in the build).
- RLS: already covered; add "user B cannot read user A's `quiz_answers`" if it is not asserted yet.

Migration: no. Effort: **M**.

Risks: with 35 questions the mixed round mostly repeats phase rounds and often shows "no new XP".

---

## 6. Character and team filters in the timeline

### Current state
- `shared/catalog/timeline.ts:17-21` `TimelineFilters { types, statuses, sagas }`; `:48-56`
  `matchesFilters`; `:76-84` `pruneFilters`. Decision "Filter is mode + type + status + saga" at
  `docs/build-plan.md:274`.
- UI: `app/components/timeline/FilterFields.vue:5-59` (chips), `FilterSheet.vue` (draft + "Toon N
  titels"), `FilterRail.vue`; chips and empty title in `app/composables/useTimeline.ts:50-53,
  164-181` and `app/utils/timelineLabels.ts:56`.
- Data (`data/mcu-titles.json`): 94 of 98 titles have characters, 57 have teams; **257** distinct
  character names (153 occur once), 27 teams.
- Data quality: the same person under two spellings ("Monica Rambeau" and "Monica Rambeau /
  Photon"), mixed order ("Kingpin / Wilson Fisk"), "Wakanda" next to "Wakandans".
- Spoilers inside the data: No Way Home lists Green Goblin, Doc Ock and Electro; Deadpool &
  Wolverine lists Elektra, Blade, Gambit and X-23; teams include Illuminati and Revengers.
- `shared/catalog/search.ts` searches titles and aliases only; `useSearch.ts:11-16` promises
  results with title, meta and status only.
- Existing precedent: `isRelatedAllowed` (`shared/catalog/related.ts:21-25`) hides later unwatched
  titles because a shared character reveals a return.
- Characters and teams are overlay fields (`shared/catalog/overlay.ts:9`), so admin edits reach them.

### Target behaviour
- `TimelineFilters` gains `characters: string[]` and `teams: string[]` (canonical keys). OR inside
  a group, AND between groups, as today.
- UI: 257 values cannot be chips. New `TimelineFilterPicker.vue`: a searchable `UiCombobox`
  ("Voeg personage toe") that appends to the selection, and the selection as removable `UiChip`s.
  The same component for teams. Sheet: two groups under Saga. Rail (300 px): compact variant.
- Options: only names that occur in at least 2 titles of the mode (104 characters, 13 teams).
- Canonical names: `shared/catalog/people.ts` resolves aliases at runtime (needed because of the
  overlay), plus a one-time cleanup of the data file.
- Search (second commit): a "Personages" / "Teams" section with one row per hit ("Loki · 6
  titels"); a tap sets the filter and opens the timeline. Search results never list titles for it.
- 3D view: uses the same items, so the filter applies there without extra work.

### Spoiler rule (decision 5)
With the spoiler filter on:
- **Options** come only from watched titles and the "Hier ben je" title. A name that only occurs in
  later unwatched titles is never offered.
- **Matches** are limited to watched titles, the "Hier ben je" title and titles released before it.
  Later unwatched titles are left out; a muted line says "Latere titels blijven verborgen tot je
  daar bent", **without a count** (a count reveals how often someone returns).
With the spoiler filter off: every option and every match in the mode.
`pruneFilters` also drops values that leave the option set after a mode or filter change.

### Files
`shared/catalog/timeline.ts`, new `shared/catalog/people.ts`, `shared/catalog/index.ts`,
`shared/catalog/search.ts`, `app/components/timeline/FilterFields.vue`, new
`app/components/timeline/FilterPicker.vue`, `FilterSheet.vue`, `FilterRail.vue`,
`app/composables/useTimeline.ts`, `app/utils/timelineLabels.ts`, `app/pages/timeline.vue`,
`app/composables/useSearch.ts`, `app/pages/search.vue`, `app/components/search/SearchDropdown.vue`,
`data/mcu-titles.json` (name cleanup), `docs/build-plan.md:274` (decision note),
`i18n/locales/*/timeline.json`, `i18n/locales/*/search.json`.

### i18n keys
`timeline.filter.character`, `timeline.filter.team`, `timeline.filter.addCharacter`,
`timeline.filter.addTeam`, `timeline.filter.noMatch`, `timeline.filter.laterHidden`,
`timeline.filter.fewOptions`; `search.characters`, `search.teams`, `search.labelHit`.

### Tests
- Unit, extend `tests/unit/timeline.logic.test.ts`: OR / AND; canonical keys; option set with the
  filter on (No Way Home unwatched → no Green Goblin; watched → offered); match gating; prune on a
  mode switch. Data test: no two spellings share a canonical key. `tests/unit/search.test.ts` for
  the label hits.
- E2E, extend `tests/e2e/timeline.spec.ts`: rail pick "Thor" → only Thor titles, chip removable,
  empty state; mobile sheet draft and "Toon N titels"; new guest sees only the here-title's names;
  filter off shows all. `tests/e2e/search.spec.ts`: a character hit applies the filter.
  `tests/e2e/a11y.spec.ts` for the combobox inside the sheet.
- RLS: nothing.

Migration: no. Effort: **L**.

Risks: a leak through options or matches is the main one (hence the strict rule and its tests);
under the strict rule a new user sees few options; the combobox inside a native dialog with the iOS
keyboard; this reverses a recorded build-plan decision.

---

## Proposed order (one commit per phase)

| # | Commit | Why here |
|---|---|---|
| 1 | Shared `useTitleStatusActions` (refactor only, no UI change) | Item 4 builds on it; keeps the later diff small |
| 2 | Retcon links + row tag (item 2) | Smallest, data is ready, no design dependency beyond one card |
| 3 | Cast photos and characters (item 3) | Isolated to the title page and one route |
| 4 | Quiz "Alle fases" + totals (item 5) | Isolated to two pages, no schema change |
| 5 | AI recap: server hardening (route, schema, model, guards, tests) | No UI yet; safe to ship dark |
| 6 | AI recap: RecapSheet block (item 1) | Needs commit 5 and the design frames |
| 7 | Quick actions: list rows (item 4) | Reuses the recap and trailer sheets |
| 8 | Quick actions: 3D panel and dock (item 4) | Same menu, second surface |
| 9 | Character / team data cleanup + canonical names (item 6) | Data first, guarded by a test |
| 10 | Character / team filters in sheet and rail (item 6) | Largest UI change |
| 11 | Character / team hits in search (item 6) | Optional follow-up |

Commits 2 to 4 are independent of each other and can run in parallel. Design frames (below) are
needed before commits 3, 4, 6, 7, 8 and 10.

---

## Decisions (2026-12-02)

The user accepted recommendations 2 to 5 below. Decision 1 was revisited the same day: the AI recap is the "Jouw verhaal" design (section "RECAP · JOUW VERHAAL"), which also tells what you missed, behind a spoiler warning; opening it is the consent. Watched-only no longer applies. Designs: section "HERSTEL · ZES FUNCTIES" in `design/loregeek.pen` (item 1 uses section "RECAP · JOUW VERHAAL").

## Open decisions for the user (max 5)

1. **AI recap scope.** AI story on "Voor mij" only (watched titles only), or also on "Alleen
   gemist" (which by definition tells unwatched content)? *Recommendation: "Voor mij" only, behind
   a button; `claude-haiku-5-5`.*
2. **Retcon text language.** Translate the 10 link descriptions into all 9 locales through i18n
   keys, or keep the Dutch data text (as the existing `retcon_notes` do)? *Recommendation:
   translate; put the 15 notes and the recaps on a later list.*
3. **Synopsis line on desktop rows.** Bring back one synopsis line? With the spoiler filter on it
   can only show for watched titles. *Recommendation: leave it out; the row stays calm and the
   actions are the part people missed.*
4. **Quiz totals.** Derive from first answers in `quiz_answers` (no migration, not forgeable), or
   store every round in a table? *Recommendation: derive from `quiz_answers`; label it "eerste
   poging".*
5. **Character filter strictness.** Strict (later unwatched titles and their names stay hidden
   while the spoiler filter is on) or open (filter shows everything, as the old app did)?
   *Recommendation: strict.*

---

## Design frames needed in `design/loregeek.pen`

**1. AI recap** (extends recap sheet JxjbL mobile / RQSEb desktop)
- Mobile sheet and desktop dialog, level "Voor mij": idle (button), loading, ready (story + note +
  per-title list), quota reached, error with retry, guest line.

**2. Retcon links** (extends the "Later aangepast" card on Jka4F)
- Title page mobile and desktop: card with note + "Aangepast door" + "Past aan"; card with links
  only.
- Timeline row mobile and desktop: row with the tag (normal row and "Hier ben je" card).

**3. Cast** (title page Fg5Ht / QXBPz / Jka4F)
- Mobile scroller and desktop grid: full (photo, name, character); "Hier ben je" tier (5 photos and
  names + the muted roles line); placeholder without photo; loading skeleton. The covered state
  already exists.

**4. Quick actions** (list w6jgO / UrceJ, 3D XCpku / QSnfV)
- List row with "⋯": mobile 390, tablet, desktop; "Hier ben je" card variant.
- Desktop popover menu: open title, watched title, queued, skipped, upcoming.
- Mobile action sheet: same five states.
- 3D mobile panel: selected card with "⋯". 3D desktop dock: the three icon buttons, with tooltip.

**5. Quiz** (hub soeRZ, round qTbjQ / igbwv, result huoq6)
- Hub mobile and desktop: totals strip (filled, nothing answered yet, guest without strip) and the
  "Alle fases" card (open, locked).
- Round heading and result heading for "Alle fases" (mobile and desktop).

**6. Filters** (sheet Ya8LK, rail UrceJ, search)
- Filter sheet mobile: Personage and Team groups (empty, combobox open with results, two chips
  selected, no match, "few options" hint for a new user).
- Desktop rail: the same states in 300 px.
- Timeline header mobile: active chips including a character; the "later titles hidden" line; the
  empty state for a character filter.
- Search mobile and desktop dropdown: "Personages" / "Teams" section with a hit row.
