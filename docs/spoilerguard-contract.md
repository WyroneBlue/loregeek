# SpoilerGuard integration contract (v1, proposal)

Status: **proposal, waiting for approval.** Nothing in the `spoiler-guard` repo changes before this is approved. The Loregeek side (phase 13) is built against this document and degrades to "SpoilerGuard is too old" until SpoilerGuard ships it.

- Caller: Loregeek, Android app id `com.loregeek.mcu`.
- Receiver: SpoilerGuard, Android app id `com.spoilerguard` (minSdk 26, offline, no internet permission).

## 1. What SpoilerGuard exposes today

| Entry point | Exported | Purpose |
|---|---|---|
| `MainActivity` (launcher) | yes | UI |
| `GuardToggleActivity`, actions `com.spoilerguard.action.GUARD_ON` / `GUARD_OFF` | yes, no permission | master switch for shortcuts and automation (Tasker, Modes & Routines) |
| `PauseTileService` | yes, `BIND_QUICK_SETTINGS_TILE` | quick settings tile |
| `SpoilerAccessibilityService` | no | the actual guard |

Titles are `KeywordGroup`s (`data/Models.kt`), stored as JSON in the `spoilerguard` SharedPreferences (`SettingsRepository`). Fields this contract uses: `id`, `name`, `titleType`, `terms[] { id, text, enabled }`, `releaseAtMillis`, `expiresAtMillis`, `watchedAtMillis`, `phases`, `strict*`. A group with `watchedAtMillis` set (and no cadence) stops guarding; `expiresAtMillis` ends it.

There is no way today for another app to add titles or read status, so Loregeek can only detect "installed" and "accessibility service on" (the latter from `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES`, which any app can read).

## 2. Transport: a ContentProvider `call()`, not broadcasts

SpoilerGuard adds one exported provider:

```xml
<provider
    android:name=".integration.IntegrationProvider"
    android:authorities="com.spoilerguard.integration"
    android:exported="true">
    <meta-data android:name="com.spoilerguard.integration.PROTOCOL_VERSION" android:value="1" />
</provider>
```

Callers use `ContentResolver.call(Uri.parse("content://com.spoilerguard.integration"), method, null, extras)`. It returns a `Bundle` synchronously.

Why this channel:
- **One return channel for everything.** `QUERY_STATUS` needs an answer; writes need a per-title result. `call()` returns a `Bundle` for both.
- **Works in the background.** The system starts SpoilerGuard's process when needed. Implicit broadcasts are not delivered to manifest receivers since Android 8, and ordered broadcasts only answer asynchronously.
- **No UI flash.** `startActivityForResult` would need a visible activity and a foreground caller.
- **Caller identity.** `ContentProvider.getCallingPackage()` names the calling app, so SpoilerGuard can check who is calling (section 4).
- **No schema.** `call()` does not need cursors or a table schema; `query/insert/update/delete` return nothing useful and SpoilerGuard implements them as no-ops.

The four intents from the build plan become the four `call()` methods:

| Method | Constant |
|---|---|
| Status | `com.spoilerguard.integration.QUERY_STATUS` |
| Add or replace titles | `com.spoilerguard.integration.UPSERT_TITLE` |
| Mark watched/unwatched | `com.spoilerguard.integration.SET_WATCHED` |
| Remove titles | `com.spoilerguard.integration.REMOVE_TITLE` |

Loregeek declares package visibility (Android 11+):

```xml
<queries>
    <package android:name="com.spoilerguard" />
    <provider android:authorities="com.spoilerguard.integration" />
</queries>
```

## 3. Methods

Every request carries `protocol_version` (int, the caller's version, `1`). Every response is a `Bundle` that always has:

| Key | Type | Meaning |
|---|---|---|
| `ok` | boolean | the call as a whole succeeded |
| `error` | String? | set when `ok` is false: `not_authorized`, `unsupported_version`, `invalid_argument`, `rate_limited`, `internal` |
| `protocol_version` | int | SpoilerGuard's protocol version |
| `app_version_code` | long | SpoilerGuard's `versionCode` |

SpoilerGuard never throws across the boundary: any failure becomes `ok=false` plus an `error` code.

### 3.1 `QUERY_STATUS`

Request: no extras besides `protocol_version`. Allowed for every caller; an unauthorized caller only gets the first four keys below (no titles).

| Key | Type | Meaning |
|---|---|---|
| `service_enabled` | boolean | the accessibility service is on |
| `guard_enabled` | boolean | `OverlayPrefs.masterEnabled` (tile / GUARD_ON/OFF) |
| `authorized` | boolean | this caller may write (section 4) |
| `access_revoked` | boolean | the user switched this caller off in SpoilerGuard |
| `titles` | ArrayList&lt;Bundle&gt; | only titles owned by this caller (section 5) |

Each `titles` entry: `id` (String), `state` (String: `active`, `waiting`, `watched`, `expired`, `disabled`), `expires_at` (long, 0 = none), `strict_locked` (boolean).

### 3.2 `UPSERT_TITLE`

Adds titles or replaces the caller's copy. Idempotent per `id`.

Request: `titles`: ArrayList&lt;Bundle&gt;, 1 to 100 entries. Each entry:

| Key | Type | Required | Rules |
|---|---|---|---|
| `id` | String | yes | caller-scoped, `[a-z0-9-]{1,80}` (Loregeek sends the title slug) |
| `name` | String | yes | 1 to 120 chars, shown in SpoilerGuard |
| `type` | String | no | `movie`, `series`, `other` (default `other`) → `TitleType` |
| `keywords` | String[] | yes | 1 to 30 entries, each 1 to 60 chars, trimmed, deduplicated case-insensitively |
| `disabled_keywords` | String[] | no | subset of `keywords` that is stored but off |
| `release_at` | long | no | epoch millis of the release day (local midnight) → `releaseAtMillis` |
| `expires_at` | long | no | epoch millis → `expiresAtMillis` |
| `watched` | boolean | no | default false; true sets `watchedAtMillis` (see 3.3) |
| `watched_at` | long | no | epoch millis, used when `watched` is true |
| `deep_link` | String | no | `loregeek://title/<slug>`; SpoilerGuard may show "Open in Loregeek" |

Mapping in SpoilerGuard: one `KeywordGroup` with `id = "ext:<caller package>:<id>"`, `phases = [GuardPhase(trigger = Immediate)]` (full block, "Vanaf nu"), plus the two new fields from section 5. Term ids are stable per text, so a re-upsert keeps them.

Response: `results`: ArrayList&lt;Bundle&gt;, one per entry, with `id`, `ok` (boolean) and `error` (`invalid_argument`, `limit_reached`).

### 3.3 `SET_WATCHED`

Request: `items`: ArrayList&lt;Bundle&gt;, 1 to 100 entries, each `id` (String), `watched` (boolean), `watched_at` (long, optional; default now).

Effect: `watched = true` sets `watchedAtMillis` and the guard stands down for that title. `watched = false` clears it and the guard arms again. Unknown ids get `ok=false, error=not_found`.

Response: `results` as in 3.2.

### 3.4 `REMOVE_TITLE`

Request: `ids`: String[], 1 to 100 entries.

Effect: deletes the caller's groups. A group whose strict lock still runs (`isStrictLocked`) is kept and reported as `error=locked`, the same rule the import uses. Unknown ids count as removed (idempotent).

Response: `results` as in 3.2.

## 4. Who may call: signing-certificate pin plus a user switch

A `signature` permission does not work here: Loregeek and SpoilerGuard are signed with different keys. `knownSigner` permissions fix exactly that, but they need API 31 and SpoilerGuard supports API 26. So SpoilerGuard checks in code, at the top of every `call()`:

1. `pkg = getCallingPackage()`. When it is null → `not_authorized`.
2. `pkg` must be in a compiled-in allowlist: `com.loregeek.mcu` → the SHA-256 digests of Loregeek's release and debug signing certificates. Check with `PackageManager.hasSigningCertificate(pkg, digest, CERT_INPUT_SHA256)` on API 28+, and with `GET_SIGNATURES` on API 26–27. On a mismatch → `not_authorized`. This blocks a look-alike app that reuses the package name but has a different key.
3. The user can switch a connected app off in SpoilerGuard ("Verbonden apps › Loregeek mag titels beheren", default on, revocable). When it is off, writes return `not_authorized` and `QUERY_STATUS` reports `access_revoked = true`. Titles stay where they are; the user can delete them in SpoilerGuard.

Extra hardening:
- Max 30 calls per minute per caller (`rate_limited`).
- Nothing from the caller is logged.
- A caller only ever sees or changes groups it owns (`source == pkg`).

Optional later: on API 31+ also declare a `knownSigner` permission on the provider.

### 4.1 The pin in the other direction (Loregeek checks SpoilerGuard)

Loregeek also checks who it talks to: titles reveal what the user is about to watch, so a look-alike app that installs itself as `com.spoilerguard` must not receive them.

- `SpoilerGuardPlugin.isTrustedSigner()` runs before every provider call (`getStatus` and all writes). The installed `com.spoilerguard` must be signed with a certificate whose SHA-256 digest is pinned. API 28+: `PackageManager.hasSigningCertificate(pkg, digest, CERT_INPUT_SHA256)` (also follows key rotation). API 23–27: `GET_SIGNATURES`, every signer must be pinned.
- An unknown signer is treated like a SpoilerGuard without support: `getStatus` returns `installed: true, supported: false` (the app shows "Werk SpoilerGuard bij") and writes resolve `{ ok: false, error: 'unsupported' }`. Nothing is sent.
- The pinned digests come from the build: `BuildConfig.SPOILERGUARD_CERT_SHA256` in `android/app/build.gradle`, comma-separated hex, overridable with `./gradlew -PspoilerGuardCertSha256=<hex>[,<hex>]`.
- Default today: `4f8a62d1ab894ae01c2e359aed9c11b5d1ab9e7c7c5a845fc12bb7b877a08c86`. That is the debug key SpoilerGuard is signed with (its sideloaded release uses the debug key on purpose, see `app/build.gradle.kts` in the spoiler-guard repo), read from both of its built APKs with `apksigner verify --print-certs`.
- When SpoilerGuard gets a real (store) signing key, pass its digest (plus the debug one for sideloaded builds) at release time. Tracked in `docs/release-checklist.md`.

## 5. Changes to SpoilerGuard's model

`KeywordGroup` gets two optional fields. Both are serialised with defaults, so old exports keep loading.

```kotlin
/** Package of the app that manages this title; null = made in SpoilerGuard. */
val source: String? = null,
/** Term texts the user switched off in SpoilerGuard on a managed title; survives re-upserts. */
val locallyDisabled: List<String> = emptyList(),
```

Rules for managed groups (`source != null`):
- The UI labels them "Beheerd door Loregeek".
- The user can toggle terms (stored in `locallyDisabled`), turn strict mode on and delete the title.
- Name, terms, dates and watched state come from the caller. A term is enabled only when it is in neither `disabled_keywords` nor `locallyDisabled`: off on either side means off.
- Export/import keeps `source`, so a restored backup still belongs to Loregeek.

## 6. Versioning

- `PROTOCOL_VERSION` is an int, `1` for this document. Callers read it without calling, from the provider's `meta-data` (`PackageManager.resolveContentProvider(authority, GET_META_DATA)`).
- No provider means SpoilerGuard is installed but too old: Loregeek shows "Werk SpoilerGuard bij".
- **Additive changes do not bump the version:** new optional extras, new response keys, new `state` values. Both sides ignore unknown keys.
- **Breaking changes bump it**, for example a renamed key or a changed meaning. SpoilerGuard then answers every version from `MIN_SUPPORTED` to `PROTOCOL_VERSION`, and keeps the old one for at least one release. A request with a higher version than SpoilerGuard knows gets `unsupported_version` (Loregeek shows "Werk SpoilerGuard bij").

## 7. Loregeek behaviour (phase 13, already built)

- `SpoilerGuardPlugin.getStatus()` → `{ installed, supported, serviceEnabled, version, protocolVersion, authorized }`:
  - not installed → `installed: false`.
  - installed without the provider → `supported: false`, with `serviceEnabled` from `Settings.Secure`.
  - Otherwise the answer comes from `QUERY_STATUS`.
  - Any exception resolves as `supported: false`; it never rejects.
  - A SpoilerGuard signed with an unpinned key resolves as `supported: false` (section 4.1).
- Writes are debounced (1.5 s) and batched (≤ 100 per call). Without support they resolve with `{ ok: false, error: 'unsupported' }` and nothing is sent.
- Which titles are sent (`app/utils/spoilerGuardSync.ts`):
  - With "Nieuwe releases blokkeren" on: the upcoming titles of the active mode, plus titles released in the last 28 days.
  - Plus every title the user blocked on its title page.
  - Minus auto titles the user unblocked.
  - Keywords are the title, its short name, characters (split on " / ") and teams from the catalogue.
  - `expires_at` = max(release day, day of blocking) + 28 days.
  - A tick sends `SET_WATCHED` when "Stoppen als ik iets als gezien markeer" is on.
  - Titles that drop out of the set are removed.

## 8. What SpoilerGuard needs to build

1. `integration/IntegrationProvider.kt` with the four methods, the `call()` checks from section 4 and the `meta-data` version.
2. `integration/CallerAllowlist.kt` with Loregeek's certificate digests. Loregeek's release key does not exist yet; the debug digest is enough for sideloaded builds.
3. `KeywordGroup.source` and `locallyDisabled`, plus the merge rule in section 5.
4. A "Verbonden apps" section in Settings with the per-caller switch, and the "Beheerd door Loregeek" label in the title list and editor.
5. Unit tests:
   - mapping from `Bundle` to `KeywordGroup`;
   - the rule that a term off on either side stays off;
   - REMOVE keeps strict-locked titles;
   - unauthorized callers see no titles;
   - version handling.
