# Security review: recovery-id

Date: 2026-12-19 · Scope: uncommitted working tree against `HEAD` (813c295): `server/src/{config,http,hub,store}.ts`,
`shared/protocol.ts` (`canonicalKey`, `parseUserId`), `client/src/{home,main,recover,userid,i18n}.ts`,
`client/src/room/{keyscreen,narrator,qr,room}.ts`, `client/src/style.css`, `docker-compose.yml`,
`playwright.config.ts`, `vitest.config.ts`, the tests (`test/integration/server.test.ts`, `test/unit/userid.test.ts`,
`e2e/home-user-id.spec.ts`, `e2e/narrator-keys.spec.ts`, `e2e/recovery-key.spec.ts`). Inputs:
`.specs/prompts/recovery-id.md` (every Decision through step 5), ADRs 01.03–01.05, 02.01, 02.03–02.05, 03.03,
03.06, 04.01–04.02, `home-user-id.feature`, `recovery-key.feature`, `account-recovery.feature`,
`narrator-access-management.feature`, `.specs/diagrams/recovery-id.md`. Earlier findings: `.specs/debt/recovery-key.md`.

## Attack surface
- **Keys**: every new key (`addMember`, `replaceKey`) is `crypto.randomUUID()`. The server hashes
  `canonicalKey(token)` in `findMemberByToken` (used by `join` and `identify`), and `joined.token` returns the
  canonical form.
- **WebSocket**: no new message or field. `join.recover` and `identify` now come from the home User ID field, not
  from a URL.
- **URL**: the app no longer makes `/r/CODE#k=KEY`. An old link puts its key into the home field
  (`main.ts`), and the fragment is removed with `history.replaceState` before the home screen is drawn.
- **Home UI**: a new `#uid` input (`maxlength=100`, `autocomplete=off`, `spellcheck=false`, `autocapitalize=none`,
  `autocorrect=off`), prefilled from `rooms.get(code, role).token`. `joinPlan` (`client/src/userid.ts`) decides
  between `saved`, `new` (with `rooms.forgetKey` after a confirm), `invalid` and `recover`.
- **Key screen**: the ID as text (`.ks-id`, `user-select: all`), Copy (`navigator.clipboard.writeText`, or a text
  selection when not a secure context or refused), Close. Print, the print stylesheet, the key QR and Share are gone.
- **Config**: `ROOMS_PER_MINUTE` (default 10) replaces the fixed room-creation limit. `playwright.config.ts` sets
  it to 1000 for the UI test server only. `docker-compose.yml` was rewritten (see R1).
- **Local storage**: unchanged shape (`rooms[CODE:role]`). `profile.role` now follows the role of a recovered ID.

## Checked and found sound
- **Key generation**: `randomUUID()` gives 122 random bits from the CSPRNG. Only the SHA-256 is stored, and lookup
  goes through the `(room_code, token_hash)` index, so no plaintext is compared. The revoke throwaway hash still
  uses `randomBytes`, which is fine because nobody holds it.
- **Canonicalisation does not widen matches**: `canonicalKey` lowercases only a value that matches the hyphenated
  36-character UUID pattern. Legacy keys are 32 base64url characters and can never match it, so they are hashed
  as sent and stay case-sensitive (test: "an older key still works and stays case-sensitive"). Every stored UUID
  hash is of a lowercase UUID, so case is the only freedom added, which is the decision in ADR 01.04.
  `parseUserId` (client) trims, accepts a UUID in any case, adds hyphens to 32 hex digits, and passes a 32-character
  base64url key through unchanged. A legacy key that is entirely hex would be turned into a UUID and stop matching,
  but the odds are about (22/64)^32 ≈ 10⁻¹⁵, so that is not a real path. The server does not depend on
  `parseUserId`; it re-checks with `isToken` (1–100 chars).
- **`joined.token` is canonical**: a device that sent an upper-case UUID stores the lowercase form the server
  hashed, so the "new ID" screen and the single-use flag compare like with like. The creator exception (ADR 02.03)
  returns the canonical form of the key that was sent, and the client shows no new key screen (test at
  `server.test.ts:567-575`).
- **Single-use recovery**: unchanged on the server. `recover` is honoured only after the token and role checks pass.
  The client sets it only when the device did not hold exactly that key (`recover.ts`: `current?.token !== key`,
  both in canonical form). Typing the ID the device already holds is `saved` in `joinPlan` (canonical compare), so
  it is an ordinary join.
- **Rate limiting**: wrong keys on `join` and `identify` go through `tokenMiss` (failed-join limiter, 20 per 10
  minutes per IP), and "room not found" comes first. A working key skips `joins` and the failed-join block (S4, S6),
  so a valid ID is never blocked. A malformed ID never leaves the device (`invalid`). Note: since S6, a token
  join or `identify` is checked against the hash *before* the block, so a blocked IP can still test keys at the
  message budget (40 per second per connection, up to `MAX_CONNECTIONS_PER_IP` connections), not at "30 a minute"
  as ADR 01.04 and the prompt state. Even at a million IPs doing 800 tries a second each, 2¹²² keys take around
  10²⁰ years per room, so there is no path to harm. The ADR text is out of date (see Deviations).
- **Keys stay out of URLs, history, Referer, logs and the service worker**: the app builds no URL with a member key
  (`recoveryUrl` is removed and nothing else references `#k=`). For an old link, `history.replaceState` runs before
  `renderHome`, and the only network activity before that is the service-worker registration and the page's own
  load. Neither includes the fragment: browsers never send it, and `Request.url` in `sw.js` has no fragment. The
  shell is cached under `/`. `referrer-policy: no-referrer` is unchanged. The server logs nothing new. The only
  catch-alls (`message failed`, `request failed`) log the error, not the message. The ID is not in any error text.
- **XSS**: the home field value (`esc(uid)`, including the attacker-controllable `#k=` value from an old-style link)
  is escaped inside a double-quoted attribute, and `esc` covers `& < > "`. The key screen escapes the ID, the
  room code, the name, `issuedHint(name)`, `issuedTitle(name)` and `keyHolder(name)`. `joinNewAsk(name)` goes through
  `confirmDialog`, which escapes it. The Copy status uses `textContent`. No new `innerHTML` with unescaped data,
  and no new inline style or script, so the CSP is unchanged.
- **Crafted old-style link** (`/r/CODE#k=<someone's ID>`): it only fills the field. Nothing is sent until the user
  presses Join. Then `identify` and the switch dialog (with both names) guard a device that already holds a
  character of that role. Using the link moves the character away from its owner (single-use), so a prankster
  cannot use one to watch someone else's play. This is the S2 class, still covered by ADR 02.04.
- **New-character path**: `rooms.forgetKey` runs only after the user confirms the dialog that says the device
  forgets that ID. It is compare-and-delete on the held token and keeps the narrator invite key. Cancel restores the
  saved ID in the field (spec).
- **Other-role IDs**: they go through `identify` like any other key. The server's role wins, and the profile takes
  it. No local shortcut can join a role the key does not hold.
- **Narrator-issued ID**: `newKey` still goes only to the issuing narrator's connection. The screen shows it once,
  never saves it, and has no share sheet or link. Copy copies the ID alone.
- **Copy fallback**: off a secure context (plain http on a LAN) or when the clipboard is refused, Copy only selects
  the text. Nothing is written to storage or sent.
- **`ROOMS_PER_MINUTE`**: the default is still 10. It is raised only in `playwright.config.ts`'s `webServer.env`
  for the throwaway in-memory test server, and `vitest.config.ts` does not touch it. The production image
  (`Dockerfile`) does not set it. But `docker-compose.yml` sets 24 (R1).
- **Event batching**: no trace of the removed WebSocket event batching remains. The `hub.ts` diff contains only the
  `canonicalKey` import, its use for `joined.token` and a comment. Searching `server/`, `client/`, `shared/`, the
  tests, specs and README for batch, accumulate, flush or coalesce finds only SQL `COALESCE`. `send` and
  `broadcast` write each message directly, as before.
- **Tooling**: `npm run lint` is clean. The change adds no `eslint-disable`, `@ts-ignore` or `@ts-expect-error`.
- **Dependencies**: `npm audit --omit=dev`: 0 vulnerabilities. No package changes.

## Findings

### R1. `docker-compose.yml` now ships settings that break rate limits behind a proxy and turn off cleanup - Medium
- Where: `docker-compose.yml:9-20`. Before this change it was the Dokploy/proxy template: `127.0.0.1:3000`,
  `TRUST_PROXY: 1`, `INACTIVE_DAYS: 365`, `CLEANUP_INTERVAL_HOURS: 24`, `MAX_PLAYERS_PER_ROOM: 8`.
- Scenario:
  - **Behind Traefik/Dokploy** (the file's previous stated use, "or as a Dokploy Compose app"): with `TRUST_PROXY: 0`,
    every visitor has the proxy's address. `MAX_CONNECTIONS_PER_IP: 4` then means four joined connections for the
    whole site. After a fifth device has joined, every other new connection gets HTTP 429 (`dropOldestIdle` only
    frees connections that have not joined). A stranger who sends 20 wrong room codes blocks keyless joins and
    narrator invites for every table for 10 minutes (`failedJoins`). 30 keyless joins a minute and 24 room
    creations a minute are shared by everyone.
  - **Run directly** (port `3000:3000` on every interface, which is what this file now does): the server listens in
    plain HTTP on all host interfaces, bypassing any proxy on the host. User IDs and narrator invite keys travel in
    clear inside `ws://` frames, so anyone on the same Wi-Fi or network path can read them and take the character
    (ADR 01.05 assumed TLS). Even with a real client IP, `MAX_CONNECTIONS_PER_IP: 4` is below one table on a shared
    home or café NAT (8 players + 4 narrators), so the fifth device at the table is refused.
  - **Either way**: `CLEANUP_INTERVAL_HOURS: 0` disables the automatic cleanup. Rooms, names, sheets and roll
    history are kept forever, which contradicts the README ("the server already runs the cleanup once a day") and
    the 365-day retention. `ROOMS_PER_MINUTE: 24` contradicts the step 5 decision "Production keeps 10".
- Fix: restore the previous production values (`127.0.0.1:3000:3000`, `TRUST_PROXY: 1`, cleanup on, the default
  connection cap, no `ROOMS_PER_MINUTE` override). If a LAN or test setup is wanted, put it in a separate file (for
  example `docker-compose.local.yml`) that says it is plain HTTP and for local use only. Dropping the obsolete
  `version:` key also avoids the Compose warning.
- Status: Accepted 2026-12-19. The user confirmed the file is for local runs only; a header comment in
  `docker-compose.yml` says so and points public hosting to the Dockerfile image with production values.

## Earlier findings (from `recovery-key.md`), re-checked
- **S2** (someone else's key logs a device in silently): still fixed by single-use (ADR 02.04). Typed IDs and old
  links behave the same way.
- **S3** (keys in browser and scanner history): resolved for member keys. The app makes no key links any more.
  What is left: old printed QR codes and old `#k=` links that are already in global or synced browser history and
  scanner apps. They stay usable until the member's key changes. Narrator invite links (`#gm=`) keep the exposure
  (ADR 01.05). The remedy is unchanged: "New key".
- **S5** (no per-action limit on `renewKey` / `issueKey`): fixed 2026-12-20, 10 key changes per minute per member.
- **S6** leftover (holders of a working key, or keyless joins at 30 a minute, can fill the per-IP connection cap):
  unchanged. It gets worse with a low `MAX_CONNECTIONS_PER_IP` (R1).
- **S7** (copied creator key): still fixed. The creator's ID is not used up by a typed recovery either.
- **S9** (profile name renames a recovered character): still fixed. `saved` joins use the saved name, and recovery
  uses the name from `identity`.
- The minor gap from the earlier deviations (`recover.ts` did not set `profile.role` on a recovered narrator key) is
  fixed: `recover.ts` now saves the role from `identity`.

## Accepted risks
- **The User ID is visible**: it is shown in clear in the prefilled home field and on the key screen, so anyone who
  picks up the phone or looks over a shoulder at the table can read it (ADR 02.05, chosen by the user over a
  password field). The remedy is "New key". The keyboard may also learn what is typed into the field: there is no
  standard way to stop that without a password field.
- **"ID" can be read as shareable, like a username**: the risk is only reduced by the label hint and the
  "don't share" warning. A shared ID is used up on first use, which cuts the owner off visibly, except the
  creator's (ADR 02.03, 02.04).
- **Copy puts the ID on the system clipboard**, where other apps and clipboard history or sync can read it.
  Copy is a user action (ADR 03.06).
- **No paper backup**: the user writes the ID down by hand (ADR 03.06).
- **Old printouts and `#k=` links** in history stay usable until the key changes (S3, see above).
- **Single-use is enforced by honest clients**, and a lost `joined` reply leaves a dead ID (ADR 02.04, carried over
  from 02.02).
- **Confirming "new character" forgets the held ID before the join**: if the join then fails (room full, offline),
  that character is gone from this device unless the ID was written down. The dialog says so (step 3/4 decisions).
- **122-bit keys instead of 192**: out of reach under any realistic guessing rate (see "Rate limiting" above;
  ADR 01.04).
- All accepted risks in `.specs/debt/recovery-key.md` still hold, except where reworded here: "Anyone holding the
  paper" now means anyone holding the ID, and "Scanning a key while offline" became "try again when you are
  online", with the typed ID kept in the field.

## Deviations from ADRs and specs
- `docker-compose.yml` sets `ROOMS_PER_MINUTE: 24`. The prompt (step 5 decision) says production keeps 10. It also
  drops the proxy setup that the Dockerfile comment and README describe (R1).
- ADR 01.04 "Consequences" and the prompt's Security constraint say guessing is held to "30 tries a minute per IP".
  Since S6, a token join or `identify` is not counted against `joins`, and the hash is checked before the
  failed-join block. So the real ceiling is the per-connection message budget. This does not matter at 122 bits,
  but the ADR text should say "the message budget" or simply "out of reach".
- No other deviation found. The key format, canonical `joined.token`, removal of key links, `#k=` handling (the
  fragment is stripped, the field is filled, the selected role is kept), single use with the creator exception, the
  key screen with only Copy and Close, the narrator-issued ID shown once, the field attributes, prefill per code and
  role, the dialog before a new character, and the kept typed values after an error all match ADRs 01.04, 01.05,
  02.04, 02.05 and 03.06 and the feature files.

## Follow-up 2026-12-20: S5

Scope: `server/src/hub.ts` (`keyChanges`, the check before the `switch`, `close()`), the S5 test in
`test/integration/server.test.ts`, README "Security limits", the last scenario of `recovery-key.feature`.
`npm run lint` on the changed files: clean, no `eslint-disable` or `@ts-ignore` added. `npm audit --omit=dev`:
0 vulnerabilities, no package changes. The S5 test passes.

What was checked, and holds:
- **Bypass by reconnecting or opening more tabs**: no. The key is `me.id` (the member row), not the connection or
  the IP, so every tab and every reconnect of the same character shares one budget. `renewKey` keeps the member
  id, so a new key does not reset the count either.
- **Locking out another member**: no. `issueKey` and `revokeKey` count against the acting narrator, never the
  target. A narrator who re-keys a player 10 times uses up only the narrator's own budget; the player can still
  press "New key". (A narrator can still revoke a player again and again, but that is narrator power by design,
  ADR 03.01, not something the limit adds.)
- **Order relative to the role and target checks**: the limit is counted after the `kicked` check and before the
  role check. A player sending `issueKey` gets `forbidden` and burns only their own budget; a narrator sending
  a bad `memberId` burns only their own. The worst a member can do is lock themselves out of key changes for up
  to a minute.
- **Over the limit nothing changes**: the check returns before `replaceKey` / `revokeKey`, `dropMember` and
  `presence`, so no write and no broadcast happen.
- **Memory**: one entry per member that changed a key in the last minute, swept every window and capped at
  50,000 keys by `RateLimiter`. `close()` stops the sweeper.

Residual, no new finding:
- A member can get a fresh budget only by becoming a new member (join without a key, a new seat). That is held
  by the join limit (30 a minute per IP) and the room caps (8 players, 4 narrators), so one room tops out at
  about 120 key changes a minute in total, against the per-connection message budget before. That is the bound
  S5 asked for.
- If 50,000 distinct members changed keys within one minute, `RateLimiter` would refuse new keys (fails closed)
  until the sweep. Reaching that needs thousands of IPs; same behaviour as the join limiters.
- Test gap (not a security finding): the test proves the limit for `renewKey` on one connection, and checks "the
  last key still works" with a `roll` on the same connection rather than a rejoin with the last token. It does
  not cover a second tab sharing the budget, or that a narrator's `issueKey` leaves the player's own budget
  untouched. Worth adding if the limit is ever changed.

Deviations:
- ADR 03.03 (`renewKey` / `issueKey` / `revokeKey`) and `.specs/diagrams/recovery-key.md` (the `renewKey` row and
  the message tables) do not mention the new limit or the `rate_limited` reply. The README and the feature file do.
- The new scenario in `recovery-key.feature` covers only a player's "New key"; the narrator side (`issueKey`,
  `revokeKey` sharing the same 10) is in the README and S5 status but has no scenario.
- S5's original fix suggested "for example 5 per minute"; 10 was chosen and the reason (re-key a full table of 8)
  is written in the S5 status. Not a contradiction, noted for the record.
