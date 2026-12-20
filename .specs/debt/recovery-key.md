# Security review: recovery-key

Date: 2026-12-19 · Scope: uncommitted working tree: `server/src/{db,hub,store}.ts`, `shared/protocol.ts`,
`client/src/{main,net,store,recover,dialog,home,i18n}.ts`, `client/src/room/{room,narrator,view,qr,index,keyscreen}.ts`,
`client/src/style.css` (print rules), `test/server.test.ts`. Inputs: `.specs/prompts/recovery-key.md`, ADRs 01.01–03.05,
`recovery-key.feature`, `account-recovery.feature`, `narrator-access-management.feature`, `.specs/diagrams/recovery-key.md`.
Not in scope: the home page's round buttons and app-QR overlay.

**Second review (2026-12-19, after the amendment).** Scope: the same uncommitted working tree, now also
`server/src/db.ts` (`rooms.creator_member_id`), `client/src/room/{player,view}.ts`, `client/src/store.ts`
(`saveIfMine`, per-character sheet copies), ADRs 02.02–02.03 and 04.01–04.02. Checked: single-use recovery (`join.recover`), the room
creator, the S4 order (`Hub.tokenMiss`), the S1 client fixes, `AccessInfo.connections`, the new i18n strings and
key screen lines. Verified with the test suite (57 passing) and a throwaway script against the real `Hub` (not
kept). `npm audit`: 0 vulnerabilities, no package changes.

## Attack surface
- WebSocket messages: new `identify`, `renewKey`, `issueKey`, `revokeKey`. `join` changed (a stale token now gets
  `key_invalid` and no member is created). `kick` can now target other narrators. New server messages:
  `identity`, `newKey`, `access`, and the error `key_invalid`.
- URL: `/r/CODE#k=KEY` (the key is in the fragment only), read and removed in `client/src/main.ts`.
- Database: `members.key_created_at`, `members.revoked_at` (additive migration). `token_hash` is now replaced
  on renew, issue and revoke.
- Local storage: `rooms[CODE:role]` gains `memberId` and `keyCreatedAt`. New `forgetKey` (compare-and-delete) and
  `localSheet.clear`.
- UI that uses `innerHTML`: key screen, confirm dialog, member card details (`memberInfo`), home notice.
  Print stylesheet.
- Amendment: `join.recover` (single-use recovery), `Member.creator`, `rooms.creator_member_id` (migration fills in
  the oldest narrator), `kick` refuses the creator and rotates the invite key when a narrator is removed,
  `AccessInfo.connections`, `Hub.tokenMiss`. Client side: `rooms.saveIfMine`, per-character sheet copies
  `sheet:CODE:MEMBERID` with migration of `sheet:CODE`, view messages held until `joined`, and stale tabs that
  follow the saved character.

## Checked and found sound
- **Key strength and storage**: 24 bytes from `randomBytes` (base64url). Only the SHA-256 is stored. Lookup goes
  through the hash index (`room_code, token_hash`), so there is no plaintext comparison to time. Revoke overwrites
  the hash with the hash of random bytes nobody holds **and** sets `revoked_at`. `findMemberByToken` adds
  `revoked_at IS NULL`. Renew and issue write a fresh hash and clear `revoked_at`
  (`server/src/store.ts:48-109`).
- **Input**: `isToken` (string, 1-100 chars) runs before hashing on `identify` and `join`. Room codes are
  normalised and checked. `memberId` is only used as a bound SQL parameter. `maxPayload` of 16 KiB and the
  per-connection message budget still apply. All SQL uses parameters.
- **Authorization**: `issueKey` and `revokeKey` require `role === 'gm'`. `playerOfRoom` requires the target to be
  a player in the narrator's own room, so they can never target narrators, the narrator themself, or other rooms.
  `kick` requires gm, the same room and `target.id !== me.id`. `renewKey` only acts on `me.id`. Tests cover each
  of these refusals (`test/server.test.ts:375`).
- **Delivery**: `newKey` goes only to the requesting connection `c` (`hub.ts:201`, `hub.ts:211`). `access` is
  broadcast only to connections with `member.role === 'gm'` and lists player characters only (`hub.ts:104-112`).
  `identity` goes only to the connection that asked, and only for a valid key.
- **identify as an oracle**: it shows nothing a `join` with the same key would not show (role, name, member id
  only for a valid key). Room existence was already visible through `join`. It counts against `joins`
  (30/min/IP), and every miss counts against `failedJoins` (20 per 10 min per IP). With a 192-bit key, guessing
  is not possible.
- **Revocation takes effect at once**: `dropMember` sends `key_invalid`, detaches and closes every connection of
  the member. Detached connections get `not_joined` for any later message. Reconnects with the old key fail.
- **Keys out of requests, logs and Referer**: the key is only in the fragment, which browsers never send in
  requests, Referer or service-worker fetches. `referrer-policy: no-referrer` is set anyway. `main.ts:41` calls
  `history.replaceState` before any network call. No new path logs anything. The only catch-all,
  `console.error('message failed', e)`, logs the error, not the message.
- **XSS**: every dynamic value goes through `esc` before `innerHTML`: names, i18n templates that contain names
  (`issuedTitle`, `issuedHint`, `keyHolder`, `switchAsk`), dates, the notice text, and the `aria-label` in `qrSvg`.
  The rest is fixed i18n text and numbers. `memberInfo` escapes each part before joining with `<br>`.
- **CSP**: unchanged and still strict. There are no new inline styles or scripts. Print uses `@media print` with
  `body.print-key`, and the QR is the existing path-only SVG.
- **Compare-and-delete**: `rooms.forgetKey` deletes only if the stored token is the one this tab sent. If the
  `newKey` arrives after another tab already deleted the entry, it is saved again from `savedEntry()`.
- **Migration**: two `ADD COLUMN` statements and one `UPDATE`, each guarded by `PRAGMA table_info`, with no
  rebuild and no foreign-key risk. If the process dies between the `ADD` and the `UPDATE`, `key_created_at` stays
  NULL, and reads fall back to `COALESCE(key_created_at, created_at)`. Rollback is safe (ADR 03.01).
- **Dependencies**: `npm audit` reports 0 vulnerabilities. No package changes.

## Checked in the second review and found sound
- **Recovery join (`join.recover`)**: honoured only for `recover === true` and only after the token and role
  checks pass, so a wrong key changes nothing. `join` detaches the connection first (`hub.ts:241`), so
  `dropMember` never closes the connection that is recovering, even if a client re-joins on the same socket.
  The new token goes only to that connection, in `joined`. The old holders get `key_invalid` and are closed.
  Recovery joins count against `joins` (30/min/IP) like any join. A hand-made client can skip the flag (ADR 02.02,
  accepted).
- **Creator**: `claimCreator` runs only after `addMember(..., 'gm')` on the no-key path, which needs the narrator
  key, and only matches while `creator_member_id IS NULL`. The id stays set after the entry is deleted, so the
  role is never handed on (probe: creator id still set after the entry was gone). `kick` refuses the creator for
  everyone, and self-kick is refused. `issueKey` and `revokeKey` cannot target narrators (`playerOfRoom`), so
  nobody can re-key or lock the creator out through the server. The migration is guarded by `PRAGMA table_info`
  and is a single `UPDATE` with a bound-free subquery. `creator: true` in `presence` tells players which narrator
  created the room, which is harmless.
- **Invite key rotation on narrator removal**: `rotateGmKey` runs after a narrator is removed, and its result is
  thrown away, so earlier `#gm=` links stop working. A hostile narrator's spare narrator entries (joined twice
  before removal) stay visible in the member list and each one rotates the key again when removed.
- **S4 order (`tokenMiss`)**: a wrong key, on `join` or `identify`, gets `rate_limited` once blocked, whether or
  not the room exists. Before the block it gets `key_invalid` or `room_not_found`, which is the same room-code
  oracle the keyless `join` already gives, under the same 20-per-10-minutes failed-join budget. Joins without a
  key check the block before the room. So room-code probing is not reopened. A blocked IP can still try keys at
  30/min (the `joins` limit), but at 192 bits guessing stays out of reach. Only keys of 24 random bytes have ever
  been issued.
- **S1 client fixes**: `forgetKey` deletes only when the saved token is the one this tab sent (`kicked`,
  `key_invalid`, "Leave and delete"). `saveIfMine` will not overwrite a different character that another tab
  saved. Sheet copies are keyed `sheet:CODE:MEMBERID`. `clearAll` matches `sheet:CODE:` with the colon, so a
  6-character code never matches an 8-character one. The legacy `sheet:CODE` copy moves only when the same token
  first learns its member id. `ctx.send` is a no-op until `joined`, so a queued edit cannot reach a character the
  server answered as after a reconnect. A stale tab follows the saved key and name. `room_not_found` still forgets
  unconditionally, which is right because the room is gone.
- **`AccessInfo.connections`**: sent only in `access`, which goes only to narrator connections. It is a count, with
  no IPs or device details.
- **Escaping**: `keyRecovered`, `issuedOnce`, `connectionsOnline`, `keyCreated` and `lastOnline` go through `esc`,
  and `switchAsk` is escaped inside `confirmDialog`. The `recoveryUrl` token is `encodeURIComponent`ed. The CSP is
  unchanged.

## Findings

### S1. `kicked` deletes whatever key the device now holds for that room and role - Low
- Where: `client/src/room/room.ts:94` (`rooms.forget`). The same per-room data is used by `client/src/room/player.ts:21-24`.
- Scenario: tab A is in room ABCD2345 as Bruno. In tab B the user opens Ana's recovery link and presses
  "Switch", so the device's player key is now Ana's. Tab A stays connected as Bruno. A narrator deletes Bruno.
  Tab A gets `kicked` and runs `rooms.forget`, which removes Ana's key and `sheet:ABCD2345` without checking. The
  device loses Ana's key, and only a printout or a narrator-issued key brings her back. A similar case: tab A
  edits Bruno while offline. That leaves a dirty `sheet:CODE`, and tab B (Ana) then pushes it as Ana's sheet when
  it joins (`player.ts:23`), overwriting Ana's sheet with Bruno's. Both cases need two tabs on one device, so the
  harm is integrity and availability for that user only.
- Fix: in `kicked`, forget only if the stored token is still `this.sentToken` (reuse `forgetKey`, plus
  `narratorKeys.forget` for gm). Optionally store `memberId` with the local sheet copy, and push a dirty copy only
  when it belongs to `m.you.id`.
- Status: Fixed (2026-12-19, amendment): `kicked`, `key_invalid` and "Leave and delete" forget the saved key only if it is still the one the tab joined with (`rooms.forgetKey`); the joined entry is saved compare-and-set (`rooms.saveIfMine`); an open tab follows the saved character on reconnect with the stored name; local sheet copies are per character (`sheet:CODE:MEMBERID`), and view messages wait until the server confirms the join, so unsent edits only go to their own character. Checked by hand (two tabs).

### S2. A recovery link silently logs a device into someone else's character - Low
- Where: `client/src/recover.ts:28-38`
- Scenario: a prankster at the table hands a player their own recovery QR, or swaps a printout, for a character
  they control. If the victim's device has no player in that room, it joins as the prankster's character with no
  question asked. The prankster keeps the same key, so they see everything the victim types into that sheet and
  can act as them. If the device already holds a character, the "switch" dialog shows both names, and the victim
  can cancel.
- Fix: none required. This follows from "anyone holding the key is that member". Optionally, show the character
  name ("Open the room as Ana?") before the first join from a recovery link even when no other character is held.
- Status: Fixed (2026-12-19, amendment): recovery links are single-use (ADR 02.02, `join.recover`); using one moves the character to the new device with a new key, and the old holder's connections get `key_invalid`. Tests: `single-use recovery links`.

### S3. A recovery link can stay in browser history and scanner history - Low
- Where: `client/src/main.ts:36-45` (the design in ADR 01.01)
- Scenario: `replaceState` removes `#k=` from the address bar and the back/forward list. But the visited URL,
  including the fragment, can still be recorded by the browser's global history (and Chrome or Safari history
  sync to the user's other devices or account) and by the camera or QR-scanner app's scan history. Someone who
  later uses that phone or account can open the link and take the character until the key is renewed. The
  `#gm=` narrator link already has the same exposure.
- Fix: none in code. The in-app scan follow-up (`recovery-key-scan`) avoids the browser for installed apps.
  "New key" is the remedy after a device is lost or shared. Optionally, mention it in the README.
- Status: Accepted (2026-12-19, user): inherent to QR links; "New key" is the remedy, and single-use links (S2) shorten the window.

### S4. A player on the table's shared IP can lock everyone out of joining - Low (pre-existing, broadened)
- Where: `server/src/hub.ts:241`, `server/src/hub.ts:279`
- Scenario: players at one table usually share a public IP (home or café Wi-Fi, carrier NAT). One person sends
  20 `identify` messages with made-up keys (or, as before, wrong room codes). `failedJoins.blocked` then refuses
  every `join` and `identify` from that IP for 10 minutes, including reconnects with valid keys after a network
  blip and every recovery. `key_invalid` is one more cheap trigger, but `room_not_found` already allowed this.
- Fix: do not apply `failedJoins.blocked` to a `join` whose token is valid (check the key first, and count only
  misses). Or key the failed-join limiter on IP + room code, so guessing one room does not block others.
- Status: Partly fixed (2026-12-19, amendment; re-checked in the second review): `Hub.tokenMiss` checks the
  failed-join block only after a key failed, and joins without a key keep the block before the room check. Tests:
  `a real key from a blocked network (S4)`, "wrong keys count as failed joins". The failed-join path is closed,
  but the same lockout is still possible through the `joins` limit and the per-IP connection cap. See S6.

### S5. No per-action limit on `renewKey` / `issueKey` - Low
- Where: `server/src/hub.ts:199-216`
- Scenario: a hostile player sends `renewKey` up to the message budget (40/s). Each one writes to the database
  and triggers `presence` to the whole room plus `access` (a query and a broadcast) to narrators. On slow phones
  the queue can pass `MAX_BUFFERED` (1 MiB), so their connections drop and reconnect. Sheet-update floods to
  narrators were already possible, but this one also reaches players.
- Fix: rate-limit key changes per member (for example 5 per minute), or skip the `presence` broadcast on
  `renewKey` when the member has no other connections, and send only `access` to narrators.
- Status: Fixed 2026-12-20. `renewKey`, `issueKey` and `revokeKey` share a limit of 10 per minute per acting
  member (`hub.ts`, `keyChanges`); over it the sender gets `rate_limited` and nothing changes. 10 still lets a
  narrator re-key a full table (8 players) in one minute.

### S6. The table's shared IP can still be locked out through the join rate and the connection cap - Low (pre-existing; what S4 left)
- Where: `server/src/hub.ts:246` (`joins.hit` before any key check), `server/src/hub.ts:51` (`maxConnectionsPerIp`, 20)
- Scenario: one person on the table's Wi-Fi sends 30 well-formed `join` or `identify` messages a minute, to any
  room and with any key. `joins` (30 per minute per IP) then refuses every `join` and `identify` from that IP,
  including reconnects with valid keys and recoveries, and they can keep that up indefinitely. Probe: after 40
  wrong-key joins, Ana's real key got `rate_limited`, and so did a narrator's join to a different room. They can
  also just open 20 WebSockets, after which every new connection from the IP gets HTTP 429. The client stays on
  the room screen, not joined, until it reconnects. The harm is availability for one table.
- Fix: let a join with a valid key skip `joins` (count it only after `findMemberByToken` misses, as `tokenMiss`
  does), or give `joins` a much higher limit for token joins. Count keyless and wrong-key joins against IP +
  room code. The connection cap is a trade-off against socket floods: consider raising it, or counting only
  connections that have not joined.
- Status: Fixed (2026-12-19): a join or `identify` with a working key no longer counts against `joins`; keyless joins
  still do, and wrong keys still meet the failed-join block. The connection cap is checked at the socket upgrade,
  before any key is known, so it is kept: at the cap, the IP's oldest connection that has not joined is closed to make
  room, and only if every connection of the IP has joined is the new one refused with 429. Left: someone who holds a
  working key (or joins without a key, 30 a minute) can still fill the 20 slots with joined connections.

### S7. A copied creator key takes the room for good, and the real creator has no way back - Medium
- Where: `server/src/hub.ts:254-259` (recovery replaces the key), `server/src/hub.ts:195` (the creator cannot be
  removed), ADR 02.02 and ADR 04.02 together
- Scenario: someone at the table photographs the creator's printed QR, or finds the recovery link in a shared
  tablet's browser history (S3). Later they open it. The join carries `recover: true`, so the server gives them a
  new key and sends `key_invalid` to the creator's devices. The creator's printout is now dead too, and narrators
  cannot be re-keyed by anyone. The intruder now holds the creator entry, which no one can remove (ADR 04.02). They
  can remove every other narrator, which rotates the invite key, and press "Narrator invite" so only they hold
  it. That is the takeover ADR 04.02 was meant to prevent, and it now has no remedy except the server operator.
  Before the amendment the creator kept the key too and could press "New key" to cut the intruder off. For a
  non-creator narrator the same theft is recoverable, because the creator can remove the intruder's entry. For a
  player, a narrator can issue a new key.
- Fix (pick one): (a) when a narrator key is recovered while that narrator has an open connection, refuse it or
  ask that connection to confirm; (b) do not apply single-use to the creator (old behaviour: the creator can
  "New key" the intruder out); (c) let the creator mark one other narrator as able to re-key the creator, or let
  a creator entry that lost its key be removed after N days offline (ADR 04.02 rejected the timer); (d) at least
  tell every narrator "The creator's key was used on a new device" so the theft is visible.
- Status: Fixed (2026-12-19): a `recover` join with the creator's key is an ordinary join (ADR 02.03); the
  client shows no new key screen when `joined` returns the key it sent.

### S8. A narrator can delete their own entry with `leave{deleteSheet:true}`, and the creator then loses the protection for good - Low (pre-existing)
- Where: `server/src/hub.ts:179-188`
- Scenario: `leave` with `deleteSheet: true` removes the sender's member row for any role. `kick` refuses
  self-removal and the UI has no "Leave and delete" for narrators, but a modified client (or a later UI change
  that reuses `leaveItems`) can still send it. If the creator does this, `creator_member_id` keeps pointing at the
  deleted id (probe: the id stays, 0 members), so no narrator in the room is protected any more. A later hostile
  narrator can take the room over, which ADR 04.02 rejected. It also skips the invite key rotation that narrator
  removal now does, and broadcasts `sheetRemoved` with a narrator id. Only the narrator themself can trigger it,
  so the harm is self-inflicted or comes from a bug.
- Fix: on the server, ignore `deleteSheet` for `role === 'gm'` (treat it as a plain leave), or at least for the
  creator.
- Status: Fixed (2026-12-19): `leave {deleteSheet}` from a narrator is a plain leave.

### S9. "Recent rooms" and "Join" send the device's profile name and rename a recovered character - Low (pre-existing, broadened)
- Where: `client/src/home.ts:104-105` (`enter(e.code, e.role, p.name.trim() || e.name)`), `server/src/hub.ts:260`
  (a token join renames the member)
- Scenario: a shared family tablet has the profile name "Bruno". Ana opens her recovery link on it, which is fine
  because `recover.ts` joins with the name from `identity`. Next time she taps the room under "Recent rooms", and
  the join sends "Bruno", so the server renames Ana to "Bruno" for the whole room, and the saved entry follows.
  The same happens with the code box and "Join". Before recovery keys, a device only ever held the character it
  had named itself. Now it can hold a character it did not name. The harm is integrity only (a confusing name,
  rolls labelled "Bruno"), with no access gained.
- Fix: when the device holds a saved key for that room and role, join with the saved name (`e.name`) and rename
  only through an explicit rename. Or send no name on token joins and let the server keep the stored one.
- Status: Fixed (2026-12-19): "Recent rooms" and the code box join with the saved character's name when the device
  holds a key for that room and role; the name field is used only for a new character.

## Accepted risks
- **Narrators can remove other narrators, including the room's creator** (accepted by the user, 2026-12-19,
  step 2). Combined with `gmInvite`, a hostile narrator can remove everyone else and rotate the narrator key, so
  no one else can come back, which takes over the room for good. Accepted because narrators are trusted.
  Self-removal is refused on the server.
- **A lost `newKey` reply can lock that device out** (accepted by the user, step 2). Players can get a new key
  from a narrator; narrators have no way back.
- **Narrators can take over any player character**: `issueKey` gives the narrator a working key for that
  player. Intended (prompt, behaviour 16): narrators manage players' access.
- **An issued key passes through the narrator's share sheet or clipboard** (impact analysis, accepted by design).
- **A narrator who loses their only key returns as a new narrator; the old entry stays** (accepted, step 1).
- **Two narrators pressing "New key" together: the last one wins** (ADR 03.03).
- **Revoked players still count against the player limit until deleted** (ADR 03.01).
- **Anyone holding the paper holds the character** (ADR 01.01). The key screen and printout say so.
- **Scanning a key while offline loses it; the user scans again** (accepted, step 4).
- **Recovery links can stay in browser and scanner history** (S3, accepted by the user, 2026-12-19).
- **Single-use is enforced by honest clients only**: a hand-made client can join without `recover` and keep the
  key working (ADR 02.02, accepted by the user).
- **A lost `joined` reply after a recovery leaves the device and the printout with a dead key**: players get a
  new key from a narrator, narrators have no way back (ADR 02.02, accepted by the user, 2026-12-19).
- **A lost creator entry can never be removed and keeps a narrator slot until the room expires** (ADR 04.02
  addendum, accepted by the user).
- **Removing a narrator rotates the invite key**: the remover needs a new invite link, and a creator who plays as
  a player loses their saved narrator key (accepted as is, 2026-12-19).
- **Saved sheet copies of characters this device no longer plays stay on the device** (kept on purpose,
  2026-12-19). They hold only game data, and "Forget" on the home screen clears them.
- **While the creator is away, a hostile narrator can still delete player characters and remove other
  narrators** (ADR 04.02, accepted). The room stays recoverable, not undamaged.

## Decisions after review (2026-12-19)
- Room takeover by a hostile narrator: not accepted. The room's creator can no longer be removed by other
  narrators (ADR 04.02). Second review: implemented and tested, but see S7 (a copied creator key) and S8 (the
  creator deleting their own entry).
- S2: recovery links became single-use (ADR 02.02). S1 and S4: fixed in this feature. S5: kept as debt.

## Deviations from ADRs and specs
- Second review: `narrator-access-management.feature` "A narrator cannot remove themselves" holds for `kick` and
  the UI, but the server still lets a narrator delete their own entry through `leave{deleteSheet:true}` (S8).
  Fixed afterwards.
- Second review: `account-recovery.feature` "A real key still works from a network blocked for wrong keys" holds
  for the failed-join block, but not for the `joins` rate limit, which still refuses valid keys (S6). Fixed
  afterwards; the connection cap is kept (see S6).
- Second review: no other deviation from ADRs 02.02–02.03 and 04.01–04.02 found. The flag is sent only when the device did not hold
  exactly that key, the key is replaced after the token check, other connections get `key_invalid`, `joined`
  carries the new key, `creator` is sent in members, the creator cannot be kicked, and the invite key rotates
  when a narrator is removed.
- First review: none of security relevance. Minor UX gap (still present in the second review), not a security issue: when `recover.ts` gets `key_invalid` it does
  not set `profile.role`, while `room.ts` does. So after a scanned narrator key fails, "Join as a new character"
  joins with whatever role the profile last had. The server still requires the narrator key for a new narrator,
  so nothing is bypassed.
