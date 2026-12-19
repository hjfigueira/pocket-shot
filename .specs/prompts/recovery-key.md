# Recovery key

## Goal
Every member of a room (player character or narrator) gets one secret key that brings them back into the
room as themselves. After first joining, they see the key as a printable QR code. If they lose the device
or clear its data, scanning the printout returns them to their character and sheet. If a key leaks or is
lost, the member can make a new key themselves, and a narrator can revoke a player's access, give a player
a new key or delete the player's character. Today a lost device means starting over as a new character,
and a narrator can only "kick", which deletes the character.

## Scope
- In:
  - One key per member, players and narrators. The key is the token the device already keeps.
  - A "Your recovery key" screen: QR code, room code, name, date, warning. Printable and can be closed.
  - A recovery link `/r/CODE#k=KEY` that joins the room directly as that member.
  - Menu items for every member: "Recovery key" (show it again) and "New key" (replace it).
  - Narrator tools for player characters: "Revoke access", "New key", "Delete character" (replaces "kick").
  - Access details for narrators: when the key was created, when it was last used, how many devices are online.
  - Rate limiting on wrong keys.
- Out:
  - Room lock or join approval. Anyone with the room code can still join as a new character.
  - More than one key per member, or separate printed and device keys.
  - Narrators managing other narrators' keys.
  - Accounts, e-mail, passwords, or recovery across rooms.
  - Showing a narrator-issued key a second time.

## Behaviour
1. Each member has exactly one valid key at a time. The server stores only a hash of it.
2. After a member's **first** join (new player, room creator, narrator joining by narrator link), the
   "Your recovery key" screen opens once. It shows the QR code, room code, name, date and the warning
   "Don't share this QR code. This is your recovery key: print it and keep it safe."
   (PT: "Não compartilhe este QR code. Esta é sua chave de recuperação: imprima e guarde em um lugar seguro.")
   Below it, smaller: "Anyone holding this key can enter the room as <name>." Closing it enters the room. It does not open by
   itself again on that device.
3. The QR code encodes `<origin>/r/<CODE>#k=<KEY>`. The key is only in the fragment and never reaches the
   server in an HTTP request.
4. "Print" prints only the QR code, room code, name, date and warning, with no app controls.
5. Opening a recovery link:
   1. joins room `<CODE>` as the member the key belongs to, with that member's role and name from the server;
   2. stores the key on the device as the device's key for that room and role;
   3. removes the fragment from the address bar.
6. If the device already holds a **different** member of the same role in that room, it first asks whether to
   switch. "Switch" replaces the stored key, and the other member stays in the room. "Cancel" keeps the current
   member. This only applies within one role: a device can hold a player key and a narrator key for the same
   room at once.
7. One key works on several devices at once. Edits sync between them as today.
8. "Recovery key" in the menu shows the same screen again with the key the device holds.
9. "New key" in the menu warns that the old key stops working everywhere, then asks for confirmation. After
   that, the server replaces the key. This device stays in the room with the new key and shows the recovery
   key screen. Every other device using the old key leaves the room with the "key no longer valid" message.
10. A key that is unknown, replaced, revoked or belongs to a deleted character, whether scanned or saved on the
    device, gives the same text to everyone: "This key is no longer valid." with a "Join as a new character"
    button. No new character is created without that button. The device forgets that key.
11. If the room no longer exists, the device shows "room not found", as today.
12. Each wrong key counts as a failed join for the existing per-IP limiter. Too many failed joins are refused
    for a while.
13. Recovering an existing member never counts against the room's player or narrator limit.
14. Narrators see each player character's key creation time, last use and number of online devices. Players
    never see this.
15. "Revoke access" for a player character, after confirmation: invalidates the key, disconnects every device
    using it with the "no longer valid" message, and keeps the character and sheet. The character is listed
    as "no access" for every narrator.
16. "New key" for a player character, after confirmation: replaces the key, disconnects every device using
    the old one, and shows the new key to that narrator only, once, as a QR code and link that can be shown,
    shared or printed. It works after a revoke too. After it is closed, it cannot be shown again. A further
    "New key" replaces it.
17. "Delete character" (was "kick"), after confirmation: removes the character and sheet. Devices using it
    leave the room, and its key stops working.
18. Nothing changes until the narrator confirms. Players have no access-management actions. For other
    narrators, a narrator has only "Remove narrator" (never for themselves), which deletes that narrator entry;
    keys of other narrators cannot be revoked or renewed.
19. Every narrator in the room sees access changes live.
20. Members who joined before this feature are not shown the key screen; they find it under "Recovery key" in
    the menu.
21. The printout says to scan it with the phone's camera.
22. All new text exists in PT and EN, and the screens work on small phones.

## Constraints
- Security: keys are 24 random bytes (base64url), as today. Only SHA-256 hashes are stored, and keys are
  compared through the hash lookup. Keys never appear in logs, HTTP paths, query strings or server responses
  other than to the device that is receiving or issuing them. Narrator-only data and actions are checked on
  the server.
- Privacy: access details (times, device count) go only to narrators.
- CSP: no inline styles or scripts. The print view uses a print stylesheet. QR codes use the existing `qrSvg`.
- Compatibility: existing rooms and members keep working with the tokens their devices already hold. No forced
  logout on upgrade. The database migration is additive, following `migrate()` in `server/src/db.ts`.
- Lean: no new dependency. `qrcode-generator` and `window.print()` are enough.

## Decisions
- 2026-12-19: Every member, player or narrator, has exactly ONE key. The printed key is the same token the
  device keeps in localStorage, plus a link straight into the room: `/r/CODE#k=TOKEN`, with the key in the
  URL fragment.
- 2026-12-19: A new key revokes the previous one everywhere: printouts, other devices and links. There is no
  separate printed key and device key.
- 2026-12-19: Players and narrators can see their own key again any time from the menu, because the device
  holds it, and can make a new key themselves.
- 2026-12-19: Narrator tools for player characters are "Revoke access" (locks everyone out, keeps character
  and sheet), "New key" (replaces the key, shown once to the narrator as a QR code or link to hand over) and
  "Delete character" (replaces "kick", removes character and sheet). A narrator manages players' keys, not
  other narrators' keys.
- 2026-12-19: The server keeps only hashes of keys. A key the narrator issues is shown once and cannot be
  shown again.
- 2026-12-19: No room lock. Anyone with the room code can still join as a new character.
- 2026-12-19: The recovery key screen is shown once after first join (player, room creator, narrator joining
  by narrator link). It is printable and can be closed.

- 2026-12-19: A key that no longer works, scanned or saved, always shows the error with a "Join as a new
  character" button; the server never silently creates a character for it.
- 2026-12-19: One neutral "This key is no longer valid." text for players and narrators.
- 2026-12-19: Members from before this feature are not shown the key screen; it is in the menu.
- 2026-12-19: A narrator who loses their only key comes back as a new narrator through a narrator link; the old
  entry stays. Accepted, since narrators have no sheet.
- 2026-12-19: Recovering always uses the name stored on the server; renaming on ordinary joins works as today.
- 2026-12-19: In-app "scan or paste key" is wanted, as a separate follow-up feature (`recovery-key-scan`). Until
  then, a scan may open the browser instead of the installed app.

- 2026-12-19 (step 2): ADRs 01.01–03.05 accepted, including `identify` before joining, other-role tokens getting
  `key_invalid`, and clearing the local sheet copy when switching characters.
- 2026-12-19 (step 2): Deleted players see "The narrator removed you from the room."; revoke and new key show
  "This key is no longer valid."
- 2026-12-19 (step 2): The narrator's access view shows "last online" (from `last_seen_at`), not a separate
  "last used".
- 2026-12-19 (step 2): Narrators can remove other narrators (not themselves), so the narrator limit cannot get
  stuck on abandoned entries.
- 2026-12-19 (step 2): Accepted risk: if the connection drops right after "New key", that device may be locked
  out.
- 2026-12-19 (step 3): A device that was closed when its character was deleted later sees "This key is no
  longer valid."; only devices online at the time see "The narrator removed you from the room."
- 2026-12-19 (step 3): "Room not found" takes precedence over "no longer valid" (e.g. after a database reset).
- 2026-12-19 (step 3): The key screen must fit a 360 px wide phone without sideways scrolling.
- 2026-12-19 (step 4): The key screen and printout show the key's creation date.
- 2026-12-19 (step 4): The identify reply includes the member id, to avoid a "switch from Ana to Ana?" prompt.
- 2026-12-19 (step 4): Narrator actions keep "tap again" to confirm; only your own "New key" gets a dialog.
- 2026-12-19 (step 4): A narrator-issued key screen has its own hint and a Share button instead of the
  "Don't share" warning.
- 2026-12-19 (step 4): "Join as a new character" clears the old local sheet but keeps the narrator key.
- 2026-12-19 (step 4): Accepted: scanning a key while offline loses it; the user scans again.
- 2026-12-19 (step 6): Recovery links are single-use. Opening one creates a new key for the new device and shows
  it to print; the old key, the old printout and every other device of that character stop working. One device
  per character after a recovery. Supersedes part of ADR 01.01 and requirement 7.
- 2026-12-19 (step 6): The room's creator cannot be removed by other narrators; the creator can still remove
  others.
- 2026-12-19 (step 6): Fix S1 (stale tab wiping another character's key) and S4 (made-up keys locking a shared
  IP out) in this feature; S5 (renew flood) is recorded as debt; S3 accepted.
- 2026-12-19 (step 2, amendment): ADRs 02.02–02.03 and 04.01–04.02 accepted, including: opening a link whose key the device
  already holds is a normal join; a hand-made client skipping the recover flag is accepted.
- 2026-12-19 (step 2, amendment): Accepted risk: a dropped connection right after a recovery leaves a dead key.
- 2026-12-19 (step 2, amendment): Removing a narrator also replaces the narrator invite key.
- 2026-12-19 (step 2, amendment): The old device shows the neutral "This key is no longer valid." after a
  recovery elsewhere.
- 2026-12-19 (step 2, amendment): Accepted: a lost creator entry keeps a narrator slot until the room expires.
- 2026-12-19 (step 2, amendment): Fix now: the local sheet copy is tagged with the character id, so unsent edits
  of one character are never sent as another's (S1 leftover).
- 2026-12-19 (step 3, amendment): New texts: after recovering "This is a new key. Your old printout no longer
  works."; on a narrator-issued key "It works once: when they open it, they get their own key." (plus PT).
- 2026-12-19 (step 3, amendment): Unsent offline edits stay tagged with their character and are sent only when a
  tab plays that character again; otherwise they stay on the device.
- 2026-12-19 (step 3, amendment): The narrator sees "Online: N connections" (open tabs), not "devices".
- 2026-12-19 (step 3, amendment): Narrator invite links (#gm=) stay multi-use; only recovery links are
  single-use.
- 2026-12-19 (step 4, amendment): A stale tab follows the device's saved character: on reconnect it switches to
  that character and takes the name from storage (never renames the saved character). Its unsent edits for the old
  character stay tagged locally.
- 2026-12-19 (step 4, amendment): Removing a narrator rotates the invite key without sending it to anyone; a new
  link needs "Narrator invite". Accepted.
- 2026-12-19 (step 4, amendment): Sheet copies of characters the device no longer plays are kept.
- 2026-12-19 (step 4, amendment): PT texts accepted as drafted in the diagrams; AccessInfo.devices is renamed to
  connections.
- 2026-12-19 (second step 6): S7: recovery links are NOT single-use for the room's creator; the creator's key
  survives a recovery and the creator cuts off copies with "New key" (ADR 02.03).
- 2026-12-19 (second step 6): Fix now: S6 (joins with a valid key skip the per-IP join rate limit and connection
  cap), S8 (the server ignores leave{deleteSheet} from narrators), S9 (joining from Recent rooms or the code box
  uses the saved character's name, not the name field).

## Out of scope (follow-ups)
- `recovery-key-scan`: scan or paste a recovery key inside the installed app.

## Open questions
None.

## Impact
Analysed 2026-12-19 (step 2). ADRs (old numbering; the "was" column in .specs/ADR.index maps them): 0001 (key = member token), 0002 (revocation data model),
0003 (protocol), 0004 (stale key fails), all Proposed.

### shared/
- `protocol.ts`: new client messages `identify`, `renewKey`, `issueKey`, `revokeKey`; new server messages
  `identity`, `newKey`, `access`; new error code `key_invalid`. `join`, `kick`, `kicked` unchanged on the wire.
- Old clients: keep working with saved tokens; they ignore the new server messages; on `key_invalid` they show
  the generic error until reloaded (ADR 03.03).

### server/
- `hub.ts`:
  - `join`: an unknown, revoked or other-role token gives `key_invalid` + failed-join hit, never a new member
    (ADR 01.03). Recovering an existing member already skips the room-limit check; keep it that way.
  - new `identify` handler (join limiter, room check, key lookup, no attach).
  - `renewKey` / `issueKey` / `revokeKey`: narrator and player-target checks as for `kick`; close the target's
    other connections with `key_invalid`; the line `if (!getMember) kicked` stays for deletes.
  - `access` to narrator connections on narrator join, presence change and key change; device count from
    `this.rooms`.
- `store.ts`: `findMemberByToken` adds `revoked_at IS NULL`; new `replaceKey(id)`, `revokeKey(id)`,
  `accessInfo(code)`; `addMember` sets `key_created_at`.
- `http.ts`, `config.ts`, `limiter.ts`, `cleanup.ts`, `health.ts`: none. No new env var. CSP unchanged (print
  view uses a stylesheet; QR is the existing SVG).
- Logging: none of the new paths may log a message body or token; today only `console.error('message failed', e)`.

### Database
- `migrate()` adds `members.key_created_at` (filled from `created_at`) and `members.revoked_at`. Additive, no
  rebuild, no change to existing rows' tokens. Cleanup unchanged (members go with their room). Roll history
  keeps names already.

### client/
- `main.ts`: parse `/r/CODE#k=KEY` beside `#gm=`; remove the fragment at once (already done for any hash);
  `identify`, then the switch prompt if this device holds another member of that role, then open the room.
- `store.ts`: reuse the `rooms` entry token per code and role. On switch, clear the local sheet copy
  (`sheet:CODE` is per room, not per member, and a dirty copy would overwrite the recovered sheet).
  Forgetting a key is compare-and-delete (only if the stored token is the one this tab used).
- `room/room.ts`: handle `key_invalid` (exit with message + "Join as a new character"), "Recovery key" and
  "New key" menu items, show the key screen after a first join (a join sent without a saved token).
- `room/narrator.ts`: member actions "Revoke access", "New key", "Delete character" (was `kick`); access
  details from `access`; "no access" marker; one-time issued-key view.
- New key screen and print stylesheet (`style.css` `@media print`); `qr.ts` gets a recovery URL helper.
- `home.ts`: notice with a "Join as a new character" button.
- `i18n.ts`: new PT/EN strings; `kick` label becomes "Delete character"; `errors.key_invalid`.
- `public/sw.js`: none. The fragment is never part of a request, navigations to `/r/CODE` already get the
  shell, and nothing new is cached. No cache-name bump needed unless sw.js itself changes.

### Existing features and specs
- `recovery-key.feature`, `account-recovery.feature`, `narrator-access-management.feature`: new (step 3 owns
  them). "Kick" behaviour becomes "Delete character"; no older `.feature` covers kick.
- `home-site-qr.feature`: none.
- README "How it works" (identity, narrator removes players), "Security limits" (failed joins include invalid
  keys): update.

### Tests (`test/server.test.ts`)
- Changes: "a player's token cannot be turned into a narrator" now expects `key_invalid`; the kick test stays
  (wire name kept).
- New: stale and made-up token → `key_invalid`, no member created; `identify`; renew and issue invalidate the
  old key and close other connections; revoke keeps the sheet; players and other-narrator targets refused;
  `access` reaches narrators only; invalid keys hit the failed-join limiter; recovery ignores room limits;
  migration fills `key_created_at` on an old database.

### Deploy
- No env vars. The migration runs on start. Rollback to the previous build is safe (ADR 03.01).

### Risks
- Data loss on switch if the local sheet copy is not cleared first (see client/ store.ts).
- Multi-tab on one device: a tab closed with `key_invalid` after "New key" in another tab could erase the new
  key; compare-and-delete prevents it.
- Lost `newKey` reply locks that device out; narrators cannot be re-keyed (ADR 03.03).
- Revoked players keep counting against the player limit until deleted. Abandoned narrator entries can be cleared
  with "Remove narrator".
- Any narrator can remove any other narrator, including the room's creator. Accepted: narrators are trusted.
- Two narrators pressing "New key" for the same player: the last wins and the first narrator's shown QR is
  already dead.
- Old open tabs on `key_invalid` show a generic error until reloaded.
- An issued key passes through the narrator's share sheet or clipboard by design.
- Rollback: deploy the previous build; new columns are ignored; revoked keys stay revoked.

## Impact (amendment)
Analysed 2026-12-19 after the step 6 security review. ADRs (old numbering, see .specs/ADR.index): 0005 (single-use recovery links), 0006 (room creator
cannot be removed), both Proposed. 0001 marked "superseded in part by 0005"; 0003 marked "superseded in part by
0006" (its "a narrator may kick another narrator") and "extended by 0005". 0002 and 0004 unchanged.

### shared/
- `protocol.ts`: `join` gains optional `recover?: true` (ADR 02.02). `Member` gains optional `creator?: true`
  (ADR 04.02). No new message, no new error code: moved-away devices get `key_invalid`, a refused creator removal
  gets `forbidden`.
- Old clients: never send `recover` (they have no recovery links); ignore `creator`; an old narrator tab that
  tries to remove the creator gets the generic "forbidden" toast.

### server/
- `hub.ts` `join`:
  - ADR 02.02: valid token + `recover` → `replaceKey`, `dropMember(..., key_invalid)` on the member's other
    connections, then attach and send `joined` with the new token. Without the flag, unchanged.
  - ADR 04.02: after `addMember` for a `gm`, claim the creator slot if empty.
  - S4: a valid token is never refused by `failedJoins.blocked`. Order for token joins and `identify`: `joins.hit`
    (overall rate, unchanged) → token lookup → valid: go on; invalid: if blocked `rate_limited`, else room check
    (`room_not_found` first, ADR 01.03 step 3) and `key_invalid`, each counting a failed join. Joins without a
    token keep `blocked` before the room check, so a blocked IP still cannot probe room codes. A blocked IP can
    still test keys at the `joins` rate (30/min); with 192-bit keys that is harmless.
- `hub.ts` `kick`: refuse (`forbidden`) when the target is the creator and the sender is not.
- `hub.ts` `members()`: add `creator` from the room row.
- `store.ts`: `creatorOf(code)`, `claimCreator(code, memberId)`; `listMembers` or `members()` reads
  `rooms.creator_member_id`.
- `http.ts`, `config.ts`, `limiter.ts`, `cleanup.ts`, `health.ts`: none. No new env var.

### Database
- `migrate()`: `ALTER TABLE rooms ADD COLUMN creator_member_id TEXT`, then set it to the oldest narrator of each
  room (`ORDER BY created_at LIMIT 1`); rooms without narrators stay `NULL`. Guarded by `PRAGMA table_info`, no
  rebuild, no foreign key. Cleanup unchanged (the column goes with the room). Nothing for ADR 02.02.

### client/
- `recover.ts`: after `identify` and the switch prompt, tell the room this is a recovery (unless the device
  already holds exactly that key), e.g. `enter(code, role, name, { recover: true })`.
- `main.ts` / `room/index.ts`: pass the recovery flag through to `Room`.
- `room/room.ts`:
  - ADR 02.02: the first `join` of a recovery carries `recover: true`; later joins of that `Room` never do. After
    a `joined` for a recovery, open the own key screen ("Don't share..." warning), as after a first join.
  - S1: `kicked` forgets only if the saved token is still `this.sentToken` (reuse `rooms.forgetKey`; for a
    narrator also forget the narrator key only in that case). Today `rooms.forget` runs unconditionally.
- `room/narrator.ts`: no "Remove narrator" when `m.creator`. The issued-key screen hint should say the key works
  once (the player gets their own key when they open it).
- `i18n.ts`: PT/EN for the issued-key hint ("works once") and a line on the key screen after recovery that the
  old printout no longer works. Optional creator badge text if a badge is wanted.
- `store.ts`, `public/sw.js`, `style.css`: none.

### Existing features and specs (step 3 owns the changes)
- `account-recovery.feature`: "Recovering on a new device" adds "the old devices show no longer valid" and "the
  old printout no longer works"; "Recovering does not show the key screen again" is reversed (the new key is
  shown to print); "The same key works on several devices" is replaced by "Recovering moves the character to the
  new device"; new: same key already on this device moves nothing; a used link fails on a second device; S4
  "a valid key still works while the IP is blocked".
- `recovery-key.feature`: the feature text ("the printed key ... keeps working") and "Members from before
  recovery keys ... scanning its QR code on another device" gain "and this device leaves the room".
- `narrator-access-management.feature`: "Remove narrator" not offered or refused for the creator; the creator
  can remove others; an issued key stops working for the narrator once the player opens it; S1 two-tab scenario
  can live in `account-recovery.feature`.
- Prompt behaviour 2, 5, 7, 18 and the README "How it works" text change accordingly.
- `.specs/diagrams/recovery-key.md`: flow 2 (recovery) gains the rotate step; flow 4 the creator check; Data
  gains `rooms.creator_member_id`.

### Tests (`test/server.test.ts`)
- Changes: "recovering uses the name stored in the room and works when the room is full" (the returned token
  differs from the scanned one when `recover` is set); "a narrator can remove another narrator, never themselves"
  (pick a non-creator target, or add the creator case); "wrong keys count as failed joins" (a valid key still
  joins while blocked).
- New: `recover` replaces the key, closes the other connections with `key_invalid`, and the scanned key then
  fails; a token join without the flag keeps the key; `recover` with an invalid key changes nothing; an issued
  key used with `recover` is dead for the narrator; the first narrator is the creator, a later one is not;
  narrators cannot remove the creator, the creator can remove them; the creator slot is not handed on after the
  creator's entry is deleted; migration sets the oldest narrator as creator and leaves narrator-less rooms
  `NULL`; S4 valid key and `identify` while blocked, invalid key while blocked is `rate_limited` without telling
  whether the room exists.
- Client (by hand): S1 two tabs, Bruno kicked in tab A keeps Ana's key from tab B.

### Deploy
- No env vars. The migration runs on start. Rollback to the previous build is safe: the column is ignored;
  keys replaced by recoveries stay replaced; the creator becomes removable again.

### Risks
- A lost `joined` reply after a recovery leaves the device and the printout with a dead key (ADR 02.02). Players
  get a new key from a narrator; a narrator, including the creator, has no way back.
- A user who recovers on a tablet logs out their phone. Expected now, but users used to "it works everywhere"
  may be surprised; the "no longer valid" text does not say why.
- Single-use is enforced by the client flag; a custom client can keep a scanned key working (no worse than before).
- The creator's abandoned entry can never be removed: one narrator slot lost until the room expires.
- After the creator removes a hostile narrator, that narrator can return with a narrator key they made
  themselves, until the creator presses "Narrator invite".
- If someone else joins as narrator from the creator's device first, they become the creator.
- S4 reorder: getting the order wrong would let a blocked IP probe room codes; tests must cover it.
- S1 second scenario (a dirty offline sheet of one character pushed as another's) is not fixed by the
  compare-and-delete; `recover.ts` clears the sheet on switch, which covers the common path.
- S5 (renew flood) stays debt; recovery joins add one more key-changing path but go through the join limiter.
