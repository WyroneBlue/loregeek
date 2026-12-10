# Key-moment clip research

Date: 2026-12-10

Proposal data: `key-moments.proposal.json` (kept outside the repo, in the session scratchpad). Result: 19 of 20 titles have at least one clip, 48 clips in total. All come from Marvel Entertainment (`@marvel`) or Spider-Man (`@spiderman`).

## Method

1. TMDB v3 `/movie/<id>/videos?language=en-US` (series: `/tv/85271/videos`, `/tv/84958/videos`, `/tv/84958/season/1/videos`). Kept `type == "Clip"` and `site == "YouTube"`. Also scanned other types for entries named "Clip" or "Scene".
2. Web search and YouTube search-result pages for "<title> | Official Clip" uploads by Marvel Entertainment that TMDB lacks.
3. Every candidate was checked with YouTube oEmbed (`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<id>&format=json`). A clip was kept only if the check returned HTTP 200 and `author_url` was `https://www.youtube.com/@marvel` or `https://www.youtube.com/@spiderman`. 401/403/404 were rejected.
4. Where the title alone left the content unclear, the video description, length and storyboard frames (`i.ytimg.com/vi/<id>/{1,2,3}.jpg`) were checked. That ruled out Shorts, promo montages and clips from the wrong season.
5. Clips were ranked against the key events in `data/context-summaries.json`. A slot went to a fan-favourite scene only when no clip for a key event existed.

Excluded on purpose: trailers, TV spots, teasers, featurettes, deleted or extended scenes, compilations, Shorts, Disney+ promo spots, and every non-allowed channel. Rejected channels seen: JoBloSuperheroes, JoBloMovieClips, IGN, TNT, ClevverMovies, ComicBookClub, topmovieclips, CIipsVault, Marvel UK, Marvel AU/NZ, Marvel Latino, Disney AU/NZ, Disney Studios IE, Sony Pictures Entertainment India, Netflix India and fan channels.

## Clips per title

### Iron Man 2 (`iron-man-2`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Iron Man vecht tegen Whiplash in Monaco | `XqzPe--I9OE` | Iron Man Fights Whiplash at the Monaco Grand Prix \| Iron Man 2 \| Official Clip | Marvel Entertainment (@marvel) | 200 | Whiplash's attack at the Grand Prix is the film's signature action beat and introduces its villain. |

### Thor (`thor`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Loki bij Laufey en de Frost Giants | `_nMx9Ka2M_w` | Loki Meets the Frost Giants \| Thor \| Official Clip | Marvel Entertainment (@marvel) | 200 | Loki's dealings with Laufey tie into his Frost Giant heritage, a key event of the film. |

### Captain America: The First Avenger (`captain-america-the-first-avenger`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Steve krijgt het Super Soldier Serum | `dmb2k5e-_w4` | Steve Rogers Transforms Into Captain America \| Captain America: The First Avengers \| Official Clip | Marvel Entertainment (@marvel) | 200 | The serum transformation is the origin of Captain America (key event). |
| 2 | Bucky valt van de trein | `THJ1kTC6UFs` | Steve and Bucky Train Sequence \| Captain America: The First Avenger \| Official Clip | Marvel Entertainment (@marvel) | 200 | Bucky's apparent death sets up the Winter Soldier arc (key event). |
| 3 | Captain America vecht tegen Red Skull | `1iDIXDgXyXY` | Captain America VS Red Skull Fight \| Captain America: The First Avenger \| Official Clip | Marvel Entertainment (@marvel) | 200 | The final fight on the Valkyrie leads to the Tesseract's loss and Steve's crash into the ice. |

### The Avengers (`the-avengers`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | De Avengers verenigen zich tegen de Chitauri | `cILXVO90DeI` | Avengers Assemble Against the Chitauri \| The Avengers \| Official Clip | Marvel Entertainment (@marvel) | 200 | The Battle of New York and the team's first full assemble (key event). |
| 2 | Fury vertelt over het Avengers Initiative | `-tBKkfahCFQ` | There Was An Idea... \| Avengers \| Official Clip | Marvel Entertainment (@marvel) | 200 | Fury's speech after Coulson's death is what forms the team (key event: the Avengers are formed). |
| 3 | Thor en Hulk vechten op de Helicarrier | `zCzkhuW0SQ8` | Thor VS Hulk Fight Scene \| The Avengers \| Official Clip | Marvel Entertainment (@marvel) | 200 | Loki's attack on the Helicarrier shows the team still falling apart before New York. |
| 4 | De Avengers eten shoarma | `sPemKns0mA4` | Avengers Eating Shawarma \| The Avengers Post Credit \| Official Clip | Marvel Entertainment (@marvel) | 200 | Fan-favourite post-credits scene that closes the film. |

### Iron Man 3 (`iron-man-3`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | De Mandarin blijkt acteur Trevor Slattery | `uqyqwrWV5HM` | Tony Stark Learns the Truth About Trevor Slattery \| Iron Man 3 \| Official Clip | Marvel Entertainment (@marvel) | 200 | The Mandarin twist is the film's defining reveal (key event). |
| 2 | Tony's armors redden hem en Rhodey | `Fg-FXVnp5KY` | Iron Man Suits Save Tony and Rhodey \| Iron Man 3 \| Official Clip | Marvel Entertainment (@marvel) | 200 | The House Party Protocol suits arrive for the finale, before Tony destroys them (key event). |

### Thor: The Dark World (`thor-the-dark-world`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Thor vecht tegen Malekith door de werelden | `kpEDUvU3dI8` | Marvel's Thor: The Dark World - Clip 7 | Marvel Entertainment (@marvel) | 200 | The Convergence finale where Thor stops Malekith and the Aether (Reality Stone). |

### Captain America: The Winter Soldier (`captain-america-the-winter-soldier`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Captain America vecht tegen de Winter Soldier | `V9bSSD-As6w` | Captain America Fights the Winter Soldier \| Captain America: The Winter Soldier \| Official Clip | Marvel Entertainment (@marvel) | 200 | Steve faces Bucky as the Winter Soldier ('You're my mission'), the film's core reveal (key event). |
| 2 | Gevecht in de lift | `KYATf2A5GCQ` | Elevator Fight Scene \| Captain America: The Winter Soldier \| Official Clip | Marvel Entertainment (@marvel) | 200 | The elevator ambush is where Steve learns HYDRA lives inside S.H.I.E.L.D. (key event). |

### Guardians of the Galaxy (`guardians-of-the-galaxy`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Groot offert zichzelf op | `AvWp8zUVYVs` | Groot's Sacrifice \| Marvel Studios' Guardians of the Galaxy \| Official Clip | Marvel Entertainment (@marvel) | 200 | Groot's sacrifice is a listed key event and the film's emotional peak. |

### Avengers: Age of Ultron (`avengers-age-of-ultron`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Vision wordt geboren | `T8eYicCBy1E` | The Birth of Vision \| Avengers: Age of Ultron \| Official Clip | Marvel Entertainment (@marvel) | 200 | Vision's creation from the Mind Stone is a listed key event; he also lifts Mjölnir. |
| 2 | Hulkbuster vecht tegen Hulk | `ooOSFvBa55w` | Hulkbuster VS Hulk Fight \| Avengers: Age of Ultron \| Official Clip | Marvel Entertainment (@marvel) | 200 | Wanda's mind control turns Hulk loose; iconic set piece that introduces her power. |
| 3 | De Avengers proberen Mjölnir op te tillen | `rgFjcUXyWW0` | Avengers Try to Lift Mjolnir \| Avengers: Age of Ultron \| Official Clip | Marvel Entertainment (@marvel) | 200 | Fan-favourite party scene; Steve nudging Mjölnir pays off in Endgame. |
| 4 | Sokovia stort neer | `XaVeC1-SqIY` | Sokovia Falls Clip - Marvel's Avengers: Age of Ultron | Marvel Entertainment (@marvel) | 200 | Ultron's plan comes together as Sokovia rises and falls, the film's finale. |

### Captain America: Civil War (`captain-america-civil-war`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Iron Man vecht tegen Cap en Bucky | `3Esr1y2ZXIg` | Iron Man, Captain America, and Winter Soldier Fight \| Captain America: Civil War \| Official Clip | Marvel Entertainment (@marvel) | 200 | The Siberia fight after the Howard and Maria Stark reveal splits the Avengers for good (key events). |
| 2 | Spider-Man en Team Iron Man tegen Giant-Man | `hU-VBdjqudI` | Spider-Man and Team Iron Man Fight Ant-Man \| Captain America: Civil War \| Official Clip | Marvel Entertainment (@marvel) | 200 | The airport battle of the two camps (key event: the Avengers split). |
| 3 | Tony bezoekt Peter Parker in Queens | `A6TCG0JtGL8` | Tony Stark Visits Peter Parker in Queens \| Captain America: Civil War \| Official Clip | Marvel Entertainment (@marvel) | 200 | Spider-Man's introduction to the MCU (key event). |
| 4 | Bucky vecht tegen Black Panther | `TV1MG9lXQuY` | Bucky VS Black Panther Fight Scene \| Captain America: Civil War \| Official Clip | Marvel Entertainment (@marvel) | 200 | Black Panther's first appearance in action (key event). |

### Doctor Strange (`doctor-strange`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Strange vangt Dormammu in een tijdlus | `DCrFkaZL254` | Dormammu Time Loop \| Doctor Strange \| Official Clip | Marvel Entertainment (@marvel) | 200 | Defeating Dormammu with the Time Stone loop is the film's climax (key event). |
| 2 | De Ancient One opent Strange's geest | `v7J8XH4bwzs` | The Ancient One Teaches Doctor Strange About Magic \| Doctor Strange \| Official Clip | Marvel Entertainment (@marvel) | 200 | Strange's first encounter with the mystic arts (key event: Strange learns magic). |

### Black Panther (`black-panther`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | T'Challa ontmoet zijn vader T'Chaka | `VM0IfxMGJE8` | The Ancestral Plane \| Black Panther \| Official Clip | Marvel Entertainment (@marvel) | 200 | T'Challa's visit to T'Chaka on the Ancestral Plane defines his journey as king. |
| 2 | Achtervolging door Busan | `oTa63T0DeZE` | Black Panther Car Chase \| Official Clip | Marvel Entertainment (@marvel) | 200 | Showcases Wakanda's technology (Shuri's remote-driven car, the suit) in action (key event). |

### Avengers: Infinity War (`avengers-infinity-war`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Thanos knipt met zijn vingers | `8BLyXCJis_I` | Thanos Snaps His Fingers \| Avengers: Infinity War \| Official Clip | Marvel Entertainment (@marvel) | 200 | The Snap wipes out half of all life (key event). |
| 2 | Thor ontmoet de Guardians of the Galaxy | `mWWf8zgh5Dk` | Thor Meets the Guardians of the Galaxy \| Avengers: Infinity War \| Official Clip | Marvel Entertainment (@marvel) | 200 | Thor is found after Thanos kills Loki and Heimdall; sets up Stormbreaker. |
| 3 | Tony, Peter en Strange tegen Ebony Maw | `CCWEkf24Mew` | Iron Man, Spider-Man and Doctor Strange's Park Fight \| Avengers: Infinity War \| Official Clip | Marvel Entertainment (@marvel) | 200 | The first fight against Thanos' Black Order in New York over the Time Stone. |
| 4 | Guardians ontmoeten Tony en Strange op Titan | `DgGxMLZVjxo` | Why is Gamora?! \| Avengers: Infinity War \| Official Clip | Marvel Entertainment (@marvel) | 200 | The Titan team forms just before the fight with Thanos. |

### Avengers: Endgame (`avengers-endgame`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Captain America tilt Mjölnir op | `5v0ZA47ZL8Y` | Captain America (Steve Rogers) Wields Mjolnir \| Avengers: Endgame \| Official Clip | Marvel Entertainment (@marvel) | 200 | The most cheered moment of the final battle (key event: final battle against Thanos' army). |
| 2 | Tony knipt: "I am Iron Man" | `yy98fTCa8SM` | "I Am Iron Man" \| Avengers: Endgame \| Official Clip | Marvel Entertainment (@marvel) | 200 | Tony sacrifices himself using the Infinity Stones (key event). |
| 3 | Hulk brengt iedereen terug met zijn knip | `IYOrqTGXzGs` | Hulk Snaps with the Infinity Gauntlet \| Avengers: Endgame \| Official Clip | Marvel Entertainment (@marvel) | 200 | Hulk's snap restores the vanished half of life (key event). |
| 4 | Oude Steve geeft het schild aan Sam | `ESdg6lXNJA4` | Steve Passes the Captain America Shield to Sam \| Avengers: Endgame \| Official Clip | Marvel Entertainment (@marvel) | 200 | Old Steve passes the shield to Sam Wilson (key event). |

### WandaVision (`wandavision`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Wanda wordt de Scarlet Witch | `SHMM4abUWfk` | Wanda Becomes the Scarlet Witch \| WandaVision \| Official Clip | Marvel Entertainment (@marvel) | 200 | Wanda becomes the Scarlet Witch in the finale against Agatha (key events). |
| 2 | Vision: verdriet is liefde die blijft | `ETlyrQTwioQ` | What is Grief if Not Love Persevering? \| WandaVision \| Official Clip | Marvel Entertainment (@marvel) | 200 | The 'grief is love persevering' flashback explains why Wanda built the Hex. |

### Loki (season 1) (`loki`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Mobius laat Loki de TVA zien | `t_hzOYHNOaU` | “Introducing Agent Mobius” Clip \| Marvel Studios’ Loki \| Disney+ | Marvel Entertainment (@marvel) | 200 | Introduces the TVA and Mobius in episode 1 (key event: the TVA is introduced). |

### Spider-Man: No Way Home (`spider-man-no-way-home`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | De drie Spider-Men ontmoeten elkaar | `Os7s1HuNRyw` | All Three Spideys Learn About Each Other \| Spider Man: No Way Home \| With Captions | Spider-Man (@spiderman) | 200 | Spider-Men from three universes meet (key event). |
| 2 | Peter verstoort de spreuk van Strange | `eH_QbFQFyMg` | SPIDER-MAN: NO WAY HOME Clip - Peter Ruins Runes | Spider-Man (@spiderman) | 200 | The botched forgetting spell opens the multiverse and drives the whole plot. |
| 3 | De Spider-Men genezen de schurken | `HRVwQnl8XwI` | Curing The Villains \| Spider-Man: No Way Home | Spider-Man (@spiderman) | 200 | The three Spideys cure the villains in the Statue of Liberty finale. |
| 4 | Peters identiteit wordt onthuld | `3hshqAdwrnQ` | SPIDER-MAN: NO WAY HOME Clip - Outed \| With Captions | Spider-Man (@spiderman) | 200 | Mysterio's reveal of Peter's identity is why he asks Strange for help. |

### Doctor Strange in the Multiverse of Madness (`doctor-strange-in-the-multiverse-of-madness`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Strange ontdekt dat Wanda de vijand is | `VepJbZ4UJyc` | Doctor Strange & Wanda in the Garden \| Doctor Strange in the Multiverse of Madness \| Official Clip | Marvel Entertainment (@marvel) | 200 | The garden scene reveals Wanda as the villain driven by the Darkhold (key event). |
| 2 | America Chavez valt door het multiversum | `Mn83jrfQZKg` | America Chavez Goes Multiverse Hopping \| Doctor Strange in the Multiverse of Madness \| Official Clip | Marvel Entertainment (@marvel) | 200 | Introduces America Chavez and multiverse travel (key event). |
| 3 | Zombie-Strange neemt het op tegen Wanda | `Bl47IKMr4AQ` | Zombie Doctor Strange Fight \| Doctor Strange: Multiverse of Madness \| Official Clip | Marvel Entertainment (@marvel) | 200 | Strange dreamwalks into a dead variant for the final fight with Wanda. |

### Thor: Ragnarok (`thor-ragnarok`)

| # | Label (nl) | YouTube id | YouTube title | Channel | oEmbed | Why this moment |
|---|---|---|---|---|---|---|
| 1 | Thor en Loki ontmoeten Hela | `5bIBjrjVl8M` | Thor and Loki Meet Hela \| Thor: Ragnarok \| Official Clip | Marvel Entertainment (@marvel) | 200 | After Odin dies, Hela appears and destroys Mjölnir (key events). |
| 2 | Thor vecht tegen Hulk in de arena | `GlKbCEJrJwY` | Thor and Hulk Fight in the Grandmaster's Arena \| Thor: Ragnarok \| Official Clip | Marvel Entertainment (@marvel) | 200 | The Contest of Champions on Sakaar, the film's most famous set piece. |
| 3 | Thor vertelt het slangenverhaal van Loki | `kQfR4nPcQ-E` | Loki Turns Thor Into Snake Story \| Thor: Ragnarok \| Official Clip | Marvel Entertainment (@marvel) | 200 | Fan-favourite brotherly moment ('I'm a snake'). |

## Titles with no official clip

### The Incredible Hulk (`the-incredible-hulk`)
- TMDB has one Clip (`DIhrvt8o2io`, "University Battle"), uploaded by `@JoBloMovieClips`, so it was rejected.
- Web and YouTube search for "The Incredible Hulk Official Clip" found only JoBlo uploads (`jN724hd9Jao`, `XhrroY_GKBg`, `0ix43KHEfb8`) and fan uploads. Marvel Entertainment has a "Hulk Smash!" compilation and a comic-book trailer, neither from the film. This is likely a rights issue: Universal distributed the film.

## Titles with fewer than 4 clips: what was searched and rejected

- Iron Man 2: only the Monaco clip is a full Marvel scene clip. `3_gV9VacR0Y` ("Your favorite driver's favorite driver.") is a short promo cut of the same scene. The 2010 "Nick Fury", "New Element", "Final Fight" and "Father's Message" clips are all JoBlo. `hA5Nu2B2uvM` ("Tony's New Assistant") returns 403.
- Thor: only "Loki Meets the Frost Giants". The other Thor 2011 clips found ("Mighty Again", "Destroyer Destroyed", the Frost Giant reveal) are JoBlo or fan uploads, or return 404.
- Thor: The Dark World: only `kpEDUvU3dI8` ("Clip 7", Marvel Entertainment, 2013). Rejected: the TMDB clips (Marvel AU/NZ, Marvel UK: regional), "Escape From Asgard" (Marvel UK), "Malekith Wakes Up" (IGN), "Goodbye, Loki" (JoBlo). Marvel's own other uploads for this film are TV spots, trailers and deleted scenes.
- Iron Man 3, The Winter Soldier, Doctor Strange, Black Panther, Guardians of the Galaxy: only what Marvel Entertainment posted as "Official Clip" (2025-2026). Black Panther's 2018 clips "It's A Set Up" and "Kinetic Energy" are on `@marvel`, but their descriptions are empty and the content is unverified, so they were left out. The Killmonger ritual-combat clip found online is TNT's.
- Multiverse of Madness: 3 clips. The Marvel "Illuminati" uploads are 16-second TV spots. "Gargantos" clip IDs return 404.
- WandaVision: 2 clips. `Axpmu8VJjfM` (Halloween, `@marvel`) is valid but no key moment. The 2021 promo uploads ("Sitcom Clip", "Extended Clip", "We've All Been There") are teaser or minor material. `gxd09SYXMjI` and `2aViL4wp39Q` are IGN.
- Loki (season 1): 1 clip, "Introducing Agent Mobius" (`t_hzOYHNOaU`, `@marvel`, episode 1). Rejected:
  - `T-MUZP_rtzE` ("Loki and the Multiversal World Tree", `@marvel`) is from the season 2 finale.
  - `wv6l6FIJkAY` ("It's Not a Fair Fight" chase) is season 2 (1893 Chicago).
  - `G4JuopziR3Q` ("Exclusive Clip", `@marvel`, May 2021) has storyboard frames from different settings (Gobi desert, TVA elevator), so it may be a promo montage rather than one scene. Uncertain, left out.
  - The TMDB Loki entries are all trailers, teasers, featurettes or recaps.

Note: the `loki` entry in `data/context-summaries.json` lists season 2 events (Loki becomes the god holding the multiverse together). If that entry is meant to cover both seasons, `T-MUZP_rtzE` would be a strong first clip.

## New channels needing approval

None are needed for this proposal. For reference, one global channel came up:
- Sony Pictures Entertainment, `author_url` `https://www.youtube.com/@sonypictures`. Holds No Way Home uploads (`xUxR0xlASB4` "Lola's Request", `ww_Vz7-buOk` "First 10 Minutes") that duplicate or fall below what `@spiderman` already has. No clip from it is used.

## Uncertain picks

- Thor `_nMx9Ka2M_w`: title "Loki Meets the Frost Giants", description "Loki Laufeyson, the rightful heir of Jotunheim". From the frames, this is Loki with Laufey on Jotunheim, not the scene where he discovers his blue skin. The label is kept neutral.
- Thor: The Dark World `kpEDUvU3dI8`: a 2013 pre-release clip with a generic title ("Clip 7"). The description says Thor and Malekith battle across realms (Convergence finale).
- No Way Home `3hshqAdwrnQ` ("Outed"): the description has no plot text. The title and the film's opening make it the Mysterio identity reveal.
