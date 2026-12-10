---
name: mcu-update
description: Werk de MCU-content van Loregeek bij. Zoekt nieuwe, aangekondigde en uitgekomen films, series en specials, controleert datums, aftitelingsscènes, posters en teksten, en past de data, badges en tests aan. Productie pas na een go. Gebruik bij "update de mcu content", "nieuwe films toevoegen", "welke titels missen er", "doomsday is uit", "release date gewijzigd", "post-credit scenes bijwerken", "mcu-update".
user_invocable: true
---

# MCU-content bijwerken

Doel: de catalogus klopt met wat Marvel officieel heeft aangekondigd of uitgebracht, zonder spoilers. Noemt de gebruiker een titel of onderdeel (bijv. "alleen aftitelingsscènes"), doe dan alleen dat.

## Regels

- **Alleen officieel.** Een titel komt erin als Marvel of Disney hem heeft aangekondigd én er een exacte datum is. Geruchten, "in ontwikkeling", naamloze datums en alleen een maand of jaar: niet toevoegen, wel melden.
- **Twee bronnen per datum**, bijv. nieuws over de aankondiging en TMDB. Gebruik bij films de Amerikaanse bioscoopdatum (`release_dates`, US, type 3). Het losse veld `release_date` van TMDB ligt vaak 1 of 2 dagen eerder.
- **Niets verzinnen.** Onbekend is `null` of het veld weglaten. Een titel die ontbreekt op een bronpagina is onbekend, niet "geen scènes".
- **Geen spoilers** in titel, personages, omschrijving of poster. Lees elke TMDB-tekst en bekijk elke poster voordat je ze overneemt. Vult TMDB alleen plaatshouders in ("Plot TBA"), of verklapt de tekst een eerdere titel, zet dan `overview: null`.
- **Elk seizoen is een eigen titel**, met `series_key` en `season_number` en de fase van het eigen releasejaar. Seizoen 1 houdt de oude slug. Krijgt een serie een tweede seizoen, geef seizoen 1 dan ook die twee velden.
- **Verander nooit een bestaande slug:** de voortgang van gebruikers hangt eraan. Controleer een nieuwe slug ook tegen `data/multiverse-titles.json` (`x-men` is de film uit 2000, de nieuwe is `x-men-2028`).
- **Geen officiële fase:** `phase: null` en `saga: null`. De titel komt dan onder "Na fase 6". Noemt Marvel later een fase, breid dan `PHASE_LABELS` uit en loop alle plekken na die op `PhaseLabel` leunen (labels, 3D-kleuren en -clusters, jaartallen, quiz, profiel).

## Stappen

1. **Beginstand.** Draai `git status`. Wijzigingen die niet van jou zijn blijven staan en gaan niet mee in je commit. Lees de titels in `data/mcu-titles.json` met `release_status` `upcoming` of `announced`, plus de nieuwste uitgebrachte titels.
2. **Onderzoek.** Zoek films en series apart en kijk vooral naar wat sinds de nieuwste titel is veranderd:
   - nieuw aangekondigd, verschoven, hernoemd of geschrapt;
   - inmiddels uit (bij een serie: is de laatste aflevering geweest?);
   - aftitelingsscènes, via de Wikipedia-pagina "Mid-credits and post-credits scenes in the Marvel Cinematic Universe" en bij twijfel een tweede bron.

   Lange pagina's leest een `web-fetch`-agent. Vraag alleen om feiten met hun bron, en om wat niet leesbaar was. marvel.com weigert vaak (403); gebruik dan andere bronnen en meld dat.
3. **TMDB (alleen lezen).** Haal id, datum, speelduur, posters en trailer op met een los script in de scratchpad, via `node --env-file=.env`. Toon of log nooit de sleutel of een URL met de sleutel. Gebruik voor vertaalde teksten `extractTmdbLocalized` uit `shared/tmdbLocalized.ts`.
   - Draai `scripts/enrich-tmdb.ts` hier niet voor: dat vult bij álle titels ontbrekende teksten in, ook teksten die expres `null` zijn.
4. **Voorstel.** Geef kort aan wat erbij komt, verandert en niet meegaat, met bron. Twijfel je over canon (`canon_level`) of de plek in het verhaal, vraag het. Heeft de gebruiker al gezegd dat je door mag, ga dan verder.
5. **Data aanpassen** (zie hieronder).
6. **Testen** (zie hieronder).
7. **Productie en push** (zie hieronder).
8. **Rapporteren** in de `uitleg`-stijl: wat is toegevoegd, gewijzigd of overgeslagen en waarom, met bronlinks. Zeg ook wat live is en wat niet.

## Data

Bewerk JSON met een script dat eerst controleert of opnieuw opslaan precies hetzelfde bestand geeft (`indent=2`, `ensure_ascii=False`, newline aan het eind). Zo verandert er niets ongemerkt.

| Wat | Waar |
|---|---|
| Titels | `data/mcu-titles.json` (schema: `shared/schemas/title.ts`) |
| Titels buiten Earth-616 | `data/multiverse-titles.json` (tellen niet mee voor de voortgang) |
| Badges | `data/badges-seed.json` |
| Recaps en voorkennis | `data/context-summaries.json` |
| Locaties, quiz, retcons | `data/locations.json`, `data/quiz-questions.json`, `data/retcons-seed.json` |

- **Volgorde:** `chronology_index` beslist alleen bij gelijke releasedatums, `story_order` is de plek in het verhaal. Decimalen mogen (79.5), dus hernummer geen bestaande titels. De plek in het verhaal is pas bekend als een titel uit is: tot die tijd zet de app hem in Chronologisch achteraan, op releasedatum, en doet `story_order` niets.
- **Aftitelingsscènes:** `credit_scenes` bevat alleen aantallen. Een filmpje tijdens of na de aftiteling telt als scène.
  - `{ "scenes": 2 }` of bij een serie `{ "scenes": 2, "episodes": [8] }`
  - `{ "scenes": 0 }` alleen als een bron zegt dat er geen scène is
  - `{ "scenes": 0, "extra": true }` voor iets kleins dat geen scène is (het geluid in Endgame)
  - Onbekend: laat het veld weg. Een uitgebrachte film zonder dit veld laat een test falen, dus zoek dat altijd uit.
- **Een titel komt uit:** zet `release_status` op `released`, zoek uit waar hij in het verhaal valt en zet `story_order` goed (vanaf nu telt die mee; controleer zeker Doomsday met 83 en Secret Wars met 84), en vul speelduur, trailer, streamingdienst en `credit_scenes` in. Bij een serie is de speelduur alle afleveringen samen; zet hem pas op `released` als hij compleet is, tenzij de gebruiker anders wil. Schrijf recaps, quizvragen en locatieteksten als concept en laat ze goedkeuren.
- **Badges:** `half_way` en `completionist` bevatten precies alle titels van het Hoofdverhaal (`core` en `extended`), in de volgorde van het bestand. `half_way.count` is de helft, naar boven afgerond. Laat andere badges staan, tenzij de nieuwe titel echt in de reeks hoort (een nieuwe Thor-film bij Mjolnir); vraag dat eerst.
- **Aftellen** op het startscherm en "Vandaag in de bioscoop" gaan alleen over films.

## Testen

1. Draai `npx vitest run`. Na nieuwe titels falen eerst de vaste aantallen. Pas elk aantal bewust aan en controleer dat het klopt met wat je toevoegde. Faalt er iets anders dan een aantal, dan is dat een echt gevolg: zoek het uit.
2. Zoek ook de aantallen in `tests/e2e` (titels per modus, uren, "van N", "Show N titles") en in comments. Bereken de uren met `runtimeTotal` en `approxHoursLabel`; schat ze niet.
3. Draai `npx nuxt typecheck` en `npm run lint`.
   Draai ook `npm run clips:check`. Krijgt een uitgebrachte titel een recap, zoek dan met `npm run clips:check -- --candidates <slug>` officiële clips van de sleutelmomenten en leg ze ter goedkeuring voor (alleen kanalen uit `CLIP_CHANNELS` in `shared/schemas/keyMoment.ts`).
4. Draai de browsertests headless met een eigen lane, bijvoorbeeld `E2E_LANE=mcu E2E_PORT=4395 npx playwright test <bestanden>`. Neem minstens `jump-tooltips`, `auth-onboarding`, `timeline`, `home-title`, `profile-settings`, `extras-multiverse`, `seasons`, `social`, `admin` en `bundle` mee. Volg de browserregels uit CLAUDE.md (geheugen checken, dev server met rust laten).
5. Bekijk een nieuwe titel in de lijst, in 3D en op de titelpagina. Let op de datum met jaartal, en bij een serie op het platform in plaats van de bioscoop.
6. Faalt een test soms wel en soms niet, vergelijk dan met een build van vóór je wijziging voordat je hem wisselvallig noemt.
7. Ruim alleen je eigen `.nuxt-e2e-<lane>`, `.output-e2e-<lane>` en `test-results/<lane>` op.

## Productie en push

Een push naar `main` gaat automatisch live. De app slaat voortgang op een nieuwe titel pas op als die titel in de database staat; tot die tijd geeft de sync `Unknown title` en blijft de voortgang op het apparaat wachten. De volgorde is daarom **back-up, seed, controle, push**.

- **Alleen code of velden die niet in de database staan** (zoals `credit_scenes`): geen seed nodig. Committen en pushen mag als de gebruiker daarom heeft gevraagd.
- **Nieuwe titels, badges of andere databasevelden:** vraag eerst een aparte go voor de productie-seed. "Push maar" is geen go voor de database. Push de datawijziging niet voordat de seed is gelukt, en zet hem ook niet als commit klaar op `main`: een andere chat kan hem dan meepushen.
- `scripts/seed.ts` heeft geen dry run en geen transactie. Het overschrijft ook wijzigingen die in de admin zijn gedaan, en zet een aantal tabellen opnieuw klaar.

Na de go:

1. Lees de memory-notities over productie en controleer het doel. Op die server draait ook een andere Supabase-stack, blijf daarvan af. Toon nooit geheimen.
2. Maak een back-up in `~/Backups/loregeek/` (buiten git, kan accountgegevens bevatten) en controleer dat het bestand leesbaar en niet leeg is.
3. Vergelijk productie met de huidige data, alleen lezen. Staan er wijzigingen uit de admin die de seed zou overschrijven, stop dan en vraag wat ermee moet.
4. Draai de seed met `--remote` en `LOREGEEK_CONFIRM_REMOTE=<host>`. Mislukt hij halverwege: niet pushen, meld wat wel en niet is gelukt, en overleg over herstel.
5. Controleer alleen-lezen of titels, badges en aantallen kloppen.
6. Commit alleen je eigen bestanden (Engelse message, geen AI-attributie), push en controleer of de nieuwe versie live staat.
