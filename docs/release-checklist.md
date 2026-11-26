# Release checklist

Alles hieronder doe jij zelf (of keur je expliciet goed). Niets gebeurt impliciet op een remote dienst.

## Supabase

- [ ] Backup/dump van het remote project maken, voor alles.
- [ ] Migratie-push alleen na expliciete go, nooit impliciet (local-first regel, build-plan sectie 8 MUST 1). Lokaal getest: `npx supabase@2 db reset`, `npm run db:seed`, `npm run db:check-rls`.
- [ ] Build-plan risico 6: bevestig dat er geen echte gebruikers zijn (de migratie verwijdert XP, badges en dubbele titels).
- [ ] Auth, redirect URLs toevoegen: `https://mcu.loregeek.com/confirm` en `https://mcu.loregeek.com/reset-password`.
  - De app gebruikt `window.location.origin` (`app/composables/useAuth.ts`). In de Android-app is dat `https://localhost` (`androidScheme: 'https'` in `capacitor.config.ts`); er is geen eigen app-scheme of deep link. Beslis of je die origin ook toevoegt, of dat inloggen via e-mail-links alleen op het web werkt.
- [ ] Google en Apple sign-in providers instellen (Apple vraagt eigen setup: Services ID, key).
- [ ] Keuze e-mailbevestiging aan of uit.
  - Aan: signup geeft geen sessie, de app toont `/check-email`; Site URL en redirects moeten kloppen.
  - Uit: gebruiker is direct ingelogd, `/check-email` komt niet voor.
- [ ] Secrets/env: `ANTHROPIC_API_KEY`, `TMDB_API_KEY`, `SUPABASE_SERVICE_KEY` (nooit in de client).
- [ ] pg_cron aanzetten (Database > Extensions). De migratie `20261127000000_loregeek_redesign.sql` plant alleen als de extensie al bestaat:
  - `loregeek-release-notifications` (`5 6 * * *`) roept `public.fn_dispatch_release_notifications()` aan.
  - `loregeek-plan-reminders` (`*/15 * * * *`) roept `public.fn_dispatch_plan_reminders()` aan.
  - [ ] Controleer na de push in `cron.job` dat beide bestaan; zo niet, extensie aanzetten en het scheduling-blok handmatig draaien.

## Vercel

- [ ] Env vars: `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_KEY`, `TMDB_API_KEY`, `ANTHROPIC_API_KEY`.
- [ ] `NUXT_PUBLIC_API_BASE` is voor de native build (absolute API-origin, bv. `https://mcu.loregeek.com`); op Vercel leeg laten (zelfde origin).
- [ ] Subdomein `mcu.loregeek.com`: domein toevoegen in Vercel + DNS-record.
- [ ] Na deploy: security headers (CSP) lezen de Supabase-URL uit de config. Test inloggen en kijk of er geen CSP-fouten in de browserconsole staan.

## Android

- [ ] Upload key maken (keystore), veilig bewaren (back-up buiten de repo, nooit committen); Play App Signing aanzetten.
- [ ] Release build: `npm run cap:build`, dan in `android/`: `./gradlew bundleRelease` en tekenen met de upload key.
- [ ] Native build heeft `NUXT_PUBLIC_API_BASE` nodig bij `cap:build` (absolute API-origin).
- [ ] Play listing, app id `com.loregeek.mcu`.
- [ ] Account-verwijder-URL: Play eist dat verwijderen ook buiten de app aanvraagbaar is. `/settings/delete-account` vraagt inloggen; zet daarom ook een publieke uitlegpagina (of formulier/e-mailadres) neer en geef die URL op.
- [ ] Data safety formulier: e-mail, gebruikersnaam, voortgang, reviews/ratings. Verwerkers: Supabase, TMDB, Anthropic (review-moderatie).
- [ ] Privacy- en voorwaardenpagina (`/privacy`, `/terms`) zijn gepubliceerd (zie content sign-off).

## SpoilerGuard

- [ ] `docs/spoilerguard-contract.md` goedkeuren.
- [ ] Ontvangende kant bouwen in de SpoilerGuard-repo (`~/Private Projects/spoiler-guard`). Tot die klaar is toont Loregeek de "te oud"-status.

## Echte apparaten

- [ ] Home-screen widget.
- [ ] Plan-herinneringen (lokale notificaties).
- [ ] SpoilerGuard-koppeling.

## Echte browser

- [ ] 3D-onderkant clip op `/timeline` (3D-view) en `/explore/worlds` (headless kan WebGL-rendering niet verifiëren).

## Content sign-off

- [ ] Statustabel bovenaan `docs/content-drafts.md`: alle drafts daar zijn release blockers tot jij ze goedkeurt.
- [ ] `[contact e-mail]` vervangen in de juridische teksten; Concept-label en -noot uit `Document.vue` na goedkeuring.

## Domeinen, handles, merk

- [ ] loregeek.com / .app / .io registreren (waren vrij op 2026-11-25, niet geregistreerd).
- [ ] @loregeek handles claimen.
- [ ] Merkcheck BOIP/EUIPO.
- [ ] Naamcheck App Store en Google Play.
- [ ] Rechten voor filmposters in advertenties en store-screenshots.

## Allerlaatste stap

- [ ] Repo-map hernoemen (`canon-keeper` naar `loregeek`), pas nadat alle Claude/editor-sessies en de dev server gesloten zijn (andere sessies gebruiken het huidige pad; ook de Claude project-memory-map hangt aan het pad).
