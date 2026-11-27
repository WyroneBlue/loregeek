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
| Six fixed spots per scene, high in the background | **Present**, same spots |
| Never with easter eggs off | **Present** |
| Earth globe | The old app had no Watcher on Earth either; not added (proposal: one spot behind the globe if wanted) |
| Sprite (painted silhouette) vs 3D model, `watcherStyle` | **Restored**: TheWatcher3D is back as a lit model. It now loads a textured model (`public/models/watcher/watcher.glb`, "Watcher(Textured)(Rigged)" by 3dworldz, CC BY 4.0); the old figure built from primitives (robe, mantle, collar, bald head) shows until it has loaded and stays as fallback. **Changed:** no glow, eye halos or additive particles (no-slop rule); the sprite lost its glow in phase 11. Both are a bit smaller (scale 5 instead of 8) so he fits in the overview shot instead of being cut off by the top of the screen. |
| Click/tap with a forgiving hit sphere | **Present** |
| Keyboard access | **Restored/new**: while he is in view, a labelled invisible button ("Iemand kijkt mee") sits over him (`EasterEggs/WatcherButton.vue`); Tab reaches it, Enter finds him |
| Discovery moment (vignette overlay with quote, 3.5 s) | **Changed** in phase 11 to the approved LYouF sheet "Je bent gezien" (eye, line, badge De Watcher + 200 XP, guest note). Present. |
| Discovery recorded once, badge `watcher_found` | **Present**: `easter_egg_discoveries` upsert with count + 1 (guest: `loregeek:extras`), badge via the server evaluation after `savedRevision` changes. A repeat find counts but shows no moment. |
| "Minder beweging" | He no longer breathes; he still turns to face the camera |
| Test hook | `?watcher=1` (and `&watcherSpot=0..5`) forces him in dev and E2E builds only |

## Other old extras

Infinity Stones, Snap and Stan Lee were already restored in phase 11 and are unchanged. Phase transitions, portal rings and particle backgrounds of the old list stay deleted (no-slop rule, they also delayed navigation).
