# 3D view settings v3 — build plan

Approved by the user on 2026-11-27. Design: `design/loregeek.pen`, section
"3D-INSTELLINGEN V3" (y ≈ 84600): mobile sheet, mobile sheet in context,
desktop 3-column popover, FPS-hint toast, auto-tour state and
"Note · 3D-instellingen v3 · gedrag" (the behaviour spec, 11 rules).

Goal: fewer, clearer 3D options. Quality, particle density and Watcher style
move behind one Graphics preset; a new Controls group; camera transition modes.

## Decisions (fixed)

- Review round 1 (canon-keeper-3c), applied: group "Beweging" is called "Animatie";
  Weergave order Vorm, Graphics, Thema; Graphics label "Snel" became "Licht" (key stays
  `fast`); desktop popover max-width min(1000px, 100vw - 48px), 2 columns below 1200px,
  internal scroll, Esc/outside click closes, focus returns to the trigger; the focused
  poster is never dimmed and watched keeps its mark; title counts always come from the data.
- Graphics `best | standard | fast` (labels Best / Standaard / Licht), default `standard`.
  - best: quality high, particles high, watcher `3d`, drift on
  - standard: quality medium, particles medium, watcher `3d`, drift off
  - fast: quality low, particles low, watcher `sprite`, drift off
- Removed from the menu, fixed: card size medium, poster titles on, camera follows
  title on, prev/next buttons on, drift via preset.
- Changed on 2026-11-30: phase labels are a choice again (`phaseLabels`, default off, one label
  per phase). The groups are tabs (Weergave, Besturing, Animatie); the easter eggs switch moved
  to Weergave and no longer says what the easter eggs are. The popover is at most 760px wide
  with two columns per tab.
- Stays: shape, scene theme, reduced motion, easter eggs (hidden extras).
- Controls group: movement snap/free; scroll direction (`down` = forward default,
  or `up`); scroll speed `calm | normal | fast`; swipe direction (`left` = forward
  default, or `right`; physical, not mirrored in RTL); poster click `focus | open`;
  start at `beginning | resume | next | hero` (default `next`; hero shows the hero
  combobox); invert globe drag (Earth only).
- Transition `smooth | swift | cinematic | cut` (Vloeiend / Vlot / Filmisch / Direct):

  | key | ease | scale on today's durations |
  |---|---|---|
  | smooth (default, = today) | power3.inOut | ×1 (0.85 s per title, 1.3 s overview) |
  | swift | power2.out | ×0.55 |
  | cinematic | sine.inOut | ×2 |
  | cut | — | 0 |

  Rapid stepping caps at 0.4 s power2.out. Reduced motion forces 0 and the control is disabled with a note.
- Swipe = a quick horizontal touch flick steps one title in snap mode
  (|dx| ≥ 48 px, |dx| > 1.5·|dy|, ≤ 300 ms, touch only). Slow drags keep rotating.
- Poster click `focus`: first tap focuses, a tap on the already focused poster opens
  the title. `open`: first tap opens. Enter opens the focused title; Home/End jump to
  first/last title.
- Start at: `resume` = last focused title (stored `loregeek:3d-last-title`); `next` =
  today's "Hier ben je"; changing it while the view is open jumps there.
  Fallback chain: chosen target → hereSlug → 0.
- FPS hint: < 30 fps for a 4 s window after 3 s warm-up (frames up to 1 s count as slow frames; deltas > 1 s reset the
  window) → toast "Loopt het stroef? Zet graphics op Snel." with action "Zet op Snel"
  (sets graphics `fast`), duration 10 s. Once, then 30 days snoozed
  (`loregeek:3d-fps-hint`). Skip when already `fast`, when `document.hidden`, and in
  test builds (`runtimeConfig.public.nativeStub`) unless `?fpsHint=1`.
- First visit auto-pick: when no settings are stored yet and the device looks weak
  (software WebGL renderer such as SwiftShader/llvmpipe, or `navigator.connection.saveData`),
  start on `fast`. Exempt in test builds unless `?autoGraphics=1`.
- Auto-tour: a "Tour" button next to Reset in the 3D timeline camera row plays titles
  from the focused one: flight per the chosen transition + 2.5 s pause. Any tap,
  wheel, key or drag stops it. Status pill "Tour · 12 van 68 · tik om te stoppen";
  button turns into "Stop tour". Under reduced motion it jumps per title.
- Watched posters are slightly dimmed by default (no setting).
- Reset to defaults button in the settings, toast with "Ongedaan maken".
- Worlds (`/explore/worlds`, WorldsCanvas, SolarSystemScene) is being dropped by another
  chat: only make the compile/type fixes needed there, no new features. Earth gets:
  theme, graphics, scroll speed (zoom), invert globe drag, transition, reduced motion,
  extras.
- Scroll rows show on `(any-pointer: fine)`, the swipe row on `(any-pointer: coarse)`.
- The desktop timeline hint text follows the settings (today it wrongly says "scroll to zoom" in snap mode).

## Settings model v3 (`app/utils/view3d.ts`)

`VIEW3D_SETTINGS_VERSION = 3`. Fields: `shape`, `worldsLayout` (kept while Worlds
exists), `theme`, `graphics`, `movement`, `scrollForward`, `scrollSpeed`,
`swipeForward`, `posterClick`, `startAt`, `favoriteHero`, `invertGlobeDrag`, `transition`.
Removed: `cardSize`, `phaseLabels`, `posterTitles`, `prevNext`, `cameraAutoReset`,
`layoutDrift`, `particleDensity`, `quality`, `watcherStyle`.

- `GRAPHICS_PROFILES` → `{ quality, particles, watcherStyle, drift }`.
- `nearestGraphics(source)`: fill missing with v2 defaults (medium, medium, sprite,
  false), weighted L1 distance (quality 2, others 1), ties → standard, then fast; none
  of the four fields present → standard.
- `parseView3dSettings` is field-by-field and must key on field presence, not `v`
  (`stores/view3d.ts` `update()` re-parses an object without `v`). `startAt` missing →
  `hero` if a valid `favoriteHero`, else `next`.
- `fromLegacyViewOptions`: keep movement, invertGlobeDrag, theme, favoriteHero (+ startAt
  hero); graphics via `nearestGraphics` when particleDensity/watcherStyle/layoutDrift present.
- `TRANSITION_PROFILES`, `flightProfile(transition, motion, baseSeconds, rapid?)` → `{ duration, ease }`.
- `SCROLL_PROFILES`: calm {step 100 px, cooldown 250 ms, zoom 0.6}, normal {40, 0, 1}, fast {20, 0, 1.7}.
- `sceneControls(settings)` → `{ wheelStep, swipeStep, scroll, posterClick, globeDragDirection }`.
- `sceneBehaviour` → `{ drift: profile.drift && !reduced, globeDragDirection }` (drop `follow`).

## Wiring (verify line numbers, the files move)

- `usePointerGesture.ts`: normalise `deltaMode` (lines ×16, pages ×viewport height);
  direction is applied by the timeline only, never in the shared composable (globe zoom must not flip).
  Record pointer-down time; compute a flick on pointer up (single pointer); expose `consumeFlick()`.
  Pure helper `utils/flick.ts` `flickDirection(dx, dy, ms, pointerType)`.
- `UniverseScene.vue`: snap wheel step uses `wheelStep`, threshold and cooldown; free zoom and the
  globe/solar zoom × `zoomFactor`; flick steps by `swipeStep` in snap mode; flights use `flightProfile`.
- `Universe.vue`: `onSelect` per posterClick; Enter/Home/End; start-at via
  `startIndex(slugs, { startAt, favoriteHero, hereSlug, lastSlug })` in `utils/favoriteHeroes.ts`;
  persist the last focused slug; drop the guards for phase labels and prev/next; auto-tour.
- `UniverseCanvas.vue` / `EarthCanvas.vue` (/ `WorldsCanvas.vue` compile only): pass
  `transition`, watcher style from the profile, card scale 1, poster titles always on; mount `FpsGuard`.
- `composables/useView3d.ts`: expose `profile`, `controls`, `transition`; `canvasKey = graphics:theme`.
- `stores/view3d.ts`: `reset()`; first-visit auto-pick.
- `utils/fpsMonitor.ts` (pure), `components/three/FpsGuard.vue` (renderless, `useLoop().onBeforeRender`),
  `composables/useSlowGraphicsHint.ts`.
- `View3dSettings.vue`: groups Weergave / Besturing / Beweging / Extra's per the design; desktop
  popover becomes the 3-column layout from the design.

## i18n

All nine locales (`ar en es it ja nl pt tr zh`), `explore.json` under `three.settings`
and `timeline.json` for hints. Add keys for groups.controls/motion, graphics.*,
scrollForward.*, scrollSpeed.*, swipeForward.*, posterClick.*, startAt.*,
transition.*, transitionReducedMeta, reset, resetDone, fpsHint.*, tour.*, and
timeline.view.hintSnap/hintFree/hintTouchSnap/hintTouchFree. Remove keys of removed controls.
`tests/unit/i18n.parity.test.ts` must stay green.

## Tests

- Update: `tests/unit/parity3d.test.ts`, `tests/unit/explore.phase10.test.ts`,
  `tests/unit/account.test.ts`, `tests/unit/sceneFraming.test.ts`.
- Add: `tests/unit/view3d.v3.test.ts`, `fpsMonitor.test.ts`, `flick.test.ts`, `timelineStart.test.ts`.
- E2E update: `tests/e2e/parity-3d.spec.ts`, `timeline-3d-v2.spec.ts`, `explore-3d.spec.ts`, `a11y.spec.ts`.
  Add `tests/e2e/view3d-controls.spec.ts` (wheel direction both ways, poster click both modes,
  start-at resume across reload, `?fpsHint=1` toast + action, reset, tour start/stop).

## Build order (each step: typecheck + unit tests green)

1. Model v3 + helpers + migration + unit tests.
2. Storage keys, store `reset()` + auto-pick, `useView3d`.
3. Fixed defaults in the scenes.
4. `View3dSettings.vue` restructure + i18n (9 locales).
5. Transition profiles.
6. Wheel: deltaMode, direction, speed.
7. Flick gesture.
8. Poster click + Enter/Home/End.
9. Start at + last-title persistence.
10. FPS guard + toast; dim watched posters.
11. Auto-tour, hint texts, `docs/3d-parity.md`, e2e updates + new spec.
