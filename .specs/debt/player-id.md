# Security review: player-id

Date: 2026-12-20 · Scope: uncommitted working tree against `HEAD` (45da73e; the 3D dice commit itself is out of scope):
`server/src/{config,db,hub,store}.ts`, `shared/protocol.ts`, `client/src/{home,main,net,store,userid,i18n}.ts`,
`client/src/room/{room,index,keyscreen,narrator,player,view}.ts`, `client/src/style.css`, `playwright.config.ts`, README,
tests. Inputs: `.specs/prompts/player-id.md` (all Decisions), ADRs 01.05–01.08, 02.06–02.08, 03.04–03.09, 04.01–04.02,
05.01, the feature files, `.specs/diagrams/player-id.md`. Earlier findings: `recovery-key.md`, `recovery-id.md`.

Checked by reading, by the unit and integration suites (107 passing), and with throwaway scripts against the real
`Hub`, `Store` and WebSocket server (not kept). UI tests were not run in this review. `npm audit --omit=dev`: 0
vulnerabilities. `npm run lint`: clean, and no `eslint-disable` or `@ts-ignore` added.

**Result: 1 High (fix before release), 3 Medium, 4 Low.** Fixed on 2026-12-20 in the step 5 follow-up: P1, P2, P3.
The re-review at the end adds P9 (Medium, fixed) and P10 (Low, accepted).

## Attack surface
- **WebSocket**: `join.userId`, `join.adopt`, `changeId`, `restoreKey` are new; `renewKey` now acts on every room;
  `revokeKey` keeps the hash; `issueKey` is refused. New replies: `joined.created`, `access.joinedAt`, errors
  `access_revoked` and `id_changed`.
- **URL**: old `/r/CODE#k=KEY` links still fill the User ID field; "Join" now sends the key with `adopt`.
- **Database**: an index on `members.token_hash`. The same hash is now on every membership of a person.
- **Local storage**: `userid` (the ID in clear), `idchange` (the previous ID, short-lived), the ID copied as `token`
  in each room entry for one release.
- **Config**: `JOINS_PER_MINUTE`.

## Findings

### P1. Whoever stays connected with an old key when a room moves can take the person's User ID in every room - High
- Where: `server/src/hub.ts:504-508` (`adopt` moves the row but leaves the row's other connections open),
  `server/src/hub.ts:428-430` and `server/src/store.ts:149-165` (`changeId` acts on the hash the row has *now*, not on the
  key the connection joined with).
- Scenario: Mallory makes a room and a character, keeps that connection open, and sends Ana
  `https://<site>/r/CODE#k=<Mallory's own key>`. Ana presses "Join". Her device sends `token: <Mallory's key>, adopt:
  <Ana's User ID>`, so Mallory's row now has Ana's hash, and Mallory is still connected as that row. Mallory sends
  `changeId`. The server replaces Ana's ID in **all** her rooms and sends the new one to Mallory. Ana's devices are cut
  off everywhere. Mallory needs only a link and one press of "Join"; no secret of Ana's.
  Confirmed with a script: Mallory entered Ana's own room as its creator (who cannot be removed, ADR 04.02) and her
  other room as her character, and Ana's ID stopped working.
  - The same happens without a link to anyone who has a copy of an old per-room key and stays connected with it until
    the owner's room moves. One room's key becomes the key to all rooms.
  - It can also happen by accident: a tab of the previous build, still connected with the old key while another
    device moves the room, presses "New key" and logs that other device out of every room.
  - Until then the old connection also keeps reading and editing the character.
- Fix: after `adoptId`, disconnect every other connection of that member (`dropMember`, `key_invalid`), as `changeId`
  does. The current client already recovers from `key_invalid` by joining with the device's ID, so tabs of the same
  device come back by themselves. As a second guard, remember on the connection the hash it joined with and let
  `changeId` change only rows with that hash. Tests: a connection on the old key is closed when the room moves; a
  `changeId` from it changes nothing.
- Status: Fixed (2026-12-20, step 5 follow-up). A move closes the member's other connections with `key_invalid`, and
  `changeId`/`renewKey` answer `key_invalid` unless the connection joined with the member's current key. Both have an
  integration test.

### P2. One address can stall the server by changing an ID that is in hundreds of rooms - Medium
- Where: `server/src/hub.ts:428-437`, `server/src/hub.ts:73` (`keyChanges` counts per membership)
- Scenario: a script creates rooms (10 a minute is allowed) and joins each with one ID. After an hour the ID is in 600
  rooms. One `changeId` rewrites every row and runs the presence queries for every room, even empty ones, while
  nothing else runs. Measured on a development PC: about 25-40 ms at 600 rooms, 62 ms at 1,000, 716 ms at 14,400 (one day). The
  limit is per membership, so the script goes round its rooms: 600 rooms allow 6,000 changes a minute. At 20
  join-and-change pairs a second per connection, two or three connections are enough to keep the server busy, so
  every table lags or drops. (The per-change times are measured; the full attack is worked out from them, not run.)
  The user accepted that a person in many rooms can change more often (Q9), not this cost.
- Fix: also count `changeId` per IP (for example 10 a minute), and call `presence` only for rooms with an open connection.
- Status: Fixed (2026-12-20, step 5 follow-up). 10 changes a minute per IP, and `presence` skips rooms without
  connections; the ID still changes in every room in one transaction.

### P3. A device cannot forget its User ID - Medium
- Where: `client/src/home.ts:186-191` (✕ removes only the room entry), `client/src/store.ts` (`userId.clearIf` runs only after
  `id_changed`)
- Scenario: Ana's phone is flat, so she types her ID on a friend's phone. Afterwards she leaves the room and presses ✕
  on it in Recent rooms. The phone still holds her ID, shows it in clear in the home field and uses it for every
  room. Emptying the field does not remove it either (empty means "this device's ID"). The next person can open
  her other rooms with a room code, or press "Change my User ID" and lock her out. Before this feature ✕ removed the
  key. Today's ways out are clearing the browser's site data, or changing the ID from her own device.
- Fix: a "Forget this User ID" action by the home field, with a confirmation, that removes `userid`, `idchange`
  and the Recent rooms entries that use the ID.
- Status: Fixed (2026-12-20, step 5 follow-up, ADR 02.09). It also removes the narrator keys and sheet copies. A room
  tab left open plays on until it is closed, and writes sheet copies (never the ID) while it is edited.

### P4. Whoever changes a copied User ID first keeps it - Medium
- Where: `changeId` (ADR 03.07), with ADR 02.06 and ADR 04.02
- Scenario: someone reads Ana's ID over her shoulder (it is shown on the home screen), enters it, and presses "Change my
  User ID" before she does. She loses all her rooms at once and has no way to undo it. Narrators can only delete the
  character. If Ana created a room, the thief is now its protected creator: a script confirmed that she returns only
  as a new narrator, and only with a narrator key, and gets `forbidden` when she tries to remove the thief.
- Fix: none cheap. Options for later: let the previous ID undo a change for a short time, or hide the ID on the home
  screen until tapped.
- Status: Accepted (step 6, default). It follows from costs the user accepted on 2026-12-20 (a leaked ID opens all rooms;
  a lost ID cannot be rescued). Those named "Change my User ID" as the remedy, which holds only if the owner acts first.

### P5. A device that was offline during a change keeps using the old, possibly leaked ID - Low
- Where: `server/src/hub.ts:471-482` (an ID that was replaced looks the same as one never seen), `client/src/room/room.ts:289`
- Scenario: Ana's ID leaks and she changes it on her phone while her laptop is closed. `id_changed` reaches only open
  connections. Later the laptop joins with the old ID and becomes a new, empty character in each room it opens
  (confirmed with a script), taking a player slot each time. It says "Your character in this room was not found.",
  never that the ID was changed. If she carries on there, whoever has the leaked ID can enter those new characters.
- Fix: when the device's own ID is unknown in a room from Recent rooms, add to the notice: "If you changed your User ID on
  another device, type the new one." A stronger option is to keep the hashes of replaced IDs and answer `id_changed`.
- Status: Open

### P6. With browser storage blocked or full, every reconnect makes a new character - Low
- Where: `client/src/store.ts` (`userId.ensure`), `client/src/room/room.ts:133-142`
- Scenario: a browser that blocks site storage cannot save the ID, so `ensure` makes a different one on every call. Each
  network drop then adds an empty character, until the 8 player slots are used and others get "room full". The
  previous build kept the key in memory for the open tab. For the same reason a new ID from "Change my User ID", or a
  typed ID, is lost at the next reconnect. Found by reading the code, not reproduced in a browser.
- Fix: keep the device's ID in a module variable as well, and use it when storage cannot be read or written.
- Status: Open, smaller since the P3 fix: a tab without a stored ID reconnects with the ID it already plays with. Opening
  the room again after a reload still makes a new character.

### P7. A lost reply to "Change my User ID" loses the ID - Low
- Where: `server/src/hub.ts:428-430`, `client/src/room/room.ts:630-643`
- Scenario: the connection drops after the server saved the change but before `newKey` arrives. Nobody knows the new ID.
  The old one is unknown everywhere, so the device's rooms open as new characters. A creator's entry stays, cannot
  be removed, and nobody can use it.
- Fix, if it is ever repaid: the device makes the new ID, stores it as pending and sends it; the server refuses one that
  is already in use. After a reconnect the device tries both.
- Status: Accepted (user, step 4)

### P8. "New key" in a tab of the previous build can lose the ID for the rest of the device - Low
- Where: `renewKey` as an alias of `changeId`, `server/src/hub.ts:379-383`
- Scenario: an old tab plays with the device's ID and presses "New key". The new ID is saved only in that room's entry. The
  device's new tabs go home as "changed on another device", and opening that room again can move it back to an ID the
  other rooms no longer know. The old tab does show the new ID once, so a user who wrote it down can type it.
- Fix: none; it ends when the previous-build messages are removed in the next release (ADR 02.08).
- Status: Accepted (one-release edge, from step 4's diagram)

## Checked and found sound
- **ID strength and storage**: 122 random bits from `crypto.getRandomValues`, version and variant bits set. Only the
  SHA-256 is stored. A new membership takes only a lowercase UUID; `adopt` is checked the same way.
- **No list of rooms**: no message says which rooms an ID is in. `newKey` carries only the sender's own member id.
  A join tells about one room, whose code the sender must know.
- **Unknown IDs**: they pass the same checks as a join without a key (30 a minute per IP, the failed-join block, room
  exists, narrator key, room full). A bare `token`, `null` and an empty string never create a member. Guessing an ID
  is out of reach.
- **Roles**: a known ID always enters its stored role; `role` and `gmKey` are ignored then. A player's ID never becomes
  a narrator through a `#gm=` link. The client reopens once in the right role and cannot loop.
- **`changeId`**: one transaction and synchronous database calls, so no join can run in the middle. Revoked rows move and
  stay revoked. Connections in every room are told and closed. A join that arrives later with the old ID is unknown.
  Only the asking connection gets the new ID. P1 is the one case where that connection is not the owner.
- **`adopt`**: needs a working, not revoked key. If the ID is already in the room, nothing moves and there is no error.
  A lost reply repairs itself: the old key fails and the device's ID finds the character. `adopt` is not counted by
  `keyChanges` (25 of 25 moves in a row worked), but it writes one row and costs no more than an ordinary join.
- **Revoke and restore**: narrators only, players of their own room only, counted against the narrator's 10 a minute. The
  hash stays, so the revoked ID creates nothing. A revoked person can join with a new ID, as anyone with the code
  can (ADR 03.08).
- **Sheets**: `sheet` always writes the sender's own row; `join.sheet` is ignored; `roll` without a sheet is refused.
- **Client storage**: a typed ID replaces the device's only when it found a character; `clearIf`, `saveIfMine` and
  `forgetKey` compare before they write. The `idchange` marker counts for 30 seconds and holds only the old ID.
- **ID exposure**: never in a URL the app makes, a log, a Referer or an error text. `#k=` is removed from the address
  bar before the home screen is drawn. Copy happens only on a press.
- **XSS**: names, the ID, notices and the new texts go through `esc`; the rest is fixed text. The CSP is unchanged.
- **Limits in production**: `JOINS_PER_MINUTE` defaults to 30 and `MAX_CONNECTIONS_PER_IP` to 20; the Dockerfile sets
  neither. The value 1000 is only in `playwright.config.ts`, for its in-memory test server.

## Earlier findings, re-checked
- **S2** (a copied key plays unnoticed): back as an accepted risk (ADR 02.06), now for every room. Narrators still see
  the number of connections.
- **S3** (keys in browser and scanner history): only old `#k=` links are left, and they stop working once their room moves.
- **S4, S6**: hold. A known ID counts against neither join limiter. S6's connection-cap leftover is unchanged.
- **S5**: holds for one membership; P2 is the version across rooms.
- **S7** (copied creator key): back in the form of P4.
- **S8, S9**: hold. A return never renames.

## Accepted risks
Accepted by the user on 2026-12-20 unless noted:
- A leaked ID opens all the person's rooms; with P4, the first to change it keeps it.
- A lost ID with no device left cannot be rescued by a narrator.
- The ID is shown in clear in the home field on every visit and once after the first join.
- The same hash in every room lets a database reader link one person's rooms.
- Typing someone else's ID switches the device without a question, and the previous ID is gone unless written down (Q5,
  ADR 02.07). Someone could therefore talk a player into typing an ID they also hold, and share that player's rooms from
  then on. The hint says "Your User ID"; no more than that (step 6, default).
- A wrong typed ID, or a second device still on an old key, leaves an empty character that takes a slot until a
  narrator deletes it.
- The change limit is per membership (Q9); its server cost is P2.
- `access.keyCreatedAt` still reaches narrators for one release (ADR 02.08). The app does not show it, but a narrator of
  two rooms who reads the raw messages can match equal times and link two characters to one person. Remove it with
  `identify` (step 6, default).
- P7 and P8.

## Deviations from ADRs and specs
- **ADR 03.07** ("only the owner changes their User ID"): broken by P1 until its fix.
- **ADR 04.02** ("The room always stays recoverable by its creator"): no longer true when a copied creator ID is changed
  by someone else (P4). ADR 02.06 removed the creator exception without noting this.
- **`recovery-key.feature`**, "Other devices with the old User ID are sent to the home page", and the README sentence on it
  hold only for devices connected at that moment (P5).
- **`narrator-access-management.feature`**, "A change of User ID is not visible to narrators", holds on screen but not in
  the raw `access` message until `keyCreatedAt` is removed; ADR 02.08 allows this.

## Re-review of the P1-P3 fixes (2026-12-20)
Scope: `server/src/hub.ts`, `store.ts` (`hasKey`), client `store.ts`, `home.ts`, `room/room.ts` and the new tests. Checked by
reading and with throwaway integration and browser scripts (not kept).

**Result: P1, P2 and P3 hold. 1 new Medium (P9, older than the fixes), 1 new Low (P10).**

- **P1 holds.** In 60 rounds with two connections on the old key sending `changeId`, `renewKey` and a new join before,
  between and after the move, the victim's ID never changed: either the move came first and the others were cut off,
  or the change came first and the link's key failed. Each message is handled whole, so nothing can run between the
  move and the disconnect. `adoptId` and `changeId` are the only writers of the key, and both close the member's other
  connections. A connection that kept its old key because the device ID was already in the room changes only its own
  row. Revoked keys can neither move nor be moved, and a change keeps them revoked.
- **Tabs of the same device** come back with the device's ID as the same character. A tab of the previous build goes
  home with "key no longer valid" and must be reloaded (one release).
- **P2 holds.** A change of an ID in 14,401 rooms took 47 ms (716 ms at 14,400 before), at most 10 a minute per IP. Cost:
  someone on the same Wi-Fi can use up those 10 and delay another person's change while they keep it up. Accepted
  (step 6, default): the limit is what protects the server.
- **P3 holds.** Nothing of the ID is left in storage. While other tabs stay open: a second home tab still shows the
  forgotten ID until it is reloaded, and once the device has made a new ID, an open room tab that reconnects joins as a
  new, empty character with that new ID. Accepted (step 6, default): close the other tabs on a borrowed device.

### P9. A mistyped User ID replaces the device's real one after any reconnect - Medium
- Where: `client/src/room/room.ts:207-211`
- Scenario: Ana mistypes one character of a User ID. The room makes a new character, says it was not found and offers "Use
  my previous ID". Her phone sleeps or she switches app to look the ID up, and the connection drops. The tab joins again
  with the mistyped ID, which now has the character made a moment ago, so the server answers `created: false` and the
  tab saves the mistyped ID as the device's. Her real ID is gone from the device, Recent rooms copies included, and
  "Use my previous ID" does nothing useful. Unless she wrote it down, she loses all her rooms. Confirmed in a browser.
- Fix: take the typed ID only when it finds a character this tab did not just make: skip the save when `state.me` is
  already that member. Test: wrong ID, drop the socket, the device ID is unchanged and "Use my previous ID" works.
- Status: Fixed 2026-12-20. A rejoin that finds the character this tab already plays no longer saves the typed ID
  (`client/src/room/room.ts`, `onJoined`). Covered in `e2e/player-id.spec.ts` with a dropped socket.

### P10. The sender of an old link chooses which character you become - Low
- Where: `joinWithToken` with `adopt` (ADR 01.08)
- Scenario: Mallory sends her own `#k=` link for a room Ana has not joined yet. Ana becomes Mallory's character there, with
  its name, sheet and past rolls, and her ID is taken in that room. With a narrator key she becomes that narrator, and
  the creator if Mallory was (confirmed). A player character can be deleted and made again. A narrator place cannot be
  left, so with that ID Ana cannot be a player there. Her other rooms and characters are not touched, and if her ID is
  already in the room nothing moves.
- Fix: none; the link always meant "enter as this character", and the app no longer makes such links.
- Status: Accepted (step 6, default)

### Deviations found
- **ADR 02.07** and `account-recovery.feature` (a typed ID that finds no character leaves the device's ID as it was):
  was broken by P9; holds again since the fix.
