# Content drafts (phase 0, block 8 from phase 5)

Every editorial text written during phase 0 is a **DRAFT** until you approve it. Approve or change per block; each block names the file and field it lives in.

**Tests on draft content.** These tests are green, but only on the drafts below. Report them as "green on draft content" until the matching block is approved:

| Test (file `tests/unit/catalog.counts.test.ts`) | Depends on block |
|---|---|
| `Doomsday chain is 8 titles (draft content)` | 1 |
| `quiz spoiler terms (draft content)` | 4, 5 |
| `retcon visibility (draft content)` | 2, 3 |
| `location visibility (draft content)` | 6 |

Spoiler rule used for every draft: a text may only reveal what the title it belongs to (or the title in `spoiler_after_slug` / `retcon_mention_slugs`) reveals, measured in release order.

## Status: release blockers

Everything below is still a draft and blocks the release until you approve it. Fill in the last column when you do.

| Item | Block | File / field | Status | Approved |
|---|---|---|---|---|
| Legal text (terms + privacy), incl. contact placeholder `[contact e-mail]` | 8 | `i18n/locales/{nl,en}/profile.json` `legal.*` | Concept, release blocker | |
| 49 location texts (`description_safe`, `spoiler_after_slug`) | 6 | `data/locations.json` | Concept, release blocker | |
| Quiz distractors; Q6, Q9, Q12 and Q30 are called out: the question itself changed or is optional | 4 | `data/quiz-questions.json` | Concept, release blocker | |
| Doomsday 8 prerequisites | 1 | `data/context-summaries.json` entry `avengers-doomsday` | Concept, release blocker | |
| Brand New Day retcon note | 2 | `data/mcu-titles.json` `spider-man-brand-new-day.retcon_notes` | Concept, release blocker | |
| Retcon mention lists | 3 + appendix | `data/mcu-titles.json` `retcon_mention_slugs` | Concept, release blocker | |

## 1. Avengers: Doomsday prerequisites

File `data/context-summaries.json`, new entry `avengers-doomsday` with `summary: null` (no recap yet, so it does not count toward the 20 recaps). None of these eight has its own prerequisites in the file, so the recursive chain is exactly these 8 ("Bekijk de 8 titels"). Reasons are based on publicly announced cast only.

| # | Title | Why |
|---|---|---|
| 1 | Shang-Chi and the Legend of the Ten Rings | Shang-Chi is in the announced cast. |
| 2 | Black Panther: Wakanda Forever | Introduces the current Black Panther and Namor, both announced. |
| 3 | Ant-Man and the Wasp: Quantumania | Last Ant-Man story before Doomsday; Ant-Man is announced. |
| 4 | Loki Season 2 | Sets up the state of the multiverse and Loki's role in it. |
| 5 | Deadpool & Wolverine | Brings the Fox X-Men universe into the MCU; several announced X-Men and Gambit come from there. |
| 6 | Captain America: Brave New World | Sam Wilson's first film as Captain America. |
| 7 | Thunderbolts* | Sets up the team that joins the Avengers line-up. |
| 8 | The Fantastic Four: First Steps | Introduces the Fantastic Four, all announced for Doomsday. |

Alternatives you might prefer: Avengers: Endgame (would pull in the whole Infinity Saga chain), The Marvels, Spider-Man: Brand New Day.

## 2. Spider-Man: Brand New Day retcon note

File `data/mcu-titles.json`, `spider-man-brand-new-day.retcon_notes`.

- Before: `Introduceert Jean Grey / X-Men in de MCU`
- After: `Bouwt voort op het einde van Spider-Man: No Way Home: de wereld weet niet meer wie Peter Parker is.`
- `retcon_mention_slugs`: `spider-man-no-way-home`

Only uses what the official overview already says. Note: `characters` of this title still lists "Jean Grey"; that list is not part of this block, but it reveals the same thing the old note did.

## 3. Retcon mention lists

File `data/mcu-titles.json` and `data/multiverse-titles.json`, new field `retcon_mention_slugs` on every title with `retcon_notes`. The block "Later aangepast" shows only when the title and every slug in this list are watched. An empty list means the note only covers the title itself.

Judgement calls:
- `x-men-origins-wolverine` names no title; `deadpool-fox` is added because that is where the retcon happens.
- `deadpool-2-fox` gets `deadpool-and-wolverine` as well, because "relevant voor MCU via multiverse" hints at it.
- `spider-man-no-way-home`, `deadpool-and-wolverine`, `ms-marvel` describe their own content, so they need nothing else.
- `jessica-jones` and `what-if` say "characters/elements appear in the MCU" without naming a title; left empty. Open question: should they point at a title?

## 4. Quiz distractors

File `data/quiz-questions.json`. Rule: every option must come from the question's own title or an earlier release, or be neutral (not a Marvel term). Correct answers are unchanged except where the question itself had to change (Q6, Q9, Q12).

Why per question:
- Q1: FRIDAY (Age of Ultron), EDITH (Far From Home), KAREN (Homecoming) are later; replaced by neutral AI names.
- Q2: "Siberische bunker" hints at the Civil War finale.
- Q3: Mark Ruffalo only plays Banner from The Avengers on; Lou Ferrigno is in The Incredible Hulk itself.
- Q4: "Convergentie" is The Dark World.
- Q6: the question itself leaked: the gem is only named the Mind Stone in Age of Ultron, and all options were later stone names. New question is answerable from The Avengers.
- Q7: Kree (Guardians), Skrulls (Captain Marvel), Dark Elves (The Dark World) are all later.
- Q9: the Aether is only called the Reality Stone in Infinity War; all options were later stone names. New question stays inside The Dark World.
- Q10: The Hand (Daredevil) and Leviathan (Agent Carter) are 2015.
- Q12: Space, Time and Soul Stone are named in Infinity War; options now use earlier objects.
- Q15: Quentin Beck (Far From Home) and Norman Osborn (No Way Home in the MCU) are later; options are now all Homecoming villains.
- Q16: Vormir is Infinity War.
- Q17: Uru and Carbonadium could not be placed safely, Adamantium is Fox-only; replaced by real metals (Palladium is from Iron Man 2).
- Q27: the Fantastic Four only arrive in First Steps (2025).
- Q29: Bill Foster is Ant-Man and the Wasp; Darren Cross is Ant-Man itself.
- Q30: not a spoiler leak, but "The Mandarin" made the question ambiguous (Wenwu is called that in the film) and "Fu Manchu" is a racist caricature. Optional; revert if you disagree.

### Quiz changes, old → new (correct answer in bold)

**Q1** · Iron Man (`iron-man`)
- Options before: FRIDAY / **JARVIS** / EDITH / KAREN
- Options after: SIRI / **JARVIS** / HAL / MAX

**Q2** · Iron Man (`iron-man`)
- Options before: **Een Afghaanse grot** / Een Siberische bunker / Een ondergrondse basis / Een verlaten mijn
- Options after: **Een Afghaanse grot** / Een bergbunker / Een ondergrondse basis / Een verlaten mijn

**Q3** · The Incredible Hulk (`the-incredible-hulk`)
- Options before: Mark Ruffalo / Eric Bana / **Edward Norton** / Bill Bixby
- Options after: Lou Ferrigno / Eric Bana / **Edward Norton** / Bill Bixby

**Q4** · Thor (`thor`)
- Options before: **De Bifrost** / De Convergentie / Yggdrasil / De Tesseract-brug
- Options after: **De Bifrost** / De Sterrenpoort / Yggdrasil / De Tesseract-brug

**Q6** · The Avengers (`the-avengers`)
- Question: ~~Welk Infinity Stone zit in Loki's scepter?~~ → Waarmee neemt Loki de geest van Hawkeye en Erik Selvig over?
- Options before: Power Stone / Space Stone / **Mind Stone** / Reality Stone
- Options after: **Met zijn scepter** / Met de Tesseract / Met een gif / Met Mjolnir

**Q7** · The Avengers (`the-avengers`)
- Options before: De Kree / **De Chitauri** / De Skrulls / De Dark Elves
- Options after: De Frost Giants / **De Chitauri** / De Asgardiërs / Buitenaardse robots

**Q9** · Thor: The Dark World (`thor-the-dark-world`)
- Question: ~~Welke Infinity Stone is de Aether?~~ → Wie wil de Aether gebruiken om het universum in duisternis te storten?
- Options before: Power Stone / Soul Stone / **Reality Stone** / Time Stone
- Options after: **Malekith** / Laufey / Loki / Odin

**Q10** · Captain America: The Winter Soldier (`captain-america-the-winter-soldier`)
- Options before: A.I.M. / **HYDRA** / The Hand / Leviathan
- Options after: A.I.M. / **HYDRA** / De Ten Rings / Hammer Industries

**Q12** · Avengers: Age of Ultron (`avengers-age-of-ultron`)
- Question: ~~Uit welke Infinity Stone is Vision geboren?~~ → Wat zit er in het voorhoofd van Vision?
- Options before: Space Stone / Time Stone / **Mind Stone** / Soul Stone
- Options after: **De Mind Stone** / De Tesseract / De Aether / Een arc reactor

**Q15** · Spider-Man: Homecoming (`spider-man-homecoming`)
- Options before: Norman Osborn / **Adrian Toomes** / Mac Gargan / Quentin Beck
- Options after: Herman Schultz / **Adrian Toomes** / Mac Gargan / Phineas Mason

**Q16** · Thor: Ragnarok (`thor-ragnarok`)
- Options before: Knowhere / Xandar / **Sakaar** / Vormir
- Options after: Knowhere / Xandar / **Sakaar** / Jotunheim

**Q17** · Black Panther (`black-panther`)
- Options before: Adamantium / **Vibranium** / Uru / Carbonadium
- Options after: Titanium / **Vibranium** / Palladium / Platina

**Q27** · Deadpool & Wolverine (`deadpool-and-wolverine`)
- Options before: S.H.I.E.L.D. / De X-Men / **De TVA** / De Fantastic Four
- Options after: S.H.I.E.L.D. / De X-Men / **De TVA** / De Avengers

**Q29** · Ant-Man (`ant-man`)
- Options before: Tony Stark / Howard Stark / **Hank Pym** / Bill Foster
- Options after: Tony Stark / Howard Stark / **Hank Pym** / Darren Cross

**Q30** · Shang-Chi and the Legend of the Ten Rings (`shang-chi-and-the-legend-of-the-ten-rings`)
- Options before: The Mandarin / **Xu Wenwu** / Iron Fist / Fu Manchu
- Options after: Death Dealer / **Xu Wenwu** / Iron Fist / Razor Fist

## 5. Spoiler terms

New file `data/spoiler-terms.json`: term → slug of the title that introduces it (104 terms). The check in `shared/catalog/quiz.ts` (`findQuizSpoilerLeaks`) fails when a question or option contains a term introduced by a title released after the question's title. Matching is case-insensitive on whole words.

Choices to confirm:
- "Later" means **release order**. A viewer who watches in story order (Captain Marvel early) could still meet a Phase 1 term before seeing its title. Stricter alternative: require "earlier in both release and story order".
- Where the first appearance is unclear, the term points at the later candidate (all individual stone names → Infinity War).
- Only terms we are sure of are listed; the list is not a full glossary.

## 6. Locations: safe texts and spoiler_after_slug

File `data/locations.json`, new fields `description_safe` (always shown, written for someone who has seen nothing) and `spoiler_after_slug` (the existing `description` is now the extended text, shown once that title is watched or the spoiler filter is off). `spoiler_after_slug` is the latest release among the events the extended text mentions.

Possible data errors in the existing extended texts (not changed, please check):
- `los-angeles` says Ironheart's workshop is in Los Angeles (the series is set in Chicago).
- `missouri` claims "several Avengers facilities"; its `title_slugs` are Captain Marvel and Agents of S.H.I.E.L.D., not Guardians.
- `jersey-city` calls Kamala "the youngest Avenger"; set to after The Marvels for that reason.
- The location names `ego` and `citadel-end-of-time` themselves hint at reveals; names are not part of this block.

### All 49 locations

| id | Safe text (always visible) | spoiler_after_slug | Extended text (existing `description`) |
|---|---|---|---|
| `earth` | Humanity's home world, where most of the saga's stories begin. | The Avengers (`the-avengers`) | Humanity's home world and the most contested planet in the universe. Home to the Avengers, S.H.I.E.L.D., and countless heroes. |
| `asgard` | Home of the Asgardians and one of the Nine Realms. | Avengers: Endgame (`avengers-endgame`) | Home of the Asgardians, connected to the Nine Realms through the Bifrost. Destroyed during Ragnarök, its people now reside in New Asgard on Earth. |
| `jotunheim` | Frozen realm of the Frost Giants, one of the Nine Realms. | Thor (`thor`) | Frozen realm of the Frost Giants, one of the Nine Realms connected to Asgard. |
| `hel` | The Asgardian realm of the dead. | Thor: Ragnarok (`thor-ragnarok`) | The Asgardian realm of the dead, ruled by Hela before her defeat during Ragnarök. |
| `svartalfheim` | A dark, barren world and one of the Nine Realms. | Thor: The Dark World (`thor-the-dark-world`) | Dark world of the Dark Elves, led by Malekith. One of the Nine Realms. |
| `muspelheim` | Realm of fire and one of the Nine Realms. | Thor: Ragnarok (`thor-ragnarok`) | Realm of fire, home to the fire demon Surtur. Played a key role in the destruction of Asgard. |
| `nidavellir` | Home of the Dwarves and a legendary forge, one of the Nine Realms. | Avengers: Infinity War (`avengers-infinity-war`) | Home of the Dwarves and the forge of Eitri, where Stormbreaker and the Infinity Gauntlet were created. |
| `vanaheim` | One of the Nine Realms, home to the Vanir. | Thor: The Dark World (`thor-the-dark-world`) | One of the Nine Realms, home to the Vanir. Briefly featured during Asgardian campaigns. |
| `alfheim` | One of the Nine Realms. | Thor (`thor`) | Home of the Light Elves, one of the Nine Realms. |
| `sakaar` | A junkyard planet surrounded by wormholes, ruled by an eccentric host. | Thor: Ragnarok (`thor-ragnarok`) | A chaotic planet surrounded by wormholes, ruled by the Grandmaster. Home to the Contest of Champions. |
| `titan` | A distant planet far beyond the reach of Earth. | Eternals (`eternals`) | Former homeworld of Thanos and the Eternals of Titan. Now a desolate wasteland. |
| `xandar` | A peaceful world and home of the Nova Corps. | Avengers: Infinity War (`avengers-infinity-war`) | Homeworld of the Nova Corps and capital of the Nova Empire. Attacked by Ronan and later Thanos. |
| `knowhere` | A remote mining outpost at the edge of the galaxy. | Guardians of the Galaxy Vol. 3 (`guardians-of-the-galaxy-vol-3`) | The severed head of a Celestial, used as a mining colony and now the headquarters of the Guardians of the Galaxy. |
| `vormir` | A desolate, mist-covered planet. | Avengers: Endgame (`avengers-endgame`) | Desolate planet where the Soul Stone was guarded by the Red Skull. The site of great sacrifice. |
| `ego` | A lush, strangely perfect planet at the far edge of the galaxy. | Guardians of the Galaxy Vol. 2 (`guardians-of-the-galaxy-vol-2`) | A living Celestial in planet form, father of Peter Quill. Destroyed by the Guardians. |
| `morag` | An abandoned, flooded planet that was once home to an ancient civilization. | Guardians of the Galaxy (`guardians-of-the-galaxy`) | Abandoned planet where Star-Lord found the Orb containing the Power Stone. |
| `contraxia` | An icy pleasure planet frequented by the Ravagers. | Guardians of the Galaxy Vol. 2 (`guardians-of-the-galaxy-vol-2`) | An icy pleasure planet frequented by the Ravagers. |
| `hala` | Homeworld of the Kree, a militaristic alien civilization. | Captain Marvel (`captain-marvel`) | Homeworld of the Kree Empire, a militaristic alien civilization. |
| `tarnax-iv` | A distant world of the Skrulls. | Captain Marvel (`captain-marvel`) | Homeworld of the Skrulls before its destruction, sparking the Skrull refugee crisis. |
| `quantum-realm` | A subatomic dimension that can only be reached by shrinking down. | Ant-Man and the Wasp: Quantumania (`ant-man-and-the-wasp-quantumania`) | A subatomic dimension beyond time and space, accessible through Pym Particles. Home to Kang's domain and Chronopolis. |
| `mirror-dimension` | A parallel dimension where reality bends like folding glass. | Doctor Strange (`doctor-strange`) | A parallel dimension used by sorcerers for training and containment. Reality bends like folding glass. |
| `dark-dimension` | A dimension beyond time, feared by sorcerers. | Doctor Strange (`doctor-strange`) | A dimension beyond time ruled by Dormammu. Source of forbidden power for dark sorcerers. |
| `astral-plane` | A spiritual dimension where the soul can leave the body. | Doctor Strange (`doctor-strange`) | A spiritual dimension where the soul exists independently of the body. Used by sorcerers for astral projection. |
| `ancestral-plane` | A spiritual dimension tied to Wakandan tradition. | Black Panther (`black-panther`) | A spiritual dimension accessed through the Heart-Shaped Herb, where Black Panthers commune with ancestors. |
| `ta-lo` | A hidden, mystical realm full of mythical creatures. | Shang-Chi and the Legend of the Ten Rings (`shang-chi-and-the-legend-of-the-ten-rings`) | A mystical pocket dimension home to mythical creatures and Shang-Chi's mother's people. |
| `wakanda` | An African nation that rarely lets outsiders in. | Black Panther (`black-panther`) | A technologically advanced African nation powered by Vibranium, hidden from the world for centuries. |
| `kamar-taj` | A hidden compound in Nepal where students of the mystic arts train. | Doctor Strange (`doctor-strange`) | Hidden compound in Nepal where the Masters of the Mystic Arts train. Headquarters of the Sorcerer Supreme. |
| `the-void` | A desolate wasteland, far removed from ordinary time. | Loki (`loki`) | A wasteland at the end of time where pruned variants are sent by the TVA. Home to Alioth. |
| `citadel-end-of-time` | A remote fortress said to stand at the very end of time. | Loki (`loki`) | The fortress of He Who Remains beyond the Void, where the Sacred Timeline was controlled. |
| `tva` | A bureaucratic organization that exists outside of time. | Loki (`loki`) | Bureaucratic organization existing outside of time, tasked with monitoring and pruning timeline branches. |
| `new-york-sanctum` | The city that never sleeps, and a magnet for superhuman trouble. | Doctor Strange (`doctor-strange`) | The most eventful city in the MCU. Home to the Avengers Tower, Sanctum Sanctorum, and countless battles. |
| `hells-kitchen` | A gritty Manhattan neighborhood watched over by street-level heroes. | Jessica Jones (`jessica-jones`) | A gritty Manhattan neighborhood protected by street-level heroes. Battleground of Daredevil, Jessica Jones, and Luke Cage. |
| `malibu` | Tony Stark's clifftop mansion overlooking the Pacific Ocean. | Iron Man 3 (`iron-man-3`) | Tony Stark's clifftop mansion overlooking the Pacific Ocean. Destroyed by the Mandarin's attack. |
| `los-angeles` | A sprawling West Coast city with its share of heroes. | Ironheart (`ironheart`) | West coast hub of MCU activity. Home to She-Hulk's law practice, Ironheart's workshop, and Agent Carter's SSR office. |
| `san-francisco` | A Bay Area city that Scott Lang calls home. | Ant-Man (`ant-man`) | Home base of Scott Lang and the Pym family. The city where Ant-Man first suited up. |
| `washington-dc` | Seat of the U.S. government. | Captain America: The Winter Soldier (`captain-america-the-winter-soldier`) | Seat of U.S. government and S.H.I.E.L.D. operations. Where the Winter Soldier was unleashed and HYDRA was exposed. |
| `london` | Britain's capital, no stranger to strange events. | Moon Knight (`moon-knight`) | Site of the Dark Elf convergence battle and Moon Knight's encounters with the Egyptian gods. |
| `sokovia` | A small Eastern European nation with a turbulent history. | Avengers: Age of Ultron (`avengers-age-of-ultron`) | Eastern European nation devastated by Ultron's plan to create an extinction-level meteor. The birthplace of Wanda and Pietro Maximoff. |
| `budapest` | A city behind a long-running private joke between Natasha Romanoff and Clint Barton. | Black Widow (`black-widow`) | The city where Natasha Romanoff and Yelena Belova dismantled the Red Room. A running reference between Natasha and Clint. |
| `lagos` | A bustling Nigerian city. | Captain America: Civil War (`captain-america-civil-war`) | Nigerian city where the Avengers' botched mission led to civilian casualties and the Sokovia Accords. |
| `cairo` | An ancient city on the Nile, steeped in Egyptian mythology. | Moon Knight (`moon-knight`) | Ancient city where Moon Knight confronted Ammit and Arthur Harrow among the Egyptian gods. |
| `macau` | A glittering city of casinos and underground fight clubs. | Shang-Chi and the Legend of the Ten Rings (`shang-chi-and-the-legend-of-the-ten-rings`) | Where Shang-Chi was drawn back into the world of the Ten Rings through an underground fighting tournament. |
| `new-asgard` | A small Norwegian fishing town. | Avengers: Endgame (`avengers-endgame`) | A small Norwegian fishing town where the surviving Asgardians settled after Ragnarök. Led by Valkyrie. |
| `westview` | A quiet New Jersey suburb with picture-perfect, sitcom-like charm. | WandaVision (`wandavision`) | A small New Jersey town trapped in Wanda Maximoff's Hex, transformed into a sitcom reality by her grief. |
| `jersey-city` | Home of Kamala Khan, a teenager with big dreams. | The Marvels (`the-marvels`) | Home of Kamala Khan, the youngest Avenger. Where Ms. Marvel first discovered her cosmic powers. |
| `tulsa` | An Oklahoma city at the heart of the Choctaw Nation. | Echo (`echo`) | Oklahoma city where Maya Lopez reconnected with her Choctaw heritage and confronted the Kingpin's criminal empire. |
| `missouri` | A Midwestern U.S. state. | Guardians of the Galaxy Vol. 2 (`guardians-of-the-galaxy-vol-2`) | Birthplace of Peter Quill and where Ego first visited Earth. Also home to several Avengers facilities. |
| `korea` | South Korea's capital, home to cutting-edge science labs. | Avengers: Age of Ultron (`avengers-age-of-ultron`) | Where Ultron attempted to create a new synthetic body at Dr. Cho's lab, leading to the creation of Vision. |
| `germany` | A German city with a busy international airport. | Captain America: Civil War (`captain-america-civil-war`) | Site of the iconic airport battle between Team Iron Man and Team Cap during the Avengers' civil war. |

## 7. Badges seed (for information)

File `data/badges-seed.json`: 17 badges, 200 XP each, mode-independent fixed lists (build plan section 8, SHOULD 3). English seed names and descriptions; the UI shows names via i18n later. Not an approval block from the build plan, but check the wording.

- Artifacts (10): `caps_shield` (Phase 1, 6), `mjolnir` (4 Thor films), `eye_of_agamotto` (2), `web_shooters` (Homecoming, Far From Home, No Way Home, Brand New Day), `heart_shaped_herb` (2), `pym_particles` (3), `ten_rings` (1), `darkhold` (WandaVision + Multiverse of Madness), `tesseract` (First Avenger, The Avengers, Captain Marvel), `infinity_gauntlet` (Infinity War + Endgame).
- Milestones (7): `first_watch` (any title), `watcher_found` (easter egg `the_watcher`), `half_way` (31 of the 61 Hoofdverhaal titles), `infinity_saga` (all 24), `multiverse` (a title from 3 of the 5 universes in `multiverse-titles.json`), `lore_master` (all 20 published recaps read), `completionist` (all 61).
- Icon keys (no emoji): shield, hammer, eye, web, herb, atom, rings, book, cube, gauntlet, play, watcher, half, infinity, orbit, scroll, trophy.
- The old "Nano Gauntlet" description ("the snap that brought everyone back") was an Endgame spoiler and is gone.

## 8. Legal pages: terms and privacy (phase 5)

Files: `i18n/locales/{nl,en}/profile.json` under `legal.*`, shown on `/terms` and `/privacy` (`app/components/legal/Document.vue`). Both pages carry a visible **Concept** label (`legal.concept`) and a draft note until you approve this block; remove the label and note in `Document.vue` after approval.

- The contact address is a placeholder: `[contact e-mail]` (`legal.contactPlaceholder`). Replace it with the real address yourself; no address was invented.
- Services named: Supabase (sign-in, storage), TMDB (title data and images, loaded directly from TMDB) and Anthropic (automatic review moderation, `server/utils/moderation.ts`). Check that this list is complete before publishing.
- The TMDB sentence follows the required TMDB attribution wording (en: "This product uses the TMDB API but is not endorsed or certified by TMDB.").
- Not legal advice: have the final text checked for GDPR/AVG before launch.

### Terms / Voorwaarden

#### Voorwaarden (nl)

Fijn dat je Loregeek gebruikt. Dit zijn de afspraken die daarbij horen.

- **Over Loregeek.** Loregeek helpt je de films en series van het Marvel Cinematic Universe in een logische volgorde te kijken, zonder spoilers. Loregeek is een onafhankelijk fanproject en is niet verbonden aan Marvel, Disney of TMDB.
- **Je account.** Je kunt Loregeek zonder account gebruiken; je voortgang staat dan alleen op dit apparaat. Met een account bewaar je je voortgang online. Houd je wachtwoord geheim en kies een gebruikersnaam die niemand kwetst of nadoet.
- **Reviews en gedrag.** Reviews worden gecontroleerd voordat ze zichtbaar zijn. Plaats geen beledigende, discriminerende of onwettige inhoud. We mogen reviews weigeren of verwijderen en accounts blokkeren die zich hier niet aan houden.
- **Inhoud van anderen.** Titelinformatie en afbeeldingen komen van TMDB. Deze app gebruikt de TMDB API, maar is niet goedgekeurd of gecertificeerd door TMDB. Namen, merken en afbeeldingen zijn van hun eigenaars.
- **Beschikbaarheid.** We doen ons best, maar kunnen niet beloven dat Loregeek altijd werkt, foutloos is of altijd blijft bestaan. Releasedata en kijkvolgordes kunnen veranderen.
- **Account verwijderen.** Je kunt je account altijd zelf verwijderen via Instellingen > Account verwijderen. Daarmee wissen we je account en alle gegevens die eraan hangen. Dat kan niet ongedaan worden gemaakt.
- **Wijzigingen.** Als deze voorwaarden veranderen, laten we dat in de app weten. Gebruik je Loregeek daarna nog, dan gelden de nieuwe voorwaarden.
- **Contact.** Vragen over deze voorwaarden? Mail naar [contact e-mail].

#### Terms (en)

Thanks for using Loregeek. These are the terms that come with it.

- **About Loregeek.** Loregeek helps you watch the films and series of the Marvel Cinematic Universe in a sensible order, without spoilers. Loregeek is an independent fan project and is not affiliated with Marvel, Disney or TMDB.
- **Your account.** You can use Loregeek without an account; your progress then stays on this device only. With an account your progress is saved online. Keep your password to yourself and pick a username that does not hurt or impersonate anyone.
- **Reviews and conduct.** Reviews are checked before they become visible. Do not post offensive, discriminatory or unlawful content. We may refuse or remove reviews and block accounts that do not follow these rules.
- **Content from others.** Title information and images come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Names, trademarks and images belong to their owners.
- **Availability.** We do our best, but cannot promise that Loregeek always works, is free of errors or will always exist. Release dates and watch orders can change.
- **Deleting your account.** You can delete your account yourself at any time under Settings > Delete account. This erases your account and all data linked to it. It cannot be undone.
- **Changes.** If these terms change, we will let you know in the app. If you keep using Loregeek after that, the new terms apply.
- **Contact.** Questions about these terms? Email [contact e-mail].

### Privacy

#### Privacy (nl)

Loregeek bewaart zo weinig mogelijk. Hier lees je wat we bewaren, waarom en wat je zelf kunt doen.

- **Met een account.** Je e-mailadres, gebruikersnaam, weergavenaam, de poster die je als avatar kiest en je instellingen (kijkvolgorde, spoilerfilter en je privacykeuzes).
- **Je voortgang.** Welke titels je hebt gezien, in je wachtrij zet of overslaat, met de datum. Daarnaast je cijfers en reviews, quizantwoorden en -scores, badges en XP, gelezen recaps, gevonden extra's, kijkplannen, vrienden en verzoeken, meldingen en meldingsvoorkeuren.
- **Op je apparaat.** Zonder account bewaren we je voortgang en instellingen (taal, kijkvolgorde, spoilerfilter, minder beweging) alleen in de lokale opslag van je browser of app. Die gegevens verlaten je apparaat niet. Log je in, dan zetten we je voortgang over naar je account.
- **Waarvoor.** Alleen om Loregeek te laten werken: je voortgang tonen, spoilers verbergen, badges en ranglijsten bijhouden. We tonen geen advertenties en verkopen geen gegevens.
- **Wie wat ziet.** Je e-mailadres is privé. Vrienden zien je gebruikersnaam en avatar, en je voortgang als je dat aanzet. In de ranglijst voor iedereen sta je alleen als je dat zelf aanzet. Goedgekeurde reviews zijn openbaar, met je weergavenaam.
- **Diensten die we gebruiken.** Supabase voor inloggen en opslag. TMDB voor titelinformatie en afbeeldingen: je apparaat laadt die afbeeldingen rechtstreeks bij TMDB. Nieuwe reviews worden automatisch gecontroleerd door een AI-dienst (Anthropic) voordat ze verschijnen.
- **Je gegevens downloaden.** Via Instellingen > Download je gegevens krijg je één bestand (JSON) met alles wat Loregeek van je bewaart.
- **Account verwijderen.** Via Instellingen > Account verwijderen wis je je account en alle gegevens die eraan hangen. Ook wat Loregeek op dit apparaat heeft opgeslagen wordt gewist. Dat kan niet ongedaan worden gemaakt.
- **Hoe lang.** We bewaren je gegevens zolang je account bestaat. Na verwijderen zijn ze direct weg.
- **Contact en je rechten.** Je mag je gegevens inzien, laten verbeteren of laten verwijderen. Vragen of verzoeken? Mail naar [contact e-mail].

#### Privacy (en)

Loregeek stores as little as possible. Here is what we store, why, and what you can do yourself.

- **With an account.** Your email address, username, display name, the poster you pick as your avatar and your settings (watch order, spoiler filter and your privacy choices).
- **Your progress.** Which titles you watched, queued or skipped, with the date. Also your ratings and reviews, quiz answers and scores, badges and XP, recaps read, extras found, watch plans, friends and requests, notifications and notification preferences.
- **On your device.** Without an account we keep your progress and settings (language, watch order, spoiler filter, reduced motion) only in your browser's or app's local storage. That data never leaves your device. When you sign in, we move your progress into your account.
- **What for.** Only to make Loregeek work: showing your progress, hiding spoilers, keeping track of badges and rankings. We show no ads and sell no data.
- **Who sees what.** Your email address is private. Friends see your username and avatar, and your progress if you turn that on. You only appear in the ranking for everyone if you turn that on yourself. Approved reviews are public, with your display name.
- **Services we use.** Supabase for sign-in and storage. TMDB for title information and images: your device loads those images directly from TMDB. New reviews are checked automatically by an AI service (Anthropic) before they appear.
- **Downloading your data.** Under Settings > Download your data you get one file (JSON) with everything Loregeek stores about you.
- **Deleting your account.** Under Settings > Delete account you erase your account and all data linked to it. Whatever Loregeek stored on this device is erased too. It cannot be undone.
- **How long.** We keep your data as long as your account exists. After deletion it is gone right away.
- **Contact and your rights.** You may view, correct or delete your data. Questions or requests? Email [contact e-mail].

## Appendix: retcon mention lists (block 3)

| Title | Note | retcon_mention_slugs |
|---|---|---|
| The Incredible Hulk (`the-incredible-hulk`) | Edward Norton vervangen door Mark Ruffalo als Hulk vanaf The Avengers | `the-avengers` |
| Agents of S.H.I.E.L.D. (`agents-of-shield`) | Begon als MCU-canon maar divergeerde door tijdreizen. Canon-status is onduidelijk. | (none: note only covers this title) |
| Agent Carter (`agent-carter`) | Peggy Carter's verhaal na WWII. Sluit aan op Captain America: The First Avenger. | `captain-america-the-first-avenger` |
| Daredevil (Netflix) (`daredevil-netflix`) | Oorspronkelijk los van MCU, nu retroactief canon verklaard via Daredevil: Born Again | `daredevil-born-again` |
| Jessica Jones (`jessica-jones`) | Netflix-serie, canon-status onduidelijk maar characters verschijnen in MCU | (none: note only covers this title) |
| What If...? (`what-if`) | Animatieserie; sommige elementen werden canon via multiverse-connecties | (none: note only covers this title) |
| Spider-Man: No Way Home (`spider-man-no-way-home`) | Brengt Tobey Maguire en Andrew Garfield Spider-Man universa in MCU-canon via multiverse | (none: note only covers this title) |
| Ms. Marvel (`ms-marvel`) | Kamala Khan's krachten oorsprong verschilt van comics (mutant-reveal in post-credits) | (none: note only covers this title) |
| Echo (`echo`) | Eerste Marvel Spotlight serie; losser verbonden met MCU-hoofdlijn | (none: note only covers this title) |
| Deadpool & Wolverine (`deadpool-and-wolverine`) | Brengt Fox X-Men universum officieel in MCU-canon via multiverse. Deadpool en Wolverine nu MCU-characters. | (none: note only covers this title) |
| Your Friendly Neighborhood Spider-Man (`your-friendly-neighborhood-spider-man`) | Geanimeerde serie in een alternatieve MCU-tijdlijn waar Norman Osborn Peter Parkers mentor wordt in plaats van Tony Stark | (none: note only covers this title) |
| Daredevil: Born Again (`daredevil-born-again`) | Soft reboot van Netflix Daredevil. Netflix-seizoenen nu officieel MCU-canon. | `daredevil-netflix` |
| Marvel Zombies (`marvel-zombies`) | Vervolg op de What If...? zombie-aflevering | `what-if` |
| Spider-Man: Brand New Day (`spider-man-brand-new-day`) | Bouwt voort op het einde van Spider-Man: No Way Home: de wereld weet niet meer wie Peter Parker is. | `spider-man-no-way-home` |
| X-Men: The Last Stand (`x-men-the-last-stand`) | Gedeeltelijk geretconned door Days of Future Past | `x-men-days-of-future-past-fox` |
| X-Men Origins: Wolverine (`x-men-origins-wolverine`) | Deadpool-portrayal volledig geretconned | `deadpool-fox` |
| X-Men: Days of Future Past (`x-men-days-of-future-past-fox`) | Reset de originele tijdlijn; Last Stand en Origins zijn effectief geretconned | `x-men-the-last-stand`, `x-men-origins-wolverine` |
| Deadpool (`deadpool-fox`) | Oorspronkelijk Fox-universum, nu MCU-adjacent door Deadpool & Wolverine | `deadpool-and-wolverine` |
| Logan (`logan-fox`) | Wolverine's verhaal in Fox-universum. Relevant context voor Deadpool & Wolverine. | `deadpool-and-wolverine` |
| Deadpool 2 (`deadpool-2-fox`) | Zie Deadpool. Cable en andere characters relevant voor MCU via multiverse. | `deadpool-fox`, `deadpool-and-wolverine` |
| Venom (`venom-sony`) | Sony-universum. Post-credits in Let There Be Carnage en No Way Home suggereren multiverse-connectie. | `venom-let-there-be-carnage-sony`, `spider-man-no-way-home` |
| Venom: Let There Be Carnage (`venom-let-there-be-carnage-sony`) | Post-credits scène verbindt met MCU Spider-Man: No Way Home | `spider-man-no-way-home` |
| Spider-Man (`spider-man-raimi`) | Tobey Maguire's Spider-Man verschijnt in MCU via Spider-Man: No Way Home | `spider-man-no-way-home` |
| Spider-Man 2 (`spider-man-2-raimi`) | Doc Ock verschijnt in MCU via Spider-Man: No Way Home | `spider-man-no-way-home` |
| Spider-Man 3 (`spider-man-3-raimi`) | Sandman verschijnt in MCU via Spider-Man: No Way Home | `spider-man-no-way-home` |
| The Amazing Spider-Man (`the-amazing-spider-man`) | Andrew Garfield's Spider-Man en Lizard verschijnen in MCU via Spider-Man: No Way Home | `spider-man-no-way-home` |
| The Amazing Spider-Man 2 (`the-amazing-spider-man-2`) | Electro verschijnt in MCU via Spider-Man: No Way Home | `spider-man-no-way-home` |
