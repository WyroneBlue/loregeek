# Plan: competitor gaps (Chronologeek) vs Loregeek

Status: decision plan, nothing built. Written 2026-11-27. Nothing here starts before the release (`docs/release-checklist.md`).

Trigger: the user compared Loregeek with https://chronologeek.app (web-only fan project by one person, 16 franchises, no accounts, localStorage progress, Google Drive sync, EN/FR/ES/PT, free with Ko-fi).

[V] = verified in the code on 2026-11-27. [A] = assumption. Everything about chronologeek.app and third-party terms (Letterboxd, RAWG, Open Library, Play app-id rules) is [A]. `design/canon-keeper.pen` was not opened for this plan.

## 0. Corrections to the first gap list

- **Item 4 already exists.** Remaining watch time is computed in `app/stores/progress.ts:361` (`remainingRuntime`) and shown on the timeline as "± {h} hours to go" (`app/components/timeline/TimelineProgress.vue:11,19,28`) [V].
- **Item 5 half exists.** The status filter "unwatched" hides watched and skipped titles (`shared/catalog/timeline.ts:14`) [V]. It sits inside the filter sheet, not as a one-tap toggle.
- **Item 6: no watch-plan calendar export.** `buildIcs` builds one event and is only used by the title page sheet (`shared/ics.ts:88`, `app/components/title/CalendarSheet.vue`) [V].
- **Item 6: `upcoming_releases` is never read by the app.** Only migrations and `scripts/check-rls.ts` touch it; the app uses `titles.release_status` [V].
- **MCU has 2 unreleased titles** in `data/mcu-titles.json` (1 upcoming, 1 announced) [V].
- **We already have 9 UI locales** (`i18n/locales/`: ar, en, es, it, ja, nl, pt, tr, zh) against their 4 [V]. Editorial content is single-language (`docs/build-plan.md` section 7, risk 4) [V].

## 1. Verdict per item

| # | Item | Verdict | Size | Editorial content from user |
|---|---|---|---|---|
| 1 | Rewatch mode | Adapt, later | M | Little (copy) |
| 2 | Placement reason + viewing tips | Adapt | M code, L content | Yes, up to 68 notes |
| 3 | List of what is left out, and why | Adapt | S | Yes, one list |
| 4 | Remaining watch time | Exists; small extension optional | S | No |
| 5 | Hide completed + timeline search | Adapt toggle, reject inline search | S | No |
| 6 | Upcoming page + ICS feed | Adapt, later | M | No |
| 7 | Letterboxd import + transfer link | Adapt import, reject link | M | No |
| 8 | Games, comics, novels | Reject for now | L | Yes, a lot |
| 9 | Public changelog | Skipped (user, 2026-11-27) | - | - |
| 10 | More franchises | Later, already planned | L per franchise | Yes, per franchise |

### 1. Rewatch mode
- **Verdict:** Adapt, after release and after the franchise base. Not a third toggle next to the order: a "second run" you start once the journey is complete, with the spoiler filter off for that run and retcon notes open.
- **Exists:** order `release`/`story` is a device setting, default `release` (`shared/catalog/order.ts:1`, `app/stores/settings.ts:28`) [V]. Journey-complete screen exists (`app/pages/journey-complete.vue`) [V].
- **New:** `progress` has one row per user and title with one `watched_at` (`supabase/migrations/20250101000000_initial_schema.sql:137-143`) [V], so a second run needs its own state (new table or run counter). UI: entry on journey-complete, run progress on the timeline.
- **Depends on:** franchise base (a run is per franchise).
- **Questions:** Does a rewatch give XP? (Recommend no, same reasoning as the dropped streak badges.) One run at a time? Do friends see "rewatching"?

### 2. Placement reason + viewing tips
- **Verdict:** Adapt. Biggest content gap; fits "editorial by Claude, approved by the user". Our twist: every text follows the spoiler rule, and the reason only shows in story order, where placement is a real question.
- **Exists:** no such field. `mcuTitleSchema` is a strict object (`shared/schemas/title.ts:81-90`) [V]. Prerequisite "why" lines exist only in `docs/content-drafts.md` section 1, not in data (`shared/schemas/contextSummary.ts:4-11`) [V]. Retcon gating is a ready pattern (`shared/catalog/spoilers.ts:12-16`) [V].
- **New:** two nullable fields on `titles` (placement note, viewing tip), Zod schema, seed mapping, admin title form, title page and timeline row, a new block in `docs/content-drafts.md`, a spoiler test on the texts.
- **Limit:** we track seasons, not episodes (`series_key`, `season_number`, `supabase/migrations/20261127000000_loregeek_redesign.sql:201-202`) [V]. Minute-level tips do not fit; "stay for the credits scene" and "watch this before X" do.
- **Depends on:** nothing hard. Shares seed, types and admin files with franchise base round 2, so sequence them.
- **Questions:** Dutch like the other content, or per locale? Notes for all 68 or only where story order differs from release order? A tip is visible before watching, so it must be spoiler-free on its own.

### 3. List of what is left out, and why
- **Verdict:** Adapt. A short page that explains the 40 / 61 / 68 choice and what is outside it; prevents "you forgot X" feedback and links to the multiverse section.
- **Exists:** mode hint text (`i18n/locales/en/timeline.json:24`), per-user Skip (`i18n/locales/en/title.json:25`), 27 multiverse titles under `app/pages/explore/multiverse/` [V]. No title in `data/mcu-titles.json` matches Groot, One-Shot, Inhumans, Runaways, Cloak, Helstrom, Werewolf or Holiday Special [V]; those are real candidates.
- **New:** one static page plus a link from the mode picker; content as a small data file. No schema.
- **Questions:** Which exclusions are deliberate and which are "not yet added"? Should the page promise additions?

### 4. Remaining watch time
- **Verdict:** Exists. Optional extension: hours left per phase and per watch plan.
- **Exists:** see section 0. Profile shows titles left, not hours (`app/composables/useProfileOverview.ts:58`) [V]. 5 titles have no runtime, hence the "±" (`shared/catalog/progress.ts:42-54`) [V].
- **Questions:** Is the timeline line enough, or also on home and profile?

### 5. Hide completed + search in the timeline
- **Verdict:** Adapt the toggle: surface "unwatched" as a quick chip outside the filter sheet. Reject inline search for now: 68 titles, a phase jump list (`app/components/timeline/PhaseJumpList.vue`) and `/search` one tap away (`app/pages/timeline.vue:43`) [V].
- **New:** UI only; filter logic exists.
- **Revisit:** inline search when a franchise passes roughly 150 titles [A].
- **Questions:** Should the chip state persist per device? Today filters are session state (`app/composables/useTimeline.ts:54`) [V].

### 6. Upcoming page + calendar subscription
- **Verdict:** Adapt, after the franchise base. A filter page for 2 MCU titles is empty; it earns its place with more franchises. Our twist: a "release radar" where each upcoming title shows your readiness and a plan button, which a no-account site cannot do.
- **Exists:** readiness and plan CTA (`app/components/title/UpcomingPanel.vue:24-34`), countdown card and widget (`app/components/home/CountdownCard.vue`, `android/app/src/main/res/layout/widget_countdown.xml`), release-day notifications (`fn_dispatch_release_notifications`, redesign migration) [V].
- **New:** multi-event calendar builder, a public feed route per franchise (title and date only, same rule as `shared/ics.ts:4-6`), the page itself. Decide whether `upcoming_releases` gets used or dropped.
- **Questions:** Feed public or per account (a personal feed could include plan days)? Does the feed list announced titles without a firm date?

### 7. Import + transfer link
- **Verdict:** Adapt the import, after release. It shortens the onboarding step "What have you already seen?" (`i18n/locales/en/onboarding.json:34`) [V]. Reject the transfer link: accounts and sync already move progress, guest-to-account merge exists (`app/stores/progress.ts:337`) [V], and progress in a URL leaks watch history.
- **Exists:** export only (`app/pages/settings/data.vue`, `server/api/account/export.get.ts`) [V].
- **New:** client-side parse of the user's own Letterboxd export file, match on title and year, preview before applying, then the normal progress path. No Letterboxd API, so no key or API terms [A]; use the name only descriptively, no logo [A]. Restoring our own export file is the natural second source.
- **Risk:** Letterboxd is film-first, so series will mostly not match [A]. Imported ticks fire the XP trigger (`trg_progress_xp`, redesign migration) [V].
- **Questions:** Does an import give XP and badges at once? Trakt as a second source for series? Offer it in onboarding or only in settings?

### 8. Games, comics, novels
- **Verdict:** Reject for now. Spoiler guard, recaps, quiz and XP are built on watched films and series; other media triples the editorial load and blurs "what do I watch next".
- **Exists:** types are movie, series, special (`shared/schemas/title.ts:4`; DB also allows short) [V].
- **Rights:** RAWG's free tier is non-commercial with attribution; commercial use needs a paid plan [A]. Open Library data is open [A]. Check both before any use.
- **If ever:** read-only "further reading / playing" links on a title page, no progress tracking.
- **Revisit:** after two franchises are live.

### 9. Public changelog
- **Verdict:** Skipped by the user on 2026-11-27. Notes below kept for reference only.
- **Exists:** nothing [V]. `admin_audit_log` exists and could feed catalogue changes later (redesign migration) [V].
- **New:** one page, entries as a bundled data file, link in settings. No schema.
- **Questions:** All 9 locales or English and Dutch only? In-app notification on a new entry?

### 10. More franchises
- **Verdict:** Later, per `docs/PLAN-FRANCHISE-BASE.md`. Do not race on count: one franchise done deep (recaps, quiz, badges, 3D, theme) beats 16 lists.
- **Exists:** `franchises` table with only `mcu`; client-only host resolver (`app/theme/franchises.ts`) [V].
- **Depends on:** release, then base rounds. Items 2, 3 and 6 define the content template each new franchise must fill.
- **Questions:** Which franchise is second, judged by content cost?

## 1b. Round 2: Road to Doomsday and MCU Watchlist

Added 2026-11-27. Sources: https://roadtodoomsday.com (one fan, web only, localStorage, Ko-fi) and https://marvelwatchlist.com (small team, web only, localStorage, AdSense + Amazon affiliate, 6 UI languages). Both are built around Avengers: Doomsday (premiere 2026-12-18) [A].

What they have that we already cover [V]: story/release order (`shared/catalog/order.ts`), essentials path via modes 40/61/68 (`shared/catalog/modes.ts:4`), Earth-616 vs other universes (`app/data/catalog.ts:40-42`), hours left (`app/stores/progress.ts:361`), countdown (`app/components/home/CountdownCard.vue`), watch plan with pace, reminders, weekdays and a finish date (`shared/catalog/plan.ts`, `app/pages/plan/new.vue:96`), "only what you need" scope `direct` (`shared/catalog/plan.ts:16`), friends leaderboard and milestone shares (`app/composables/useShareMilestones.ts`).

| # | Item | Seen at | Verdict | Size | Content from user |
|---|---|---|---|---|---|
| 11 | "Will I make it?" check in the watch plan | both | Adopt | S | No |
| 12 | Post-credits scene info per title | both | Adopt, inside item 2 | S code, M content | Yes |
| 13 | Unlock a target briefing when the plan is done | Road to Doomsday | Adapt | S code, S content per target | Yes |
| 14 | Middle tier (essential / recommended / optional) for a target | both | Later, only if two levels prove too coarse | M | Yes |
| 15 | Disputed story year marker ("~") | Road to Doomsday | Adopt, inside item 2 | S | Yes, a few titles |
| 16 | Group watch-along with friends | MCU Watchlist (speedrun) | Later, own twist | L | Little |

### 11. "Will I make it?" check
- **Verdict:** Adopt. When the plan target has a future release date, compare the finish date with it, warn when it is too late and show the pace that would make it.
- **Exists:** `finishDate` (`shared/catalog/plan.ts:141`) and the finish line on the plan page (`app/pages/plan/new.vue:96`) [V]. No comparison with `titles.release_date` and no target-date input [V].
- **New:** pure helper "per_week needed to finish before date X", one line of UI, i18n keys. No schema.
- **Questions:** Only for upcoming targets, or also a free "I want to be done by" date (would need a column)?

### 12. Post-credits scene info
- **Verdict:** Adopt as part of item 2 (viewing tips). A badge "mid-credits / end-credits scene" on the title page and timeline row; this is the most practical tip both sites give.
- **Exists:** no credits field in `shared/schemas/title.ts` or `data/mcu-titles.json` [V].
- **New:** one enum field (`none`, `mid`, `end`, `both`) next to the item 2 fields; editorial data for 68 titles. Spoiler-free by nature (it says that a scene exists, not what happens).
- **Questions:** Show it before watching (recommend yes)?

### 13. Target briefing on plan completion
- **Verdict:** Adapt. When a plan for an upcoming title is complete, unlock a short "what you need to know going in" card. Uses the same gating idea as retcons (`shared/catalog/spoilers.ts:12-16`) [V] and fits the journey-complete moment (`app/pages/journey-complete.vue`) [V].
- **New:** one content record per target (Doomsday first), a card on plan completion. Content follows the spoiler rule: only titles in the chain may be named.
- **Questions:** Written by Claude per target and approved by you, or generated from the recaps?

### 14. Middle tier for a target
- **Verdict:** Later. Today `all` (full chain) and `direct` (direct prerequisites) give two levels [V]. A third "recommended" level needs an editorial mark per target and title. Only add it if users ask for it after release.
- **Questions:** Are two levels enough for v1 (recommend yes)?

### 15. Disputed story year
- **Verdict:** Adopt inside item 2: a boolean next to `story_year` that renders "~" and a one-line hint. `story_year` is already shown in story order (`app/composables/useTimeline.ts:83-84`) [V].

### 16. Group watch-along with friends
- **Verdict:** Later, after G6. Their speedrun is a public event with anonymous names, nightly ticks and streak badges. Our twist: a watch plan that friends join, with shared progress inside the friends list and the existing milestone shares. **No streaks**: the user dropped streak badges and streak XP (`.pen` build notes) [V per memory].
- **Exists:** friends, leaderboard, notifications, one active plan per user (`watch_plans_one_active_per_user`, redesign migration line 482) [V].
- **New:** a plan membership table (own-row RLS plus friends read), invite flow, shared progress view, notification type. Needs a privacy review.
- **Questions:** Friends only, or invite by link? Is this worth it before a second franchise?

### Rejected from round 2
- Ads and affiliate "Buy" links: a monetization decision, not a feature gap (use the monetization skill when that time comes).
- News feed from RSS: outside "what do I watch next", and it brings spoiler risk.
- Public leaderboard with anonymous names and a "no watching after" time cutoff: friends leaderboard and quiet hours already cover the intent.
- Full localStorage without accounts: same reason as item 7.

### Timing: aim at Secret Wars, not Doomsday
User decision 2026-11-27: Loregeek will most likely not ship before Avengers: Doomsday (2026-12-18). The big release moment to aim for is **Avengers: Secret Wars** (`release_date` 2027-12-17, status `announced`, `data/mcu-titles.json:2257`) [V].

- **Countdown switches by itself.** `nextUpcomingRelease` skips released titles and past dates (`shared/catalog/releases.ts:31-38`) [V], so home and widget move to Secret Wars once Doomsday's date passes. Doomsday mentions in code are comments only [V].
- **Secret Wars has no prerequisite chain yet.** Only `avengers-doomsday` has an entry in `data/context-summaries.json:143` [V]. A Secret Wars chain (like "Doomsday 8" in `docs/content-drafts.md` section 1) is new editorial content, drafted by Claude and approved by the user, once more of its cast is public.
- **Doomsday becomes a normal title.** After 2026-12-18: set `release_status` to `released`, add runtime, TMDB credits, recap, quiz questions and location texts like any title; Doomsday itself joins the Secret Wars chain [A].
- **Deadline for the Secret Wars features.** Items 11 (will I make it), 12 (post-credits), 13 (target briefing) and the Secret Wars chain should be live well before the hype window; aim for autumn 2027 [A]. Group watch-along (16) is the natural "road to Secret Wars" event if it is ready in time.

## 1c. The Loregeek twist per feature

User request 2026-11-27: every adopted feature gets our own twist so it does not feel like a copy. Anchors from the brand (see `.pen` sections BRANDING and MARKETING): the geek is the app, "the friend who knows everything, without spoiling" (campaign line "Jij kijkt. De geek onthoudt."), the story spine with the amber "JIJ BENT HIER" dot, the round glasses in the logo, the Watcher, artifact badges, the per-franchise theme layer. Working names below are Dutch user-facing copy and go through i18n; all of it is a concept to design in the `.pen` first.

| # | Feature | Their version | Our twist (working name) |
|---|---|---|---|
| 3 | Left-out list | A text section with exclusions | **"Zijpaden"**: excluded titles drawn as faded side branches off the story spine, each with a one-line verdict in the geek's voice ("Leuk, niet nodig"). Can be added as "extra" that never counts toward progress. |
| 11 | Will I make it? | Hours-per-week calculator | **"De geek rekent mee"**: on the spine, your finish dot against a release-day marker. When late, the geek offers two fixes: watch faster, or switch to the shorter route (`direct` scope). |
| 2 | Placement note + tip | A "because" line per stop | **"Waarom hier?"**: a glasses icon on the row opens a speech bubble from the geek. Two layers: a spoiler-free tip before watching, and a "nu je het gezien hebt" note that unlocks after you mark it watched. |
| 12 | Post-credits | A toggle or label | **"Blijf zitten"**: a badge before watching; after watching you tick the scenes you caught ("2 van 2 gevangen"). Candidate for one new artifact badge (needs a user decision: badges are fixed at 17). |
| 15 | Disputed year | A "~" with no explanation | **"Geek-debat"**: tap the "~" to see both positions ("Marvel zegt 2023, fans zeggen 2024"). Optional later: a one-tap vote, results shown only after you voted (needs a small table). |
| 13 | Target briefing | A text that unlocks at the end | **"Dossier"**: on plan completion the Watcher hands over a sealed dossier with an open animation; it stays in your profile as an artifact. In other franchises the dossier takes the franchise theme. Rights check for the Watcher is already on the release checklist. |
| 7 | Import | (none of them) | **"Vertel de geek wat je zag"**: after the Letterboxd or own-export file, the geek sums up in one line ("31 van 68, je zit ergens in Fase 3") and places your "JIJ BENT HIER" dot. Titles the file missed (mostly series) come in a quick yes/no swipe round. |
| 6 | Release radar | A filtered list + calendar | **"Radar"**: upcoming titles as objects approaching on a radar ring (distance = days), each with your readiness ring and a plan button. The calendar feed is personal: release date plus your own plan nights. Visual follows the franchise theme. |
| 1 | Rewatch | A third order mode | **"Met geek-ogen"**: a second run that opens the layer a first run must not see: foreshadowing notes, the "after" notes from item 2, retcons and easter-egg hints. No XP; the reward is the extra layer. |
| 16 | Watch-along | Public speedrun with streaks | **"Kijkclub"**: friends join one plan and appear as dots on a shared spine. Reactions per title stay hidden until you watched that title too. Gentle "wacht op elkaar" nudges instead of streaks. |
| 14 | Third tier | Essential / recommended / optional labels | **"Hoe diep wil je?"**: the same three-step slider as the experience modes (simple / in_depth / extreme), applied to one target, so the app keeps one vocabulary. |

Rules for every twist: spoiler rule holds (nothing unlocks a name or event before the title is watched), no streaks, editorial texts drafted by Claude and approved by the user, labels never borrowed from competitors.

## 2. Proposed order

Nothing starts before the release. Per phase: frame in `design/canon-keeper.pen`, approval, build, tests, one commit.

| Phase | Content | Schema | Tests |
|---|---|---|---|
| R | Name-risk action on the release checklist (section 4) | none | none |
| G1 | Left-out page (3) | none | Unit on the data files, E2E page load, locale keys |
| G2 | Quick chip "unwatched" (5) + hours left per phase/plan if wanted (4) + "Will I make it?" check (11) | none | Unit on filters and the pace helper, E2E on timeline and plan page |
| FB | Franchise base rounds (own plan) | yes | per that plan |
| G3 | Placement notes + viewing tips (2) incl. post-credits (12) and disputed year (15); target briefing (13) | yes, local stack first | Zod, seed mapping, spoiler test on draft content, RLS check |
| G4 | Import: Letterboxd file + own export (7) | none [A] | Unit on parser and matcher with fixture files, E2E preview and apply |
| G5 | Release radar + calendar feed (6) | maybe (use or drop `upcoming_releases`) | Unit on the feed (line folding, no synopsis), route test |
| G6 | Rewatch run (1) | yes | Unit on run state, XP-not-awarded test, RLS and export/delete coverage |
| G7 | Group watch-along (16), middle tier (14) only if asked for | yes | RLS (friends read), invite flow E2E, export/delete coverage |

- G1 and G2 touch no schema and can go before FB.
- G3 after FB round 2: both touch `scripts/seed.ts`, `types/supabase.ts` and the admin title resources.
- New user tables (G6) follow build-plan section 8 SHOULD 4: `on delete cascade` and included in the export.
- The remote database gate stays as is (build-plan section 8 MUST 1).

## 3. Do not copy

- Their labels ("Because…", "Journey left", "Deep Dives", "What's left out, and why", "Watching again"). Write our own names.
- Their placement reasons, tips and exclusion lists. That is their editorial work; ours comes from the titles themselves.
- No-account storage with Google Drive sync. Accounts are our base; guest mode already covers "try first".
- The transfer link with progress in the URL.
- Minute-level stop tips. We do not track episodes and it is their signature.
- The franchise count as a selling point.
- Games, comics and novels as tracked items.
- Their one-long-page layout with a mode switch on top. Ours stays per-franchise theme, title pages and 3D views.

## 4. Name risk: action for the release checklist

Add under "Domeinen, handles, merk" in `docs/release-checklist.md`, next to "Merkcheck BOIP/EUIPO" [V], and do it **before** registering domains and before the Play listing: the app id `com.loregeek.mcu` is fixed once published [A].

- [ ] Search "Chronologeek" and marks ending in "geek" in classes 9, 41 and 42 at BOIP, EUIPO and WIPO Global Brand Database; also INPI (France) if the maker is French [A].
- [ ] Note whether Chronologeek is a registered mark or only in use. Same niche (watch order), shared suffix "geek"; the prefixes differ ("Lore" vs "Chrono") and "geek" is a weak, descriptive element [A].
- [ ] Check both names side by side in Google Play and App Store search.
- [ ] Decide: keep Loregeek, or pick the fallback name now. Write the decision in build-plan section 8.
- [ ] If the app becomes commercial, get a short opinion from a trademark attorney. This plan is not legal advice.
- [ ] Never name or compare with Chronologeek in store texts; keep logo, colours and wording clearly our own.

## 5. Open questions, in order of urgency

1. Name: keep Loregeek after the check, and what is the fallback?
2. Item 2: language of the notes; all 68 or only where the orders differ?
3. Item 3: which exclusions are deliberate?
4. ~~Item 9: which locales?~~ Changelog skipped.
5. Item 7: XP on import, and Trakt for series?
6. Item 1: XP on rewatch (recommend no)?
7. Item 6: public or personal feed; use or drop `upcoming_releases`?
8. Item 10: which franchise is second?
9. ~~Timing: release before or after Avengers: Doomsday?~~ Decided 2026-11-27: aim at Secret Wars (2027-12-17). Open: target month for the Secret Wars features and chain.
10. Item 11: only upcoming targets, or also a free "done by" date?
11. Item 13: briefing written per target, or generated from recaps?
12. Item 16: friends only or invite link; before or after a second franchise?

## Critical files

- `shared/schemas/title.ts`
- `app/composables/useTimeline.ts`
- `app/stores/progress.ts`
- `shared/ics.ts`
- `docs/release-checklist.md`
