# Content drafts (phase 0, block 8 from phase 5)

Every editorial text written during phase 0 started as a **draft**. All blocks are now **approved** (2026-11-27; the user delegated the sign-off to Claude). Each block names the file and field it lives in; what changed at approval is listed under **Approval 2026-11-27**.

**Tests on editorial content.** These tests pin the approved content and are regular tests now:

| Test (file `tests/unit/catalog.counts.test.ts`) | Depends on block |
|---|---|
| `Doomsday chain is 8 titles` | 1 |
| `quiz spoiler terms` | 4, 5 |
| `retcon visibility` | 2, 3 |
| `location visibility` | 6 |

Spoiler rule used for every text: a text may only reveal what the title it belongs to (or the title in `spoiler_after_slug` / `retcon_mention_slugs`) reveals, measured in release order.

## Status

**Only remaining release blocker: the two placeholders in the legal texts.** Fill them in yourself in all 9 locales (`i18n/locales/*/profile.json`); they were never invented:

- `legal.contactPlaceholder`: `[contact e-mail]` (translated per locale) → the real contact address.
- `legal.controllerPlaceholder`: `[naam verantwoordelijke]` / `[name of controller]` (translated per locale) → the name of the controller, established in the Netherlands.

Until then `/terms` and `/privacy` show each unfilled `[...]` value as a highlighted mark (`app/components/legal/Value.vue`), so it cannot be missed; the "Concept" label and note are gone. See also `docs/release-checklist.md` (Content sign-off, Verwerkers, pg_cron).

Content review on 2026-11-26 (facts, spoiler safety, wording): every block below was checked and clear errors were fixed in the data (**Review 2026-11-26**). Facts after mid-2026 (Brand New Day plot, Doomsday cast since then) could not be checked and stay marked "uncertain".

| Item | Block | File / field | Status | Decided at approval | Approved |
|---|---|---|---|---|---|
| Legal text (terms + privacy), incl. placeholders `[contact e-mail]` and `[naam verantwoordelijke]` | 8 | `i18n/locales/*/profile.json` `legal.*` | Approved. **Release blocker until both placeholders are filled in** | Age 16; established in NL, complaints to the Autoriteit Persoonsgegevens; Dutch law and court added; logs purged after 90 days; region worded neutrally; DPAs and region are checklist items | Approved 2026-11-27 (delegated to Claude by the user) |
| 49 location texts (`description_safe`, `spoiler_after_slug`) | 6 | `data/locations.json` | Approved | Tulsa → Tamaha, Oklahoma; Hel and Tarnax IV texts corrected; Asgard, Jotunheim and Missouri unchanged | Approved 2026-11-27 (delegated to Claude by the user) |
| Quiz distractors; Q6, Q9, Q12 and Q30 are called out: the question itself changed or is optional | 4 | `data/quiz-questions.json` | Approved | Q30 change kept | Approved 2026-11-27 (delegated to Claude by the user) |
| Doomsday 8 prerequisites | 1 | `data/context-summaries.json` entry `avengers-doomsday` | Approved | Keep the 8; no Love and Thunder or The Marvels; release date 18 Dec 2026 | Approved 2026-11-27 (delegated to Claude by the user) |
| Brand New Day retcon note | 2 | `data/mcu-titles.json` `spider-man-brand-new-day.retcon_notes` | Approved | None | Approved 2026-11-27 (delegated to Claude by the user) |
| Retcon mention lists | 3 + appendix | `data/mcu-titles.json` `retcon_mention_slugs` | Approved | Jessica Jones stays empty until its MCU return is confirmed | Approved 2026-11-27 (delegated to Claude by the user) |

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

**Review 2026-11-26.**
- **All 8 checked.** Each title matches cast announced up to mid-2026: Simu Liu; Letitia Wright, Tenoch Huerta Mejía and Winston Duke; Paul Rudd; Tom Hiddleston; Channing Tatum; Anthony Mackie and Danny Ramirez; Florence Pugh, Sebastian Stan, David Harbour, Hannah John-Kamen, Wyatt Russell and Lewis Pullman; Pedro Pascal, Vanessa Kirby, Joseph Quinn and Ebon Moss-Bachrach, plus Robert Downey Jr. as Doom.
- **Count.** The chain is 8 and the home line "Nog 8 titels vóór Doomsday" is computed from it (chain minus watched), so the two match.
- **Reason #5 is loose.** The announced Fox X-Men (Patrick Stewart, Ian McKellen, Alan Cumming, Rebecca Romijn, James Marsden) are not in Deadpool & Wolverine; Gambit is. The title still fits as the multiverse/Fox bridge.
- **Gaps.** Thor (Chris Hemsworth) is announced, but his last film, Thor: Love and Thunder, is not in the list. Kelsey Grammer's Beast was introduced in The Marvels. Adding either makes it 9 or 10.
- **Steve Rogers (uncertain).** Chris Evans' return was teased in late 2025; that would argue for Endgame.
- **Release date (uncertain after mid-2026).** 18 December 2026 matches the latest date I know (moved from 1 May 2026).

**Approval 2026-11-27.** Keep the current 8 titles: they match the approved design and the home line "Nog 8 titels vóór Doomsday". Thor: Love and Thunder and The Marvels are not added. The release date stays 18 December 2026.

## 2. Spider-Man: Brand New Day retcon note

File `data/mcu-titles.json`, `spider-man-brand-new-day.retcon_notes`.

- Before: `Introduceert Jean Grey / X-Men in de MCU`
- After: `Bouwt voort op het einde van Spider-Man: No Way Home: de wereld weet niet meer wie Peter Parker is.`
- `retcon_mention_slugs`: `spider-man-no-way-home`

Only uses what the official overview already says. Note: `characters` of this title still lists "Jean Grey"; that list is not part of this block, but it reveals the same thing the old note did.

**Review 2026-11-26.**
- **The note is accurate and safe.** It only repeats the official synopsis and the No Way Home ending, and it stays hidden until No Way Home is watched.
- **"Jean Grey" removed from `characters`.** Sadie Sink's role was never officially confirmed (only rumoured as Jean Grey or Rachel Grey), and if it were true it would be a spoiler.
- **Uncertain, left in.** "Mac Gargan / Scorpion" (reported, not seen confirmed) and "Bruce Banner / Hulk" (reported mid-2025). `streaming_platform: "Disney+"` and `teams: ["Avengers"]` are doubtful for a Sony film.

**Approval 2026-11-27.** Approved as reviewed.

## 3. Retcon mention lists

File `data/mcu-titles.json` and `data/multiverse-titles.json`, new field `retcon_mention_slugs` on every title with `retcon_notes`. The block "Later aangepast" shows only when the title and every slug in this list are watched. An empty list means the note only covers the title itself.

Judgement calls:
- `x-men-origins-wolverine` names no title; `deadpool-fox` is added because that is where the retcon happens.
- `deadpool-2-fox` gets `deadpool-and-wolverine` as well, because "relevant voor MCU via multiverse" hints at it.
- `spider-man-no-way-home`, `deadpool-and-wolverine`, `ms-marvel` describe their own content, so they need nothing else.
- `jessica-jones` and `what-if` say "characters/elements appear in the MCU" without naming a title; left empty. Open question: should they point at a title?

**Review 2026-11-26.** Every list covers exactly the titles its note names. Changes:
- **`what-if`.** The vague "elements became canon" hid a later cameo. The note now names it: "Animatieserie over alternatieve werelden; Captain Carter duikt later op in Doctor Strange in the Multiverse of Madness." The list is now `doctor-strange-in-the-multiverse-of-madness`.
- **`jessica-jones`.** "characters verschijnen in MCU" hinted at a later appearance with no title to hide behind. It now reads "Netflix-serie; de canon-status binnen de MCU is onduidelijk." and the list stays empty. When Jessica Jones' return in Daredevil: Born Again season 2 is confirmed (uncertain), name that title and add `daredevil-born-again-season-2`.
- **`ms-marvel`.** The mutant hint is in the finale itself, not a post-credits scene. New note: "Kamala Khans krachten hebben een andere oorsprong dan in de comics; de finale hint dat ze een mutant is."
- **`daredevil-born-again`.** It is a continuation, not a reboot. New note: "Vervolg op Daredevil (Netflix); de Netflix-seizoenen tellen nu officieel als MCU-canon."
- **`deadpool-2-fox`.** Cable does not appear in the MCU. New note: "Zie Deadpool: dit Fox-universum raakt de MCU via Deadpool & Wolverine."

**Approval 2026-11-27.** Approved as reviewed. `jessica-jones` keeps an empty list until its MCU return is confirmed.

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

### Review 2026-11-26

All 35 checked. Every correct answer is right, and every question can be answered from its own title (Q18 and Q31 also from earlier titles). No option is a spoiler of a later title.
- **Q6, Q9, Q12, Q30 are correct.** The scepter, Malekith and the Mind Stone (named in Age of Ultron) are right, and Q30 is a good change.
- **Changes for clarity or plausibility (correct answer unchanged):**
  - **Q2.** The question said "In welke grot", but three options are not caves. Now: "Waar bouwt Tony Stark zijn eerste Iron Man-pak?"
  - **Q5.** "Dr. Reinstein" is Erskine's alias in the comics, so comic fans could argue for it. Replaced by Johann Schmidt (from the film itself).
  - **Q17.** "fictieve metaal" made the three real metals easy to rule out. Now: "Op welk metaal is de technologie van Wakanda gebaseerd?"
  - **Q21.** "laatste woorden" is debatable because of the later "I love you 3000" recording. Now: "Wat zegt Tony Stark vlak voordat hij in de eindstrijd met zijn vingers knipt?"
  - **Q27.** "reist naar het MCU" is meta and not quite what happens. Now: "Welke organisatie haalt Deadpool weg uit zijn eigen universum?"
  - **Q32.** "Wie eet shawarma met de Avengers" did not fit the answer "Het hele team". Now: "Wie eten er shawarma in de scène na de aftiteling?"
  - **Q35.** "De nieuwe He Who Remains" could also be argued (Loki takes his seat). Replaced by "Een gevangene in de Void".

**Approval 2026-11-27.** Approved as reviewed, including the optional Q30 change.

## 5. Spoiler terms

New file `data/spoiler-terms.json`: term → slug of the title that introduces it (104 terms). The check in `shared/catalog/quiz.ts` (`findQuizSpoilerLeaks`) fails when a question or option contains a term introduced by a title released after the question's title. Matching is case-insensitive on whole words.

Choices to confirm:
- "Later" means **release order**. A viewer who watches in story order (Captain Marvel early) could still meet a Phase 1 term before seeing its title. Stricter alternative: require "earlier in both release and story order".
- Where the first appearance is unclear, the term points at the later candidate (all individual stone names → Infinity War).
- Only terms we are sure of are listed; the list is not a full glossary.

**Review 2026-11-26.** "Thanos" now points to `guardians-of-the-galaxy`. In The Avengers he only appears, unnamed, in the mid-credits scene, and Guardians of the Galaxy is the first film that names him. No question changes because of this.

**Approval 2026-11-27.** Approved as reviewed: "later" stays release order.

## 6. Locations: safe texts and spoiler_after_slug

File `data/locations.json`, new fields `description_safe` (always shown, written for someone who has seen nothing) and `spoiler_after_slug` (the existing `description` is now the extended text, shown once that title is watched or the spoiler filter is off). `spoiler_after_slug` is the latest release among the events the extended text mentions.

Possible data errors in the existing extended texts (flagged in phase 0; the first three were confirmed and fixed in the review below):
- `los-angeles` says Ironheart's workshop is in Los Angeles (the series is set in Chicago).
- `missouri` claims "several Avengers facilities"; its `title_slugs` are Captain Marvel and Agents of S.H.I.E.L.D., not Guardians.
- `jersey-city` calls Kamala "the youngest Avenger"; set to after The Marvels for that reason.
- The location names `ego` and `citadel-end-of-time` themselves hint at reveals; names are not part of this block.

**Review 2026-11-26.** All 49 safe texts are spoiler-free for someone who has watched nothing. Fixes in `data/locations.json` (the table below shows the new texts):
- **`los-angeles`.** Ironheart is set in Chicago. The text is now "Home to She-Hulk's law practice and, decades earlier, the SSR office where Peggy Carter worked." `spoiler_after_slug` changed from `ironheart` to `she-hulk-attorney-at-law`. Titles: `ironheart` removed; `captain-marvel` (Carol lands in LA) and `wonder-man` added.
- **`missouri`.** It has no Avengers facilities, and Captain Marvel and Agents of S.H.I.E.L.D. are not set there. Text: "Birthplace of Peter Quill, and where Ego came to Earth and met Quill's mother." Titles are now `guardians-of-the-galaxy` and `guardians-of-the-galaxy-vol-2`. Vol. 3's ending (Quill's grandfather) probably belongs too (uncertain).
- **`jersey-city`.** Kamala is not an Avenger, and her powers are not "cosmic". Text: "Home of Kamala Khan and her family, where she learns to use her new powers and becomes the neighborhood's own hero, Ms. Marvel." `spoiler_after_slug` changed from `the-marvels` to `ms-marvel`; `the-marvels` added to the titles.
- **`budapest`.** The Red Room is not taken down in Budapest. Text: "Where Natasha Romanoff and Clint Barton once struck at the head of the Red Room, a running reference between the two. Years later, Natasha reunites with Yelena Belova here."
- **`quantum-realm`.** Chronopolis is from the comics, not the MCU. The text now ends with "Home to a hidden civilization and the place where Kang the Conqueror was exiled."
- **`malibu`.** The attack is only claimed by the Mandarin. Text: "Destroyed in an attack claimed by the Mandarin." `iron-man-2` added.
- **`macau`.** Now: "Where Shang-Chi tracks down his sister at her underground fight club, and the Ten Rings catch up with them."
- **`tulsa`.** Tulsa is not in the Choctaw Nation. The texts now say only "Oklahoma": safe "A corner of Oklahoma with deep Native American roots." and extended "In Oklahoma, Maya Lopez reconnects with her Choctaw family and heritage and confronts the Kingpin's criminal empire." Renamed at approval, see below.
- **Title lists, wrong titles fixed:**
  - `london`: `thor` → `thor-the-dark-world`.
  - `korea` (Seoul): `black-panther` removed; its Korea chase is in Busan.
  - `germany` (Leipzig): `black-panther` removed.
  - `hala`: `guardians-of-the-galaxy` removed; that film never visits Hala.
- **Title lists, missing titles added:**
  - `new-york-sanctum`: `doctor-strange`, `iron-man-2`, `captain-america-civil-war`, `avengers-endgame`, `the-falcon-and-the-winter-soldier`, `daredevil-born-again`, `spider-man-brand-new-day`.
  - `london`: `captain-america-the-first-avenger`, `spider-man-far-from-home`.
  - `earth`: `thor-the-dark-world`, `the-marvels`, `wonder-man`, `daredevil-born-again-season-2`, `eyes-of-wakanda`, `spider-man-brand-new-day`.
  - Single additions: `the-void` + `deadpool-and-wolverine`; `wakanda` + `eyes-of-wakanda`; `hells-kitchen` + `daredevil-born-again-season-2`; `san-francisco` + `ant-man-and-the-wasp-quantumania`; `washington-dc` + `spider-man-homecoming`; `sokovia` + `wandavision`.
- **`morag`.** "Power Stone" is a later term under block 5's rule, so the text now reads "found the Orb, with an Infinity Stone hidden inside" and keeps `guardians-of-the-galaxy`.
- **Left open in the review:** `asgard` + Infinity War, `jotunheim` + The Dark World, `hel` "ruled by Hela", the name Tarnax IV, Vol. 3 at `missouri`, the Tulsa rename. All settled at approval below.

**Approval 2026-11-27.** Re-checked the open items against Wikipedia (plots of Echo, Thor: The Dark World, Thor: Ragnarok, The Marvels, Guardians Vol. 3) and fixed only what was clearly wrong:
- **`tulsa` → Tamaha, Oklahoma.** Wikipedia (Echo, Tamaha) confirms Maya's hometown is Tamaha, Haskell County. Name "Tulsa" → "Tamaha, Oklahoma"; lat/lng 36.15, -95.99 → 35.40, -94.99 (Tamaha is at 35.3975 N, 94.9875 W). Safe text "A corner of Oklahoma…" → "A small Oklahoma town with deep Native American roots."; extended text now starts "Maya Lopez's hometown, where…". The id stays `tulsa`.
- **`hel`.** In Thor: Ragnarok Hel is the prison Odin sealed Hela in; she never rules it. Extended text "…ruled by Hela before her defeat during Ragnarök." → "The Asgardian realm of the dead, and the prison where Odin sealed away his firstborn, Hela, long ago." Still gated by `thor-ragnarok`.
- **`tarnax-iv`.** Tarnax is not the Skrull homeworld: in The Marvels it is the Skrull refugee colony Carol helped found, whose atmosphere Dar-Benn drains. Captain Marvel and Secret Invasion are not set there. Extended text → "A Skrull refugee colony that Carol Danvers helped found. Peace talks with the Kree end in disaster when the Kree drain the planet's atmosphere."; `spoiler_after_slug` `captain-marvel` → `the-marvels`; titles `captain-marvel`, `secret-invasion` → `the-marvels`. The name Tarnax IV stays (Wikipedia's plot says "Tarnax", MCU sources use "Tarnax IV"; not clearly wrong). Safe text unchanged.
- **`asgard` unchanged.** Infinity War stays in its list (the opening deals with Asgard's aftermath; 7 titles pinned by tests).
- **`jotunheim` unchanged.** In The Dark World's final battle Thor and Malekith fall through a portal into Jotunheim and a Frost Beast follows them to London, so the title belongs (fan wikis and press, not the Wikipedia plot; brief appearance).
- **`missouri` unchanged.** Guardians Vol. 3 ends with Quill visiting his grandfather on Earth, but no source I found names Missouri, so Vol. 3 is not added.
- Still not in any list: the Punisher special (setting unknown). `new-asgard`, `ego` and `citadel-end-of-time` keep their names.

### All 49 locations

| id | Safe text (always visible) | spoiler_after_slug | Extended text (`description`) |
|---|---|---|---|
| `earth` | Humanity's home world, where most of the saga's stories begin. | The Avengers (`the-avengers`) | Humanity's home world and the most contested planet in the universe. Home to the Avengers, S.H.I.E.L.D., and countless heroes. |
| `asgard` | Home of the Asgardians and one of the Nine Realms. | Avengers: Endgame (`avengers-endgame`) | Home of the Asgardians, connected to the Nine Realms through the Bifrost. Destroyed during Ragnarök, its people now reside in New Asgard on Earth. |
| `jotunheim` | Frozen realm of the Frost Giants, one of the Nine Realms. | Thor (`thor`) | Frozen realm of the Frost Giants, one of the Nine Realms connected to Asgard. |
| `hel` | The Asgardian realm of the dead. | Thor: Ragnarok (`thor-ragnarok`) | The Asgardian realm of the dead, and the prison where Odin sealed away his firstborn, Hela, long ago. |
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
| `morag` | An abandoned, flooded planet that was once home to an ancient civilization. | Guardians of the Galaxy (`guardians-of-the-galaxy`) | Abandoned planet where Star-Lord found the Orb, with an Infinity Stone hidden inside. |
| `contraxia` | An icy pleasure planet frequented by the Ravagers. | Guardians of the Galaxy Vol. 2 (`guardians-of-the-galaxy-vol-2`) | An icy pleasure planet frequented by the Ravagers. |
| `hala` | Homeworld of the Kree, a militaristic alien civilization. | Captain Marvel (`captain-marvel`) | Homeworld of the Kree Empire, a militaristic alien civilization. |
| `tarnax-iv` | A distant world of the Skrulls. | The Marvels (`the-marvels`) | A Skrull refugee colony that Carol Danvers helped found. Peace talks with the Kree end in disaster when the Kree drain the planet's atmosphere. |
| `quantum-realm` | A subatomic dimension that can only be reached by shrinking down. | Ant-Man and the Wasp: Quantumania (`ant-man-and-the-wasp-quantumania`) | A subatomic dimension beyond time and space, accessible through Pym Particles. Home to a hidden civilization and the place where Kang the Conqueror was exiled. |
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
| `malibu` | Tony Stark's clifftop mansion overlooking the Pacific Ocean. | Iron Man 3 (`iron-man-3`) | Tony Stark's clifftop mansion overlooking the Pacific Ocean. Destroyed in an attack claimed by the Mandarin. |
| `los-angeles` | A sprawling West Coast city with its share of heroes. | She-Hulk: Attorney at Law (`she-hulk-attorney-at-law`) | West Coast hub of MCU activity. Home to She-Hulk's law practice and, decades earlier, the SSR office where Peggy Carter worked. |
| `san-francisco` | A Bay Area city that Scott Lang calls home. | Ant-Man (`ant-man`) | Home base of Scott Lang and the Pym family. The city where Ant-Man first suited up. |
| `washington-dc` | Seat of the U.S. government. | Captain America: The Winter Soldier (`captain-america-the-winter-soldier`) | Seat of U.S. government and S.H.I.E.L.D. operations. Where the Winter Soldier was unleashed and HYDRA was exposed. |
| `london` | Britain's capital, no stranger to strange events. | Moon Knight (`moon-knight`) | Site of the Dark Elf convergence battle and Moon Knight's encounters with the Egyptian gods. |
| `sokovia` | A small Eastern European nation with a turbulent history. | Avengers: Age of Ultron (`avengers-age-of-ultron`) | Eastern European nation devastated by Ultron's plan to create an extinction-level meteor. The birthplace of Wanda and Pietro Maximoff. |
| `budapest` | A city behind a long-running private joke between Natasha Romanoff and Clint Barton. | Black Widow (`black-widow`) | Where Natasha Romanoff and Clint Barton once struck at the head of the Red Room, a running reference between the two. Years later, Natasha reunites with Yelena Belova here. |
| `lagos` | A bustling Nigerian city. | Captain America: Civil War (`captain-america-civil-war`) | Nigerian city where the Avengers' botched mission led to civilian casualties and the Sokovia Accords. |
| `cairo` | An ancient city on the Nile, steeped in Egyptian mythology. | Moon Knight (`moon-knight`) | Ancient city where Moon Knight confronted Ammit and Arthur Harrow among the Egyptian gods. |
| `macau` | A glittering city of casinos and underground fight clubs. | Shang-Chi and the Legend of the Ten Rings (`shang-chi-and-the-legend-of-the-ten-rings`) | Where Shang-Chi tracks down his sister at her underground fight club, and the Ten Rings catch up with them. |
| `new-asgard` | A small Norwegian fishing town. | Avengers: Endgame (`avengers-endgame`) | A small Norwegian fishing town where the surviving Asgardians settled after Ragnarök. Led by Valkyrie. |
| `westview` | A quiet New Jersey suburb with picture-perfect, sitcom-like charm. | WandaVision (`wandavision`) | A small New Jersey town trapped in Wanda Maximoff's Hex, transformed into a sitcom reality by her grief. |
| `jersey-city` | Home of Kamala Khan, a teenager with big dreams. | Ms. Marvel (`ms-marvel`) | Home of Kamala Khan and her family, where she learns to use her new powers and becomes the neighborhood's own hero, Ms. Marvel. |
| `tulsa` (Tamaha, Oklahoma) | A small Oklahoma town with deep Native American roots. | Echo (`echo`) | Maya Lopez's hometown, where she reconnects with her Choctaw family and heritage and confronts the Kingpin's criminal empire. |
| `missouri` | A Midwestern U.S. state. | Guardians of the Galaxy Vol. 2 (`guardians-of-the-galaxy-vol-2`) | Birthplace of Peter Quill, and where Ego came to Earth and met Quill's mother. |
| `korea` | South Korea's capital, home to cutting-edge science labs. | Avengers: Age of Ultron (`avengers-age-of-ultron`) | Where Ultron attempted to create a new synthetic body at Dr. Cho's lab, leading to the creation of Vision. |
| `germany` | A German city with a busy international airport. | Captain America: Civil War (`captain-america-civil-war`) | Site of the iconic airport battle between Team Iron Man and Team Cap during the Avengers' civil war. |

## 7. Badges seed (for information)

File `data/badges-seed.json`: 17 badges, 200 XP each, mode-independent fixed lists (build plan section 8, SHOULD 3). English seed names and descriptions; the UI shows names via i18n later. Not an approval block from the build plan, but check the wording.

- Artifacts (10): `caps_shield` (Phase 1, 6), `mjolnir` (4 Thor films), `eye_of_agamotto` (2), `web_shooters` (Homecoming, Far From Home, No Way Home, Brand New Day), `heart_shaped_herb` (2), `pym_particles` (3), `ten_rings` (1), `darkhold` (WandaVision + Multiverse of Madness), `tesseract` (First Avenger, The Avengers, Captain Marvel), `infinity_gauntlet` (Infinity War + Endgame).
- Milestones (7): `first_watch` (any title), `watcher_found` (easter egg `the_watcher`), `half_way` (31 of the 61 Hoofdverhaal titles), `infinity_saga` (all 24), `multiverse` (a title from 3 of the 5 universes in `multiverse-titles.json`), `lore_master` (all 20 published recaps read), `completionist` (all 61).
- Icon keys (no emoji): shield, hammer, eye, web, herb, atom, rings, book, cube, gauntlet, play, watcher, half, infinity, orbit, scroll, trophy.
- The old "Nano Gauntlet" description ("the snap that brought everyone back") was an Endgame spoiler and is gone.

**Approval 2026-11-27.** Wording approved as is.

## 8. Legal pages: terms and privacy (phase 5)

Files: `i18n/locales/*/profile.json` under `legal.*`, shown on `/terms` and `/privacy` (`app/components/legal/Document.vue`). The **Concept** label and draft note (`legal.concept`, `legal.conceptNote`) were removed at approval. Unfilled `[...]` placeholders render as a highlighted mark (`app/components/legal/Value.vue`, `data-testid="legal-placeholder"`) until you fill them in.

- **Placeholders.** The contact address is `[contact e-mail]` (`legal.contactPlaceholder`) and the controller is `[naam verantwoordelijke]` / `[name of controller]` (`legal.controllerPlaceholder`, new). Replace both yourself in all 9 locales; no address or name was invented. **These two are the only remaining release blocker.**
- **TMDB wording.** The TMDB sentence follows the required TMDB attribution wording (en: "This product uses the TMDB API but is not endorsed or certified by TMDB.").
- **Not legal advice.** Have the final text checked for GDPR/AVG before launch.

**Review 2026-11-26 (checked against the code).** Privacy grew from 10 to 15 sections (`controller`, `ai`, `external`, `android` and `age` are new), and terms `account`, `conduct` and `availability` changed. All 9 locales were updated with the same keys and placeholders.
- **Corrected.**
  - Friends see your progress by default (`share_progress_with_friends` defaults to `true`). The old text said "if you turn that on".
  - Reviews also show your username, avatar and star rating (`server/api/reviews/index.get.ts`).
  - Anyone signed in can find you by exact username (`fn_find_profile_by_username`).
- **Added: processing that was missing.**
  - AI recaps (Anthropic; with "Voor mij", which titles you watched).
  - Google/Apple sign-in, and Supabase's session IP/browser data.
  - Vercel hosting, YouTube trailers (youtube-nocookie, only after play) and TMDB images.
  - Android SpoilerGuard: titles, keywords, release date and watched state, sent app to app via `SpoilerGuardPlugin.java`; deleting the account does not remove them in SpoilerGuard.
  - The rate-limit logs `review_submissions` and `ai_requests`, review reports and the offline copy of progress.
- **Added: GDPR basics.** Controller (placeholder), legal bases (contract, legitimate interest, own choice), all rights including restriction, objection and portability, a complaint to a data protection authority, transfers outside the EU (standard contractual clauses) and a minimum age.
- **Confirmed in the code.** No analytics or tracking (no SDKs; the CSP only allows self, Supabase, TMDB and youtube-nocookie). Export and deletion cover every user table, and remote push is not used (only `push_enabled` is stored).
- **Settled at approval (2026-11-27).**
  - **Age 16** (the Dutch AVG age) stays, in terms `account` and privacy `age`.
  - **Established in the Netherlands.** Privacy `controller` now says the controller is established in NL; complaints go to the Autoriteit Persoonsgegevens or the authority where you live (privacy `contact`).
  - **Applicable law.** New terms section `law` ("Toepasselijk recht"): Dutch law, competent court in the Netherlands, while keeping the mandatory consumer protection (and courts) of an EU resident's own country. `Document.vue` lists it before `changes`.
  - **The two logs.** `review_submissions` and `ai_requests` are purged after 90 days: `fn_purge_rate_limit_logs()` plus a daily pg_cron job `loregeek-purge-rate-limit-logs`, scheduled only when pg_cron exists (migration `20261127000000_loregeek_redesign.sql`; checked by `scripts/check-rls.ts`). Privacy `retention` says "90 dagen". pg_cron must be enabled (release checklist).
  - **Region.** No region is configured in the repo, so privacy `services` says neutrally that these services may process data inside or outside the EU, with appropriate safeguards (SCCs). DPAs with Supabase, Vercel and Anthropic and the Supabase region are your checklist items (`docs/release-checklist.md`, Verwerkers).
  - **SpoilerGuard paragraph** (privacy `android`) unchanged for now; the SpoilerGuard simplification may still ask for new wording.
  - **Unused columns.** `profiles.city` and `country_code` exist but are never filled; if that ever changes, update the privacy text.
  - **Liability.** No separate liability clause; `availability` already says the app may have errors or stop. Have the final text checked for GDPR/AVG if you want legal certainty.

### Terms / Voorwaarden

#### Voorwaarden (nl)

Fijn dat je Loregeek gebruikt. Dit zijn de afspraken die daarbij horen.

- **Over Loregeek.** Loregeek helpt je de films en series van het Marvel Cinematic Universe in een logische volgorde te kijken, zonder spoilers. Loregeek is een onafhankelijk fanproject en is niet verbonden aan Marvel, Disney of TMDB.
- **Je account.** Je kunt Loregeek zonder account gebruiken; je voortgang staat dan alleen op dit apparaat. Met een account bewaar je je voortgang online. Een account maken kan vanaf 16 jaar; ben je jonger, dan alleen met toestemming van je ouder of voogd. Houd je wachtwoord geheim en kies een gebruikersnaam en weergavenaam die niemand kwetst of nadoet.
- **Reviews en gedrag.** Reviews worden eerst automatisch gecontroleerd, deels door AI, en zijn pas daarna zichtbaar. Plaats geen beledigende, discriminerende of onwettige inhoud en markeer spoilers met de spoilerschakelaar. We mogen reviews weigeren of verwijderen en accounts blokkeren die zich hier niet aan houden. Is je review volgens jou onterecht geweigerd? Mail naar [contact e-mail].
- **Inhoud van anderen.** Titelinformatie en afbeeldingen komen van TMDB. Deze app gebruikt de TMDB API, maar is niet goedgekeurd of gecertificeerd door TMDB. Namen, merken en afbeeldingen zijn van hun eigenaars.
- **Beschikbaarheid.** We doen ons best, maar kunnen niet beloven dat Loregeek altijd werkt, foutloos is of altijd blijft bestaan. Releasedata en kijkvolgordes kunnen veranderen, en recaps die met AI zijn gemaakt kunnen fouten bevatten.
- **Account verwijderen.** Je kunt je account altijd zelf verwijderen via Instellingen > Account verwijderen. Daarmee wissen we je account en alle gegevens die eraan hangen. Dat kan niet ongedaan worden gemaakt.
- **Toepasselijk recht.** Op deze voorwaarden en je gebruik van Loregeek is Nederlands recht van toepassing. Geschillen leggen we voor aan de bevoegde rechter in Nederland. Woon je in een ander EU-land, dan houd je de bescherming die het dwingende consumentenrecht van dat land je geeft, en mag je ook naar de rechter in dat land.
- **Wijzigingen.** Als deze voorwaarden veranderen, laten we dat in de app weten. Gebruik je Loregeek daarna nog, dan gelden de nieuwe voorwaarden.
- **Contact.** Vragen over deze voorwaarden? Mail naar [contact e-mail].

#### Terms (en)

Thanks for using Loregeek. These are the terms that come with it.

- **About Loregeek.** Loregeek helps you watch the films and series of the Marvel Cinematic Universe in a sensible order, without spoilers. Loregeek is an independent fan project and is not affiliated with Marvel, Disney or TMDB.
- **Your account.** You can use Loregeek without an account; your progress then stays on this device only. With an account your progress is saved online. You need to be 16 or older to create an account, or have permission from a parent or guardian. Keep your password to yourself and pick a username and display name that do not hurt or impersonate anyone.
- **Reviews and conduct.** Reviews are checked automatically first, partly by AI, and only become visible after that. Do not post offensive, discriminatory or unlawful content, and mark spoilers with the spoiler switch. We may refuse or remove reviews and block accounts that do not follow these rules. Think your review was refused by mistake? Email [contact e-mail].
- **Content from others.** Title information and images come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Names, trademarks and images belong to their owners.
- **Availability.** We do our best, but cannot promise that Loregeek always works, is free of errors or will always exist. Release dates and watch orders can change, and recaps made with AI can contain mistakes.
- **Deleting your account.** You can delete your account yourself at any time under Settings > Delete account. This erases your account and all data linked to it. It cannot be undone.
- **Applicable law.** These terms and your use of Loregeek are governed by Dutch law. Disputes go to the competent court in the Netherlands. If you live in another EU country, you keep the protection that the mandatory consumer law of that country gives you, and you may also go to a court there.
- **Changes.** If these terms change, we will let you know in the app. If you keep using Loregeek after that, the new terms apply.
- **Contact.** Questions about these terms? Email [contact e-mail].

### Privacy

#### Privacy (nl)

Loregeek bewaart zo weinig mogelijk. Hier lees je wat we bewaren, waarom, met wie we het delen en wat je zelf kunt doen.

- **Wie is verantwoordelijk.** Loregeek is een onafhankelijk fanproject van [naam verantwoordelijke], gevestigd in Nederland. Die is volgens de AVG verantwoordelijk voor je gegevens. Je bereikt ons via [contact e-mail].
- **Met een account.** Je e-mailadres, gebruikersnaam, weergavenaam, de poster die je als avatar kiest en je instellingen (kijkvolgorde, 'Verberg samenvattingen' en je privacykeuzes). Log je in met Google of Apple, dan krijgen we van hen je e-mailadres en soms je naam. Bij het inloggen legt Supabase ook technische gegevens vast, zoals je IP-adres en browser, om je sessie te beveiligen.
- **Je voortgang.** Welke titels je hebt gezien, aan het kijken bent, in je wachtrij zet of overslaat, met de datum, en waar je nu bent in je kijkvolgorde. Daarnaast je cijfers en reviews, reviews die je meldt, quizantwoorden en -scores, badges en XP, gelezen recaps, gevonden extra's, kijkplannen en herinneringen, vrienden en verzoeken, meldingen en meldingsvoorkeuren.
- **Op je apparaat.** Zonder account bewaren we je voortgang en instellingen (taal, kijkvolgorde, 'Verberg samenvattingen', minder beweging) alleen in de lokale opslag van je browser of app; ze gaan niet naar onze servers. Log je in, dan zetten we je voortgang over naar je account. Met een account bewaart de app een kopie van je voortgang op het apparaat, zodat hij ook offline werkt. Bij uitloggen wissen we die kopie.
- **Waarvoor en op welke grond.** We gebruiken je gegevens alleen om Loregeek te laten werken: je voortgang tonen, spoilers verbergen, badges, quiz en ranglijsten bijhouden, reviews tonen en herinneringen sturen. Dat is nodig voor de dienst die je met je account gebruikt (uitvoering van de overeenkomst). Reviews controleren, limieten bewaken en misbruik tegengaan doen we op grond van ons gerechtvaardigd belang bij een veilige app. Functies zoals de ranglijst voor iedereen en SpoilerGuard staan alleen aan als jij ze aanzet, en je kunt ze altijd weer uitzetten. We tonen geen advertenties, gebruiken geen analytics of tracking-cookies en verkopen geen gegevens.
- **Wie wat ziet.** Je e-mailadres is privé. Wie je gebruikersnaam kent, kan je een vriendschapsverzoek sturen en ziet dan je gebruikersnaam, weergavenaam en avatar. Vrienden zien daarnaast je level, XP en welke titels je hebt gezien; dat staat standaard aan en kun je in Instellingen uitzetten. In de ranglijst voor iedereen sta je, met je naam, avatar en XP, alleen als je dat zelf aanzet. Goedgekeurde reviews zijn openbaar, met je weergavenaam, gebruikersnaam, avatar en je cijfer voor die titel.
- **AI.** Nieuwe reviews worden gecontroleerd door een AI-model van Anthropic. Daarvoor sturen we alleen de tekst van je review, de titel en de taal, niet je naam of e-mailadres. Het model kan een review goedkeuren, weigeren of doorsturen naar een mens. Vraag je een recap aan, dan schrijft een AI-model van Anthropic die op basis van de samenvattingen van de titels; bij 'Voor mij' sturen we ook mee welke van die titels je al hebt gezien, maar niets waaraan je te herkennen bent.
- **Diensten die voor ons werken.** Supabase (inloggen en database), Vercel (hosting van de app en de server) en Anthropic (AI voor reviews en recaps) verwerken gegevens in onze opdracht. Vercel ziet daarbij technische gegevens zoals je IP-adres; onze server gebruikt dat alleen kort om misbruik te beperken. Deze diensten kunnen gegevens binnen of buiten de EU verwerken. Voor gegevens die de EU verlaten gelden passende waarborgen, zoals de standaardcontractbepalingen van de Europese Commissie.
- **Andere partijen.** Je apparaat laadt posters en achtergronden rechtstreeks bij TMDB, en een trailer pas bij YouTube (youtube-nocookie.com, van Google) als je op afspelen drukt. Inloggen met Google of Apple loopt via die bedrijven. Zij zien dan je IP-adres en volgen hun eigen privacybeleid. Knoppen voor je agenda of kaartjes openen alleen een link; daarbij sturen we geen gegevens over jou mee.
- **Op Android.** Zet je 'Spoilers op je telefoon' aan, dan stuurt Loregeek de titels die je wilt afschermen naar de app SpoilerGuard op je telefoon: de titelnaam, zoekwoorden zoals namen van personages, de releasedatum en of je de titel al hebt gezien. Dat gaat rechtstreeks van app naar app, niet via onze servers. De widget en kijkherinneringen werken op je telefoon zelf; de widget haalt alleen de poster op bij TMDB.
- **Je gegevens downloaden.** Via Instellingen > Download je gegevens krijg je één bestand (JSON) met alles wat Loregeek op de server van je bewaart.
- **Account verwijderen.** Via Instellingen > Account verwijderen wis je je account en alle gegevens die eraan hangen, ook je reviews. Ook wat Loregeek op dit apparaat heeft opgeslagen wordt gewist. Dat kan niet ongedaan worden gemaakt. Wat je naar SpoilerGuard hebt gestuurd, verwijder je in die app.
- **Hoe lang.** We bewaren je gegevens zolang je account bestaat. Voor de limieten op reviews en AI-recaps houden we bij wanneer je een review plaatste of een recap aanvroeg; die registraties wissen we automatisch na 90 dagen. Na het verwijderen van je account zijn je gegevens direct uit onze database weg. Back-ups bij Supabase kunnen ze nog korte tijd bevatten.
- **Leeftijd.** Loregeek is bedoeld voor iedereen vanaf 16 jaar. Ben je jonger, maak dan alleen een account met toestemming van je ouder of voogd.
- **Contact en je rechten.** Je mag je gegevens inzien, laten verbeteren of verwijderen, de verwerking laten beperken, bezwaar maken en je gegevens meenemen (dat laatste kan ook zelf met de download). Vragen of verzoeken? Mail naar [contact e-mail]; we reageren binnen een maand. Ben je niet tevreden, dan kun je een klacht indienen bij de Autoriteit Persoonsgegevens, de Nederlandse privacytoezichthouder, of bij de toezichthouder in het land waar je woont.

#### Privacy (en)

Loregeek stores as little as possible. Here is what we store, why, who we share it with, and what you can do yourself.

- **Who is responsible.** Loregeek is an independent fan project by [name of controller], based in the Netherlands, who is responsible for your data under the GDPR. You can reach us at [contact e-mail].
- **With an account.** Your email address, username, display name, the poster you pick as your avatar and your settings (watch order, 'Hide summaries' and your privacy choices). If you sign in with Google or Apple, we receive your email address and sometimes your name from them. When you sign in, Supabase also records technical data such as your IP address and browser to secure your session.
- **Your progress.** Which titles you watched, are watching, queued or skipped, with the date, and where you are in your watch order. Also your ratings and reviews, reviews you report, quiz answers and scores, badges and XP, recaps read, extras found, watch plans and reminders, friends and requests, notifications and notification preferences.
- **On your device.** Without an account we keep your progress and settings (language, watch order, 'Hide summaries', reduced motion) only in your browser's or app's local storage; they do not go to our servers. When you sign in, we move your progress into your account. With an account the app keeps a copy of your progress on the device so it also works offline. Signing out erases that copy.
- **What for, and on what basis.** We only use your data to make Loregeek work: showing your progress, hiding spoilers, keeping track of badges, the quiz and rankings, showing reviews and sending reminders. That is needed for the service you use with your account (performance of a contract). Checking reviews, enforcing limits and preventing abuse rest on our legitimate interest in a safe app. Features such as the ranking for everyone and SpoilerGuard are only on if you turn them on, and you can turn them off at any time. We show no ads, use no analytics or tracking cookies and sell no data.
- **Who sees what.** Your email address is private. Anyone who knows your username can send you a friend request and then sees your username, display name and avatar. Friends also see your level, XP and which titles you watched; this is on by default and you can turn it off in Settings. You only appear in the ranking for everyone, with your name, avatar and XP, if you turn that on yourself. Approved reviews are public, with your display name, username, avatar and your rating for that title.
- **AI.** New reviews are checked by an AI model from Anthropic. For that we only send the text of your review, the title and the language, not your name or email address. The model can approve a review, refuse it or pass it on to a person. When you ask for a recap, an AI model from Anthropic writes it from the summaries of the titles involved; with 'For me' we also send which of those titles you already watched, but nothing that identifies you.
- **Services that work for us.** Supabase (sign-in and database), Vercel (hosting of the app and server) and Anthropic (AI for reviews and recaps) process data on our behalf. Vercel sees technical data such as your IP address; our server only uses it briefly to limit abuse. These services may process data inside or outside the EU. Data that leaves the EU is covered by appropriate safeguards, such as the European Commission's standard contractual clauses.
- **Other parties.** Your device loads posters and backdrops directly from TMDB, and a trailer from YouTube (youtube-nocookie.com, owned by Google) only when you press play. Signing in with Google or Apple goes through those companies. They see your IP address and follow their own privacy policies. Calendar and ticket buttons only open a link; we send no data about you with it.
- **On Android.** If you turn on 'Spoilers on your phone', Loregeek sends the titles you want to shield to the SpoilerGuard app on your phone: the title name, keywords such as character names, the release date and whether you watched it. This goes straight from app to app, not through our servers. The widget and watch reminders work on your phone itself; the widget only fetches the poster from TMDB.
- **Downloading your data.** Under Settings > Download your data you get one file (JSON) with everything Loregeek stores about you on its server.
- **Deleting your account.** Under Settings > Delete account you erase your account and all data linked to it, including your reviews. Whatever Loregeek stored on this device is erased too. It cannot be undone. Anything you sent to SpoilerGuard you remove in that app.
- **How long.** We keep your data as long as your account exists. For the limits on reviews and AI recaps we record when you posted a review or asked for a recap; those records are deleted automatically after 90 days. After you delete your account your data is gone from our database right away. Backups at Supabase may still contain it for a short time.
- **Age.** Loregeek is meant for people aged 16 and over. If you are younger, only create an account with permission from a parent or guardian.
- **Contact and your rights.** You may view, correct or delete your data, restrict or object to its use, and take it with you (you can also do that yourself with the download). Questions or requests? Email [contact e-mail]; we reply within one month. If you are not happy with how we handle your data, you can complain to the Autoriteit Persoonsgegevens, the Dutch data protection authority, or to the authority in the country where you live.

## Appendix: retcon mention lists (block 3)

| Title | Note | retcon_mention_slugs |
|---|---|---|
| The Incredible Hulk (`the-incredible-hulk`) | Edward Norton vervangen door Mark Ruffalo als Hulk vanaf The Avengers | `the-avengers` |
| Agents of S.H.I.E.L.D. (`agents-of-shield`) | Begon als MCU-canon maar divergeerde door tijdreizen. Canon-status is onduidelijk. | (none: note only covers this title) |
| Agent Carter (`agent-carter`) | Peggy Carter's verhaal na WWII. Sluit aan op Captain America: The First Avenger. | `captain-america-the-first-avenger` |
| Daredevil (Netflix) (`daredevil-netflix`) | Oorspronkelijk los van MCU, nu retroactief canon verklaard via Daredevil: Born Again | `daredevil-born-again` |
| Jessica Jones (`jessica-jones`) | Netflix-serie; de canon-status binnen de MCU is onduidelijk. | (none: note only covers this title) |
| What If...? (`what-if`) | Animatieserie over alternatieve werelden; Captain Carter duikt later op in Doctor Strange in the Multiverse of Madness. | `doctor-strange-in-the-multiverse-of-madness` |
| Spider-Man: No Way Home (`spider-man-no-way-home`) | Brengt Tobey Maguire en Andrew Garfield Spider-Man universa in MCU-canon via multiverse | (none: note only covers this title) |
| Ms. Marvel (`ms-marvel`) | Kamala Khans krachten hebben een andere oorsprong dan in de comics; de finale hint dat ze een mutant is. | (none: note only covers this title) |
| Echo (`echo`) | Eerste Marvel Spotlight serie; losser verbonden met MCU-hoofdlijn | (none: note only covers this title) |
| Deadpool & Wolverine (`deadpool-and-wolverine`) | Brengt Fox X-Men universum officieel in MCU-canon via multiverse. Deadpool en Wolverine nu MCU-characters. | (none: note only covers this title) |
| Your Friendly Neighborhood Spider-Man (`your-friendly-neighborhood-spider-man`) | Geanimeerde serie in een alternatieve MCU-tijdlijn waar Norman Osborn Peter Parkers mentor wordt in plaats van Tony Stark | (none: note only covers this title) |
| Daredevil: Born Again (`daredevil-born-again`) | Vervolg op Daredevil (Netflix); de Netflix-seizoenen tellen nu officieel als MCU-canon. | `daredevil-netflix` |
| Marvel Zombies (`marvel-zombies`) | Vervolg op de What If...? zombie-aflevering | `what-if` |
| Spider-Man: Brand New Day (`spider-man-brand-new-day`) | Bouwt voort op het einde van Spider-Man: No Way Home: de wereld weet niet meer wie Peter Parker is. | `spider-man-no-way-home` |
| X-Men: The Last Stand (`x-men-the-last-stand`) | Gedeeltelijk geretconned door Days of Future Past | `x-men-days-of-future-past-fox` |
| X-Men Origins: Wolverine (`x-men-origins-wolverine`) | Deadpool-portrayal volledig geretconned | `deadpool-fox` |
| X-Men: Days of Future Past (`x-men-days-of-future-past-fox`) | Reset de originele tijdlijn; Last Stand en Origins zijn effectief geretconned | `x-men-the-last-stand`, `x-men-origins-wolverine` |
| Deadpool (`deadpool-fox`) | Oorspronkelijk Fox-universum, nu MCU-adjacent door Deadpool & Wolverine | `deadpool-and-wolverine` |
| Logan (`logan-fox`) | Wolverine's verhaal in Fox-universum. Relevant context voor Deadpool & Wolverine. | `deadpool-and-wolverine` |
| Deadpool 2 (`deadpool-2-fox`) | Zie Deadpool: dit Fox-universum raakt de MCU via Deadpool & Wolverine. | `deadpool-fox`, `deadpool-and-wolverine` |
| Venom (`venom-sony`) | Sony-universum. Post-credits in Let There Be Carnage en No Way Home suggereren multiverse-connectie. | `venom-let-there-be-carnage-sony`, `spider-man-no-way-home` |
| Venom: Let There Be Carnage (`venom-let-there-be-carnage-sony`) | Post-credits scène verbindt met MCU Spider-Man: No Way Home | `spider-man-no-way-home` |
| Spider-Man (`spider-man-raimi`) | Tobey Maguire's Spider-Man verschijnt in MCU via Spider-Man: No Way Home | `spider-man-no-way-home` |
| Spider-Man 2 (`spider-man-2-raimi`) | Doc Ock verschijnt in MCU via Spider-Man: No Way Home | `spider-man-no-way-home` |
| Spider-Man 3 (`spider-man-3-raimi`) | Sandman verschijnt in MCU via Spider-Man: No Way Home | `spider-man-no-way-home` |
| The Amazing Spider-Man (`the-amazing-spider-man`) | Andrew Garfield's Spider-Man en Lizard verschijnen in MCU via Spider-Man: No Way Home | `spider-man-no-way-home` |
| The Amazing Spider-Man 2 (`the-amazing-spider-man-2`) | Electro verschijnt in MCU via Spider-Man: No Way Home | `spider-man-no-way-home` |
