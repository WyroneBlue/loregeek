# 3D and Watcher parity

Every 3D and Watcher feature of the pre-rebuild app (commit `1403ab2`) next to the rebuilt app. Status: **present** (was already there after the rebuild), **restored** (was missing, brought back in this round), **changed** (on purpose different, reason given), **not restored** (with the alternative).

Settings live per device in `loregeek:3d-settings` (`utils/view3d.ts`, versioned with `v: 2`). Defaults equal the rebuilt look, so nothing changes until someone opens the settings. The old `lorely:settings` blob is migrated once (`migrateLegacySettings` in `utils/storage.ts`).

The settings are in the 3D settings sheet (mobile/tablet) and popover (desktop) of the 3D timeline, grouped as **Weergave**, **Camera**, **Sfeer** and **Extra's** (`components/three/View3dSettings.vue`). Werelden and Aarde now have the same sheet (dialog on desktop) with the options that apply there.

## Layouts

| Old | Old behaviour | Now |
|---|---|---|
| 3D timeline: 9 layouts (Phase Clusters, Galaxy, Spiral, Helix, Grid, Sphere, Ring, Zigzag, Vortex), default Phase Clusters, not stored | Posters glide to the new layout, camera frames the layout | **Restored**, all 9 (`utils/timelineLayout.ts`), with an icon and label each. Default stays Spiral (the rebuilt look); the choice is stored. Every layout works with phase chips, "Hier ben je", prev/next and the quality presets because they all keep one position per title in timeline order. |
| Phase Clusters | One arc per phase around a fixed centre | **Restored**, same centres and arcs; titles without a phase share one cluster |
| Werelden: 9 layouts (Orbital, Galaxy, Spiral, Helix, Grid, Sphere, Ring, Zigzag, Vortex) | Planet view layout picker | **Restored** (`worldsLayoutPositions` in `composables/usePlanetLayout.ts`), stored as `worldsLayout`, default Orbital. The overview shot frames each layout. |
| The other 16 of the original 25 planet layouts | Not offered in the old picker either | Not restored (they were already curated out before the rebuild) |

## Settings (old `AppSettings`)

| Old setting | Old behaviour | Now |
|---|---|---|
| `theme` (6 scene themes, `THEME_CONFIG`) | Recoloured the scene background and, via CSS variables, much of the UI | **Restored as scene theme** (Sfeer → Scènethema): background, nebulae, stars and timeline path of all three 3D scenes. **Changed:** never the UI tokens; the app keeps the MCU tokens. "Diepe ruimte" (default) is the rebuilt look. |
| `favoriteCharacter` + `startFromSlug` (17 heroes) | The 3D timeline opened at the hero's first title | **Restored** (Camera → Start bij favoriete held). "Naar Hier ben je" still jumps to the anchor. |
| `showPhaseLabels` | Phase headers in the old list | **Restored for 3D** (Weergave → Fase-labels): a name plate above the first poster of each phase. Default off (the rebuilt look). The list always shows its phase headers (approved design). |
| `cardSize` (small/medium/large) | Size of the old list cards | **Restored for 3D** (Weergave → Kaartgrootte): poster scale 0.8 / 1 / 1.25; the camera distance follows. The list keeps its approved row design. |
| `particleDensity` | Number of background particles | **Restored** (Sfeer → Deeltjesdichtheid): multiplies stars and path sparkles of the quality preset (0.45 / 1 / 1.6). Phase 10 had folded it into Kwaliteit; both exist again. |
| `showEasterEggs` | Hidden extras on/off | **Present** as "Verborgen extra's" (`loregeek:hidden-extras`); now also in Extra's in the 3D sheet |
| `watcherStyle` (sprite / 3d) | Sprite or 3D model of The Watcher | **Restored** (Extra's → Watcher-stijl, shown while extras are on) |
| `invertGlobeDrag` | Drag direction on the Earth globe | **Restored** (Camera → Globe-sleeprichting omkeren; in the Aarde sheet and the timeline sheet) |
| `layoutDrift` | Posters/worlds float slowly around their place | **Restored** (Camera → Drift) on the 3D timeline and Werelden; off under "Minder beweging" |
| `cameraAutoReset` | Camera flies to the focused title / world | **Restored** (Camera → Automatisch terugzetten), default on. Off: prev/next and picking change the selection but the camera stays. |
| `scrollBehavior` (snap / free) | Wheel steps per title, or pans freely | **Present** as Bewegen (Per titel / Vrij). **Changed:** Vrij zooms instead of panning sideways; panning only suited the wide Phase Clusters layout, zoom works for all nine. |
| `scrollToNextEnabled` | Prev/next buttons | **Present** (Vorige/volgende-knoppen) |
| `reducedMotion` | Turned the 3D view off entirely | **Present and changed** in phase 10: camera jumps, stars, nebulae and drift freeze. Now also a toggle in the 3D sheet (Sfeer → Minder beweging), same app-wide setting. |
| `language`, `autoplayTrailers` | Not 3D | Language is in Settings; autoplay trailers is outside this scope (no 3D meaning) |

New in phase 10 and kept: Kwaliteit (low/medium/high presets with pixel ratio and particle caps), Titels bij posters.

## Camera behaviour

| Old | Now |
|---|---|
| Drag to rotate, momentum, pinch zoom, ctrl+wheel zoom, tap to select | **Present** (`usePointerGesture`) |
| Auto-reset | **Restored**, see above |
| Drift | **Restored**, see above |
| Focus mode (fullscreen scene, Esc leaves) | **Restored** on the 3D timeline: Focusmodus button in the camera controls; hides navigation and panels, "Focus uit" button and Esc bring them back |
| Keyboard: ←/→ and ↑/↓ prev/next, Enter opens the detail panel, Esc closes panel / focus mode | ←/→ **present**, ↑/↓ **restored**, Esc for focus mode **restored**. **Changed:** Enter is not needed; the selected-title card is always visible and its links/buttons are in the tab order. |
| Reset camera | **Present** (Reset, plus zoom in/out buttons on desktop) |
| Invert globe drag | **Restored**, see above |

## The Watcher

| Old | Now |
|---|---|
| Spawns in the 3D timeline and the Werelden scene, one roll per visit | **Present** (`useWatcherSpawn`), rules now pure in `utils/watcherSpawn.ts` |
| Chance 15% before discovery, guaranteed after 5 misses in a row (pity counter on the device), 20% after discovery | **Present**, unit-tested with a seeded random |
| Six fixed spots per scene, high in the background | **Present**, same spots. Since the v2 top band (see below) the overview keeps the sky above the posters under the band, so you find him by tilting the camera up (drag upwards). |
| Never with easter eggs off | **Present** |
| Earth globe | The old app had no Watcher on Earth either; not added (proposal: one spot behind the globe if wanted) |
| Sprite (painted silhouette) vs 3D model, `watcherStyle` | **Restored, then redesigned** (design "De Watcher · buste in de scène"). The 3D style uses the textured, rigged model "Watcher(Textured)(Rigged)" by 3D MODELS (@3dworldz, Sketchfab, CC BY 4.0; credited in Settings > Over), loaded lazily on the first spawn and cached (`utils/watcherModel.ts`). Only his bust shows (head, collar, shoulders); below the chest he dissolves into the scene's background colour (a dithered cut lets the stars through; no edge shows in the open sky). He stands in the background in the direction of the spawn spot (`watcherBustPlacement`), always at the same size in the scene (scale 36), so the further away he stands, the smaller he looks. An unforced spawn turns the spot to a random direction around the scene (`turnSpot`) and gets a random depth: anywhere from near and lower (110 units from the centre, never closer than 60 units behind the rim of the layout, so never near a card) to far away (330 units). The camera looks down on the scene, so near he is large and low behind the cards and far away small and high in the open sky. He stands somewhere else every visit. A forced spawn (tests, the dev hook) keeps the six spots and the designed place: 150 units away or 90 behind the rim of a wider layout, with his head in the open sky above the cards; `&watcherDepth=0..1` gives a forced spawn a depth. He hides, as in the old app: a dark shade with a thin rim of light, two small eye lights and haze in the theme's nebula tints. The pointer on him (canvas or his button) or keyboard focus brings him out (`watcherLook`, `stepReveal`; test hook `data-watcher-revealed`); he never shows full colour. The model has no animations, so movement is made in code: breath and bob, the head follows the pointer a little and looks at you when revealed, the eye lights sit on the eye bones (they turn and tilt with the head), pulse and blink; under reduced motion he stands still. The primitive figure (robe, mantle, collar, bald head) gets the same treatment, shows while the model loads and stays when it cannot load; `data-watcher-variant` (model / figure / sprite) tells which. **Changed on purpose:** the eye lights and haze are additive again (the user asked for the old hidden look); the sprite is unchanged (no glow, scale 5 at the spot itself). |
| Click/tap with a forgiving hit sphere | **Present** |
| Keyboard access | **Restored/new**: while he is in view, a labelled invisible button ("Iemand kijkt mee") sits over him (`EasterEggs/WatcherButton.vue`); Tab reaches it, Enter finds him. Only while he stands in the free scene zone, so the button never lies over the band or a panel. |
| Discovery moment (vignette overlay with quote, 3.5 s) | **Changed** in phase 11 to the approved LYouF sheet "Je bent gezien" (eye, line, badge De Watcher + 200 XP, guest note). Present. |
| Discovery recorded once, badge `watcher_found` | **Present**: `easter_egg_discoveries` upsert with count + 1 (guest: `loregeek:extras`), badge via the server evaluation after `savedRevision` changes. A repeat find counts but shows no moment. |
| "Minder beweging" | He no longer breathes; he still turns to face the camera |
| Test hook | `?watcher=1` (with `&watcherSpot=0..5` and `&watcherDepth=0..1`) forces him, only for an admin account (server check, `useForcedExtras`) or in an automated test build; for everyone else, local dev included, the query is ignored |

## Other old extras

Infinity Stones, Snap and Stan Lee were already restored in phase 11. The Infinity Stones are collectibles: data in the `collectibles` table, managed in the admin panel (Verzamelobjecten), so more items (other franchises, Cap's shield, Mjolnir) can be added without code. Every item is a real 3D model: "Infinity Stones (Avengers)" by Anthony Yanez (@paulyanez, Sketchfab, CC BY 4.0; credited in Settings > Over and `public/models/stones/CREDITS.txt`). Per item the admin picks random or a fixed place (an area of the app and a slot there, or a random slot of that area). Random items move to another area every day and to another slot every visit (`utils/collectibleHunt.ts`); the three 3D views weigh more, so on most days one to three items hide in 3D (about 2 of 6 on average). In a 3D view the item floats beyond the cards or worlds (`easter-eggs/HiddenStone.vue`, `composables/useSceneCollectibles.ts`); on an ordinary page it sits in a designed slot (`easter-eggs/CollectibleSlot.vue`) as a small 3D model that only loads on that page (`CollectibleSpot.vue`). Hidden it is faint; the pointer or keyboard focus lights it up. An invisible labelled button gives keyboard and screen-reader access. Players see no place hints, only "x of y" per set. `?hunt=<code>[:area[:slot]]` and `?stones=turn,depth,height` force an item into view, only for an admin account or in an automated test build (`useForcedExtras`); E2E builds hide nothing without `?hunt=`. Phase transitions, portal rings and particle backgrounds of the old list stay deleted (no-slop rule, they also delayed navigation).

## 3D timeline v2 (Tres 5)

Design: `design/canon-keeper.pen`, XCpku (mobile), QSnfV (desktop), note dcgrh (callouts 1-6). Tres is on v5 (`@tresjs/core` 5.12, `@tresjs/nuxt` 5.10); the dev-only warning filter for the v4 `onUnmounted` warning is gone.

| Callout | Now |
|---|---|
| 1 Top band | Scrim `scrim-strong` to `scrim-clear` behind the header, phase chips and stone button (`components/timeline/UniverseBand.vue`), also on Werelden and Aarde. No glow, no blur. |
| 2 Bottom panel / dock | Mobile: solid `bg-raised` panel with the camera buttons, selected title, prev/next and hint. Desktop: full-width solid dock and a solid side panel. Werelden and Aarde: their location panel is solid too. |
| 3 Focus higher | The camera keeps looking at the focused poster, the frustum is shifted (`setViewOffset`) so it lands at 40% of the viewport height, centred in the free zone (`utils/sceneFraming.ts`, `composables/useSceneFraming.ts`). Applies to all nine layouts, Naar Hier ben je, prev/next, auto-reset and the overview. |
| 4 Infinity Stone | **Changed:** no button in the band any more; the Mind Stone hides in the scene as a 3D gem (see "Other old extras"). |
| 5 Hint | In the panel (mobile, under prev/next) and in the dock (desktop, under the camera buttons). |
| 6 Free zone | The page measures the band and panels (`composables/useSceneInsets.ts`) and passes them to the scene as insets; the poster framing (three wide, two tall) is fitted into that zone. Dev/E2E builds expose `data-scene-insets` and `data-focus-y`. |
