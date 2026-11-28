# Plan: Locations from the title page

Design: `design/canon-keeper.pen`, section BWdUo "LOCATIES · VANAF DE TITELPAGINA". Approved by review chat canon-keeper-3c (round 3, 2026-11-28). User choices: u54Jlf. Rules: uTVdg. Copy: XCZ7B. Motion: tuvfg, F9pCA, v7xzfp.

One phase = one reviewable commit. Local only: no push, no remote DB. New migrations only; never edit `20261127000000_loregeek_redesign.sql`.

## Status: done (2026-11-28)
Every phase is built and committed, and each one was approved by the review chat canon-keeper-3c.

| Phase | Commit | Contents |
|---|---|---|
| 1 | d06dc81 | Data, schema, chip logic, name lock, URL alias, travel presets |
| 2 | e0cc401 | Location screen (world variant), name lock, neutral URL, Back/Esc, not-found |
| 3 | d268925 | Earth variant: the globe on the pin, Hele aarde, Earth localized, tablet sheet |
| 4 | bd43df9 | Locations block on the title page |
| — | 7055309 | Fix: reviews block shows its error state on a malformed list |
| 5 | 2295686 | Travel transitions |
| 5b | 708a0d6 | The 3D timeline chrome on the location screens |
| 6 (+8) | 323fb94 | Worlds canvas and the worlds settings retired; Ontdek has three cards; redirects |
| 7 | c7b34e9 | Collectibles hide on the location screens; migration 20261128010000 |

Remote database (the user's step; only the local database was touched):
- Push `20261127000000_loregeek_redesign.sql` first.
- Then push `20261128010000_collectibles_scene_location.sql`.
- Back up first (docs/release-checklist.md).

Later (not built):
- Faint idle effects after arrival (design F9pCA).
- The pin drop and ring pulse on Earth.
- Phone globe framing: on phones the globe centre sits behind the island and the place sheet, so a pinned globe is tight, and a stone on the globe needs a tilt before its button appears.

## Facts the plan rests on
- Locations use `id` (not `code`) and the fields `description_safe`, `description`, `spoiler_after_slug`, `parent_code`, `title_slugs`.
- 49 locations; 62 of 79 titles have at least one; after the Earth rule a title has 1 to 10 chips.
- The app reads locations only from bundled JSON (`app/data/catalog.ts`). The `locations` table is a seeded mirror, used only by the admin overview count.
- Screen transitions use `<html data-vt>`. `data-nav` is already taken, so travel uses `data-vt="travel"` and `"travel-back"`.
- `app/plugins/view-transitions.client.ts` skips transitions when a WebGL canvas is involved (`involves3d`), so travel needs an explicit exception.
- `tests/e2e/parity-3d.spec.ts`, `timeline-3d-v2.spec.ts` and `explore-3d.spec.ts` open `/explore/worlds` and `/explore/earth`.

## Coordination
- canon-keeper-60 (3D settings v3) agreed that we own the deletion of `WorldsCanvas.vue`, `SolarSystemScene.vue`, `pages/explore/worlds.vue` and their tests at any time.
- Not touched until 60 says "3D build done": `app/utils/view3d.ts`, `app/components/three/View3dSettings.vue`, `app/composables/useView3d.ts`, `app/stores/view3d.ts`, and the `three.settings.*` keys in `explore.json`.
- In `EarthCanvas.vue` and `EarthGlobeScene.vue` we only make additive edits: re-read before each edit, no change to `flyCamera` or the wheel handler, and ask 60 before any signature change.
- The hunt area change comes from canon-keeper-6d (collectibles hunt).

## Phase 1: data, schema, pure logic
Goal: every rule can be tested without UI.

Schema (`shared/schemas/location.ts`):
- Add `LOCATION_TRANSITION_PRESETS = ['vormir','asgard','nidavellir','quantum','sakaar','titan','knowhere','earth']`.
- Add `name_spoiler: z.boolean().optional()` and `transition_preset: z.enum(...).optional()`.
- Add a refine: `name_spoiler` requires a non-null `spoiler_after_slug`.

Data (`data/locations.json`):
- `name_spoiler: true` on `new-asgard`, `the-void`, `citadel-end-of-time` and `ego`.
- `transition_preset` on vormir, asgard, nidavellir, quantum-realm, sakaar, titan, knowhere and earth.

New `shared/catalog/locations.ts`:
- `locationsForTitle`: drops the "earth" chip when the title has a specific Earth place.
- `isNameLocked`
- `titleLocationChips`: kind `place` or `locked`; `hiddenIndex` is null when the title has a single locked chip.
- `locationAlias`, `locationRouteKey`, `resolveLocationKey`
- `transitionPresetFor`: `none` when locked, `earth` for Earth places, otherwise the preset field, otherwise the default for the type.
- `isOriginOf`

Changed in `shared/catalog/spoilers.ts`:
- `LocationTitleViewer.fromSlug`.
- `splitLocationTitles` keeps a title visible when it is watched, the here title, or the origin title.
- `locationTexts` stays unchanged; `explore.phase10.test.ts:53` depends on it.

DB mirror (local only): optional new migration `20261128000000_location_name_spoiler.sql`, plus `scripts/lib/seedMapping.ts` and `types/supabase.ts`.

Tests:
- New `tests/unit/locations.test.ts`.
- Update `schemas.test.ts`, `catalog.counts.test.ts`, `extras.multiverse.phase11.test.ts`, and `seed.mapping.test.ts` if the DB mirror is added.

## Phase 2: location screen, world variant
Goal: `/location/[code]?from=` works for places off Earth, including the name lock.

New files:
- `app/pages/location/[code].vue`
- `app/composables/useLocationScreen.ts`
- `app/components/location/LocationChip.vue` and `LocationSwitcher.vue`
- `app/components/planet/LocationWorldCanvas.vue` and `LocationWorldScene.vue`, including a mist mode
- `app/utils/worldMesh.ts`: copied out of `SolarSystemScene.vue`, which itself stays untouched

`LocationPanel.vue`:
- New props `fromSlug`, `nameLocked`, `hiddenLabel` and `closable` (temporary, removed in phase 6), plus `defineModel('revealed')`.
- While locked, the panel shows the neutral locked text.
- "Toch tonen" reveals the name, the text and the world.
- The origin row shows `location.cameFrom`.

Name lock and navigation:
- While the lock holds, a real id in the URL is replaced by the neutral alias, and the tab title stays neutral (also after "Toch tonen").
- `from` only counts when the location lists that title.
- Back goes to the origin title, otherwise to /timeline. Esc also goes back.
- Without WebGL, the `ThreeStage` fallback applies.

i18n: `location.*` keys in all 9 locales. Edit them surgically, because 60 has uncommitted `three.settings.*` changes in the same files.

Tests:
- New `tests/e2e/location.spec.ts`: deep link without `from`, origin listed while unwatched, name lock (URL, `document.title`, DOM), "Toch tonen", real-id replace, no WebGL.
- Add the screen to `a11y.spec.ts`.

## Phase 3: location screen, Earth variant
Page:
- Earth places render `EarthCanvas` with `selectedCode` and the panel in its `rows` variant.
- A pin click calls `router.replace` and keeps `from`.
- "Hele aarde" clears the pin via the existing `command: { kind: 'reset' }` and goes to `/location/earth`.

Additive edits in 60's files:
- `EarthCanvas.vue`: optional props `unlabelledCodes` and `entry`.
- `EarthGlobeScene.vue`: one line to hide a pin label, and one call at the end of `buildScene` that uses the existing `flyCamera` for the initial pin.
- Locked places get their `name` blanked before they are passed in.

Ask 60 first:
- The pin-switch duration (design 700 ms against their 1.2 s × profile). Default: keep theirs.
- The pin drop. Default: a ring pulse in a separate sibling layer.

Tests: Earth rows plus "Hele aarde" with no close button; pin switch keeps Back working; a locked pin has no label.

## Phase 4: Locations block on the title page
- New `app/components/location/LocationsBlock.vue`: at most 2 rows, then "+N more" that expands in place. The fitting logic is the pure function `fitChips` in `app/utils/locationChips.ts`.
- `app/pages/title/[slug].vue`: the block goes after the synopsis on mobile and in the aside under `TitleFacts` on desktop. Titles without locations get no block.
- Chips link to `/location/<key>?from=<slug>` and carry a stable id, so Back can restore focus.
- i18n: `titlePage.locations.*` in all 9 locales.
- Tests: `tests/unit/locationChips.test.ts`, plus the block cases in `location.spec.ts`.

## Phase 5: travel transitions
New files:
- `app/utils/locationTravel.ts`: a pure timeline. Modes: full 1300 ms, short 600 ms, switch 700 ms, back ≤ 400 ms, reduced 150 ms. Skip works from 0 ms; back works from any point.
- `app/composables/useLocationTravel.ts`: the visited set and preloading.
- `app/utils/travelPresets.ts`: generic layer data per preset and per type default.
- `app/components/planet/TravelSignature.vue`

Changed files:
- `viewTransition.ts`: new kinds `travel` and `travel-back`.
- The view-transition middleware and plugin: the travel exception to `involves3d`.
- `tokens.css`: the travel tokens.
- `motion.css` and `main.css`: the 150 ms opacity-only exception for reduced motion.
- `[code].vue`: `onBeforeRouteLeave` plays the reverse; Esc during the flight skips it, Esc at rest goes back.

Design choice: the View Transition covers only the departure (about 250 ms). Flight, signature, arrival and panel run in the live page.

Locked places get the mist sphere and no signature.

Tests: `locationTravel.test.ts`, `motion.polish.test.ts`, `motion.spec.ts`.

Risk: highest of the plan. Headless runs usually have no WebGL, so the flight can only be checked through state attributes.

Later, not built in phase 5:
- Faint idle effects after arrival (design F9pCA).
- The pin drop and ring pulse on Earth.

## Phase 5b: the 3D timeline chrome on the location screens
The user asked on 2026-11-28 for the views and navigation of the other 3D screens to match the 3D timeline, and left it to us to drop options that do not apply.

Chrome, reusing the timeline's variant A (Rwxnh / zUSUN / n6XCJ3):
- A floating top toolbar holds Back, the place label and the settings button.
- The panel floats like "Overzicht".
- The switcher becomes a bottom island in the position of the timeline scrubber.
- The settings use the same popover on desktop and the same sheet on touch.

The location screens use one `location` scene for the settings.

Options kept:
- theme
- zoom speed (globe)
- invert globe drag (globe)
- transition
- reduced motion
- easter eggs

Options dropped as timeline-only:
- shape/layout
- card size
- snap/free movement
- favourite hero
- auto-tour

No new design round: the approved timeline chrome is reused as it is.

How the timeline chrome maps onto the location screen (from the user's reference screenshots of the 3D timeline and the London screen):
- **Top left:** a floating toolbar with the panel toggle and "← Back to <title>". It sits where List | 3D sits on the timeline.
- **Left panel:** a collapsible floating panel like Overview, titled "Locaties in <title>", listing the places with their type. It also holds the Earth hint and Whole Earth.
- **Top right:** a floating toolbar with View (the settings popover, location scene) and Focus mode (F hides the panels).
- **Bottom right:** a camera rail like the timeline's: recentre on the pin or world, zoom + and −, reset (on Earth: Whole Earth), and an auto-rotate play button.
- **Bottom island:** like the timeline's selected-title island. It shows the current place (name, type, titles and watched count) with Previous and Next place of the origin title, so the island replaces the switcher.
- **Right panel:** the place's info panel (text, spoiler lock, titles) stays as a floating panel on the right and can be collapsed.
- **Mobile:** follows how the 3D timeline handles phones (panels become sheets, toolbars collapse).

## Phase 6: Worlds removal (a), not gated
Delete:
- `app/pages/explore/worlds.vue` and `earth.vue`
- `WorldsCanvas.vue`, `SolarSystemScene.vue`
- `ScopeSwitch.vue`, `usePlanetLayout.ts`

Change:
- Ontdek gets three cards.
- `legacy-routes.global.ts` redirects `/planet`, `/explore/worlds` and `/explore/earth` to `/explore`.
- `usePlanetMode.ts`: drop the worlds parts.
- `watcherSpawn.ts`: drop the `planet` scene.
- `LocationPanel`: drop the ×, `closable` and the `close` emit.
- `docs/release-checklist.md`, line 73.
- i18n: remove the unused worlds, scope and types keys, and update `extras.watcherFound`.

Tests:
- Update `parity3d.test.ts`, `explore.phase10.test.ts`, `explore-3d.spec.ts`, `extras-multiverse.spec.ts:275-293` and `security.spec.ts:90`.
- `parity-3d.spec.ts:377-407` and `timeline-3d-v2.spec.ts:371-395`: tell 60 the line ranges first.

Land phase 7 directly after this phase, because `scene_worlds` is an orphan area in between.

## Phase 7: hunt area move
- `shared/catalog/collectibles.ts`:
  - Replace `scene_worlds` with `scene_location` (scene, weight 3).
  - Set the `scene_earth` weight to 1.
  - Add `COLLECTIBLE_STORY_LOCATIONS` (editorial).
- `app/utils/collectibleHunt.ts`:
  - New `locationPool` input.
  - An item never lands on its story location.
  - The area is closed when the pool is empty.
  - The location is picked by a stable hash.
- `useCollectibleHunt.ts`: the pool is made of non-Earth locations with a watched title or the here title.
- `useSceneCollectibles.ts`: optional `locationId`.
- `stoneModel.ts`: scene `planet` becomes `location`.
- Mount the area in `[code].vue`.
- Admin labels: `admin.collectibles.areas.scene_location` in nl and en.
- New migration `20261128010000_collectibles_scene_location.sql`.
- Tests: `collectibleHunt.test.ts`, `stoneModel.test.ts`, `timeline-3d-v2.spec.ts`.

## Phase 8: Worlds removal (b), gated on "3D build done" from canon-keeper-60
- `view3d.ts`: remove `WORLDS_LAYOUTS`, `WorldsLayout` and `worldsLayout`.
- `View3dSettings.vue`: remove the worlds branch.
- `LayoutIcon.vue`: remove `orbital`.
- `explore.json`: remove `three.settings.layouts.orbital`.
- Tests: `parity3d.test.ts`, `view3d.v3.test.ts`, `parity-3d.spec.ts`.

## Review checkpoints
1. **Name lock data.** A boolean `name_spoiler` marks which places are locked; `spoiler_after_slug` stays the title that unlocks them. One lock covers the name, the text and the world.
2. **Neutral key.** The URL uses an opaque alias (`/location/hidden-<hash>`). Chips link to the alias, a real id is replaced while the lock holds, and the tab title is "Verborgen plek".
3. **fromSlug.** An optional field on `LocationTitleViewer`. The origin title is visible and not counted in "+N later". It only counts when the location lists that title.
4. **Hunt area.** The planner picks the location deterministically from a pool based on progress, minus the item's story locations. Unit tested.
5. **Worlds removal.** Phase 6 deletes only files we own, and the shared settings still compile. Phase 8 waits for 60.

## Decisions taken (free hand from the user)
- **3D settings on the location screen.** Keep the existing settings pill on the Earth variant (`ThreeView3dSettings scene="earth"`). Otherwise the globe settings and the FPS hint become unreachable.
- **Whole-Earth state.** No pin is selected, the globe is unfocused, and the panel shows the `earth` location.

## Verification
- `npm run typecheck`, `npm run lint`, `npm test`.
- Playwright on its own lane and port (`E2E_LANE=locations E2E_PORT=4321`) with these specs: `location`, `home-title`, `explore-3d`, `extras-multiverse`, `motion`, `a11y`, `i18n-locales`, `security`, `parity-3d`, `timeline-3d-v2`.
- Manually, in a browser with WebGL: the flight, each preset, the mist sphere, and the stone next to the world.
