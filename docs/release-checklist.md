# Release checklist

Alles hieronder doe jij zelf (of keur je expliciet goed). Niets gebeurt impliciet op een remote dienst.

## Supabase

- [ ] Backup/dump van het remote project maken, voor alles.
- [x] Migratie-push alleen na expliciete go, nooit impliciet (local-first regel, build-plan sectie 8 MUST 1). Lokaal getest: `npx supabase@2 db reset`, `npm run db:seed`, `npm run db:check-rls`.
- [x] Build-plan risico 6: bevestig dat er geen echte gebruikers zijn (de migratie verwijdert XP, badges en dubbele titels). Bevestigd door de gebruiker op 2026-11-28.
- [ ] Auth, redirect URLs toevoegen: `https://mcu.loregeek.com/confirm` en `https://mcu.loregeek.com/reset-password`.
  - De app gebruikt `window.location.origin` (`app/composables/useAuth.ts`). In de Android-app is dat `https://localhost` (`androidScheme: 'https'` in `capacitor.config.ts`); er is geen eigen app-scheme of deep link.
  - [ ] **Nooit `https://localhost` (of `http://localhost`) toevoegen** aan de Supabase redirect URLs: elke app of webpagina op een toestel kan die origin claimen en zo een inloglink of reset-token onderscheppen. E-mail-links werken daarom alleen op het web.
- [ ] Google en Apple sign-in providers instellen (Apple vraagt eigen setup: Services ID, key).
- [ ] Keuze e-mailbevestiging aan of uit.
  - Aan: signup geeft geen sessie, de app toont `/check-email`; Site URL en redirects moeten kloppen.
  - Uit: gebruiker is direct ingelogd, `/check-email` komt niet voor.
- [ ] Secrets/env: `ANTHROPIC_API_KEY`, `TMDB_READ_TOKEN` (of `TMDB_API_KEY`), `SUPABASE_SERVICE_KEY` (nooit in de client).
- [x] pg_cron aanzetten (Database > Extensions). De migratie `20261127000000_loregeek_redesign.sql` plant alleen als de extensie al bestaat:
  - `loregeek-release-notifications` (`5 6 * * *`) roept `public.fn_dispatch_release_notifications()` aan.
  - `loregeek-plan-reminders` (`*/15 * * * *`) roept `public.fn_dispatch_plan_reminders()` aan.
  - `loregeek-purge-rate-limit-logs` (`30 3 * * *`) roept `public.fn_purge_rate_limit_logs()` aan: wist rijen in `review_submissions` en `ai_requests` ouder dan 90 dagen. De privacytekst belooft die 90 dagen, dus **zonder pg_cron klopt de privacytekst niet**.
  - [x] Controleer na de push in `cron.job` dat alle drie bestaan; zo niet, extensie aanzetten en het scheduling-blok handmatig draaien.
- [ ] Supabase-regio van het project controleren. De privacytekst zegt nu neutraal "binnen of buiten de EU" met passende waarborgen. Staat alles (Supabase én Vercel-functies) in de EU, dan mag je dat specifieker maken; anders laten zoals het is.

## Verwerkers (AVG)

- [ ] Verwerkersovereenkomst (DPA) met Supabase accepteren/ondertekenen (dashboard > Legal Documents).
- [ ] DPA met Vercel accepteren (Vercel DPA, onderdeel van de voorwaarden; controleer dat die op je team/account van toepassing is).
- [ ] DPA met Anthropic controleren (onderdeel van de Commercial Terms voor API-gebruik) en bevestigen dat API-data niet voor training wordt gebruikt.
- [ ] Bij alle drie: doorgifte buiten de EU gedekt met standaardcontractbepalingen (SCC's) of het EU-VS Data Privacy Framework; de privacytekst noemt SCC's als voorbeeld van een passende waarborg.

## Vercel

- [ ] Env vars: `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_KEY`, `TMDB_READ_TOKEN`, `ANTHROPIC_API_KEY`.
  - `TMDB_READ_TOKEN` = de v4 "API Read Access Token" uit je TMDB-account; die gaat als `Authorization: Bearer` header mee. Alleen als die ontbreekt valt de server terug op `TMDB_API_KEY` (v3, in de query string); zet bij voorkeur alleen de read token.
  - `NUXT_WEB_ORIGIN=https://mcu.loregeek.com`: de web-origin in de CORS-allowlist van `/api/*` (naast `https://localhost` en `capacitor://localhost` voor de Android-app).
  - Optioneel `NUXT_AI_DAILY_QUOTA` (standaard 20): AI-recaps per gebruiker per 24 uur.
  - Optioneel `NUXT_AI_RECAPS_ENABLED=false`: zet "Jouw verhaal" uit zonder de key weg te halen (de AI-controle van reviews blijft werken). Zonder key staat "Jouw verhaal" altijd uit en zie je alleen de recaps per titel.
- [ ] `NUXT_PUBLIC_API_BASE` is voor de native build (absolute API-origin, bv. `https://mcu.loregeek.com`); op Vercel leeg laten (zelfde origin).
- [ ] Subdomein `mcu.loregeek.com`: domein toevoegen in Vercel + DNS-record.
- [ ] Na deploy: security headers (CSP) lezen de Supabase-URL uit de config. Test inloggen en kijk of er geen CSP-fouten in de browserconsole staan.
- [ ] HSTS: Vercel zet `Strict-Transport-Security` zelf op eigen domeinen. Host je ooit buiten Vercel (eigen server, Docker, andere CDN), zet dan zelf `Strict-Transport-Security: max-age=63072000; includeSubDomains` op alle HTTPS-responses (de app zet die header niet; `shared/securityHeaders.ts`).
- [ ] Rate limits in `server/utils/rateLimit.ts` tellen per serverinstantie (geheugen); op Vercel is de echte grens dus limiet × aantal instanties. Genoeg tegen één misbruiker; voor een harde globale grens is een gedeelde store nodig.

## Anthropic

- [ ] **Maandelijkse spend cap op de API-key zetten** (Anthropic Console > Limits) vóór livegang. De app begrenst zelf per gebruiker (`ai_requests`, standaard 20 recaps per 24 uur) en reviews (3 per uur), maar alleen de cap op de key begrenst het totaal.
- [ ] Aparte key voor productie, niet dezelfde als lokaal.

## Android

- [ ] Upload key maken (keystore), veilig bewaren (back-up buiten de repo, nooit committen); Play App Signing aanzetten.
- [ ] Release build: `npm run cap:build`, dan in `android/`: `./gradlew bundleRelease` en tekenen met de upload key.
- [ ] Native build heeft `NUXT_PUBLIC_API_BASE` nodig bij `cap:build` (absolute API-origin).
- [ ] Play listing, app id `com.loregeek.mcu`.
- [ ] Account-verwijder-URL: Play eist dat verwijderen ook buiten de app aanvraagbaar is. `/settings/delete-account` vraagt inloggen; zet daarom ook een publieke uitlegpagina (of formulier/e-mailadres) neer en geef die URL op.
- [ ] Data safety formulier: e-mail, gebruikersnaam, voortgang, reviews/ratings. Verwerkers: Supabase, TMDB, Anthropic (review-moderatie).
- [ ] Privacy- en voorwaardenpagina (`/privacy`, `/terms`) zijn gepubliceerd (zie content sign-off).

## SpoilerGuard

Loregeek linkt alleen naar de website van SpoilerGuard; er worden geen gegevens uitgewisseld.

- [ ] `spoilerguard_url` in app_config (admin > Instellingen > SpoilerGuard) op de website van SpoilerGuard zetten. Leeg = "Binnenkort beschikbaar" zonder knop.

## Echte apparaten

- [ ] Home-screen widget.
- [ ] Plan-herinneringen (lokale notificaties).
- [ ] "Naar SpoilerGuard" opent de website in de externe browser (Android).

## Echte browser

- [ ] 3D-onderkant clip op `/timeline` (3D-view) en een locatiescherm (`/location/asgard?from=thor`; headless kan WebGL-rendering niet verifiëren).

## Content sign-off

- [ ] `npm run clips:check`: elke recap-clip in `data/key-moments.json` bestaat nog, mag ingesloten worden en komt van een toegestaan officieel kanaal. Een dode clip blijft tot de volgende release in een geïnstalleerde Android-build staan.
- [x] Statustabel bovenaan `docs/content-drafts.md`: alle blokken goedgekeurd op 2026-11-27 (gedelegeerd aan Claude door de gebruiker). Concept-label en -noot zijn uit `Document.vue`.
- [ ] **Laatste release blocker: de twee placeholders invullen**, in alle 9 locales (`i18n/locales/*/profile.json`):
  - `legal.contactPlaceholder` = `[contact e-mail]` (nl/en; per taal vertaald, bv. es `[correo de contacto]`) → het echte contactadres.
  - `legal.controllerPlaceholder` = `[naam verantwoordelijke]` (nl) / `[name of controller]` (en; per taal vertaald) → naam van de verantwoordelijke (persoon of bedrijf), gevestigd in Nederland.
  - Zolang een waarde nog de vorm `[...]` heeft, toont `/terms` en `/privacy` hem als gemarkeerde placeholder (`app/components/legal/Value.vue`); na invullen verdwijnt de markering vanzelf. Pas daarna de e2e-test `approved terms and privacy` in `tests/e2e/profile-settings.spec.ts` aan.

## Domeinen, handles, merk

- [ ] loregeek.com / .app / .io registreren (waren vrij op 2026-11-25, niet geregistreerd).
- [ ] @loregeek handles claimen.
- [ ] Merkcheck BOIP/EUIPO.
- [ ] Naamcheck App Store en Google Play.
- [ ] Rechten voor posters, personagemodellen (De Watcher) en Marvel-namen (ook op stenen en easter eggs) in een publieke/commerciële release laten checken, inclusief advertenties en store-screenshots. CC BY dekt alleen het 3D-model, niet Marvel's rechten op het personage.
- [ ] 3D-model The Watcher (`public/models/watcher/watcher.glb`): "Watcher(Textured)(Rigged)" door 3D MODELS (@3dworldz, https://sketchfab.com/3dworldz), CC BY 4.0. Naamsvermelding staat in Instellingen > Over en `public/models/watcher/CREDITS.txt`; controleer vóór release dat die er nog staat en dat auteur en licentie op de Sketchfab-pagina niet zijn gewijzigd. Het model beeldt een Marvel-personage af: valt onder dezelfde IP/rechtencheck als de posters (CC BY dekt alleen het model, niet het personage).

## Allerlaatste stap

- [ ] Repo-map hernoemen (`canon-keeper` naar `loregeek`), pas nadat alle Claude/editor-sessies en de dev server gesloten zijn (andere sessies gebruiken het huidige pad; ook de Claude project-memory-map hangt aan het pad).
