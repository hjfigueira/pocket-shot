# Recovery ID

Status: final (all questions answered) · Date: 2026-12-19 · Changes: the shipped `recovery-key` feature

## Goal
Players and narrators get back to their character by typing or pasting a **User ID** on the home screen,
not by scanning a QR code. After joining, the key screen shows the member's recovery key as a UUID
(e.g. `3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47`) instead of a QR code. QR codes are kept only for sharing (the
room, the site, narrator invites). A new "User ID" field on the home screen, below the room code, comes
prefilled with the ID this device holds for that room, so returning needs no typing and recovering on a new
device needs only the room code and the ID. The user's view: "QR codes are for sharing; the UUID is the
user's recovery key for that table."

## Scope
- In:
  - Key screen (after first join, menu "Recovery key", after a recovery, narrator-issued "New key"): the UUID
    in large, readable text instead of the QR code; Copy; Print (no QR on paper either).
  - New members' keys and every replaced key are UUID v4 (`crypto.randomUUID()`).
  - Home: a "User ID" / "ID do usuário" field below the room code; prefill from localStorage; empty means
    "new character"; a different ID means "recover that character" (identify, switch prompt, join).
  - Narrator-issued "New key" shown as a UUID to read out, copy or share.
  - PT and EN texts; works on a 360 px phone.
- Out:
  - The room QR (waiting screen, room menu), the home site QR and narrator invite links (`#gm=`): unchanged.
  - Narrator invite keys (`rooms.gm_key`, 18 random bytes): unchanged, not UUIDs.
  - Accounts, one ID across rooms (the ID stays per room and per member).
  - Changing the database schema: hashes, `revoked_at`, `key_created_at`, creator stay as they are.
  - In-app QR scanning (`recovery-key-scan` follow-up): dropped (see Decisions).

## Behaviour
1. Every new key (new member, own "New key", narrator "New key", recovery) is a lowercase UUID v4 made with
   `crypto.randomUUID()`. The server still stores only its SHA-256 hash.
2. The key screen shows, in this order: title, room code, name, the ID in a monospace font that wraps without
   sideways scrolling on 360 px, the key date, the warning, and buttons Copy and Close. No QR code and no Print button.
3. Warning text (EN): "Don't share your User ID. It is your recovery key for this room: write it down and keep
   it safe." PT: "Não compartilhe seu ID do usuário. Ele é sua chave de recuperação desta mesa: anote e guarde
   em um lugar seguro." The "Anyone holding this key…" line stays, with "ID".
4. There is no print view for the key; the user copies or writes down the ID.
5. "Copy" puts only the ID on the clipboard and shows a short "ID copied" toast.
6. Home: a "User ID" field sits directly below the room code field (inside or under the join row), with
   `autocomplete="off"`, `spellcheck="false"`, `autocapitalize="none"`.
7. Prefill: whenever the room code is a valid code and the selected role ("I am…") changes, or the code is
   typed or comes from `/r/CODE`, the field is filled with `rooms.get(code, role).token` if there is one,
   else emptied. With no valid code the field is empty. Values the user typed are not overwritten while the
   code and role stay the same.
8. Join with the prefilled ID unchanged: ordinary join with the saved key (as today's Recent rooms and code
   box joins; the saved name is used, S9).
9. Join with an empty field: joins as a new character. If this device already holds a character of that role
   in that room, it first asks "Join as a new character? <name> stays in the room, but this device forgets
   their User ID." ("Entrar como novo personagem? <nome> continua na sala, mas este aparelho esquece o ID
   dele.").
10. Join with a different ID: the input is trimmed and lowercased (UUID) and checked locally; a malformed
    value shows "This is not a valid User ID." without contacting the server. A well-formed value goes
    through today's recovery path: `identify` → switch prompt if the device holds another member of that
    role → `join` with the server's role and name.
11. The role comes from the ID: an ID that belongs to a narrator joins as narrator even if "Player" is
    selected, and the profile role is updated.
12. Single-use: a recovery by typed ID gives the device a new ID and shows the key screen with "This is a new
    User ID. Your old one no longer works." ("Este é um novo ID do usuário. O antigo não funciona mais.");
    every other device of that character leaves with "This key is no longer valid.". The creator's ID is not
    used up (ADR 02.03). Typing the ID this device already holds is an ordinary join.
13. "Create room" ignores the User ID field (always a new room and a new creator).
14. "Join as a new character" (after `key_invalid`) fills the code, empties the User ID field and joins
    without a key; the prompt of item 9 is not shown because the device has already forgotten that key.
15. Narrator "New key" for a player: the screen shows the UUID with the hint "Give this ID only to the person
    who plays <name>…" and "It works once: when they enter it, they get their own ID." The only action besides
    Close is Copy, which copies the ID alone. Shown once, as today.
16. Unknown, replaced, revoked or deleted IDs give today's `key_invalid` path ("This key is no longer
    valid." + "Join as a new character"); every miss counts against the per-IP failed-join limiter; a valid
    ID is never blocked by it (S4); "room not found" comes first.
17. Recovery links are removed: the app no longer makes `/r/CODE#k=KEY` links. Opening an old one does not
    join: the fragment is stripped from the address bar and the home screen opens with the room code and the
    User ID field filled in; the user presses Join (an ordinary typed-ID recovery).
18. Members with an old base64url key keep it; the key screen shows it as is and the field accepts it.
19. Two tabs: the field is prefilled when the home screen is drawn; a tab joining with an ID another tab
    already replaced gets `key_invalid` as today.
20. All new and changed texts exist in PT and EN.

## Constraints
- Security:
  - A UUID v4 has 122 random bits (vs 192 today). Keyed joins skip the join limiters (S6), so guessing is
    bounded by the message limit (40/s per connection); 2^122 stays infeasible. Rate limiting is unchanged.
  - The ID is a secret even though it is called "ID": the key screen and the home field must say it is a
    recovery key. Risk: users treat an "ID" as shareable (like a username).
  - Shoulder-surfing: the ID is now shown in clear on the key screen and in the home field at a shared table.
   
  - A typed ID travels only inside the WebSocket `identify`/`join` messages, never in a URL path or query, and
    is never logged.
  - The clipboard can be read by other apps; Copy is a user action and acceptable.
- Privacy: no new data stored; localStorage keeps the same `rooms[CODE:role].token`.
- Compatibility: no database migration; `isToken` (string, 1–100 chars) already accepts UUIDs. The server
  lowercases a value only when it matches the UUID pattern before hashing, so a hand-typed uppercase UUID
  matches; base64url keys stay case-sensitive. Old clients keep working with their saved keys and receive
  UUIDs on their next key change.
- CSP: no inline styles or scripts. Lean: no new dependency (`crypto.randomUUID` exists in Node and browsers).
- UI: the field and key screen fit a 360 px phone; the ID wraps or uses a font size that fits 36 characters.

## What this changes in shipped decisions
- **Prompt `recovery-key.md`** behaviour 2 (screen "shows the QR code"), 3 (QR encodes `/r/CODE#k=KEY`), 4
  (print "only the QR code…"), 5 (recovery by link), 16 (issued key "as a QR code and link"), 21 ("scan it
  with the phone's camera"); Decisions "printed key … plus a link `/r/CODE#k=TOKEN`", "shown once as a QR code
  or link", step 6 "Opening one creates a new key … shows it to print", step 3 amendment texts ("old printout",
  "when they open it"); Constraint "keys are 24 random bytes (base64url)" and "QR codes use the existing
  `qrSvg`" for keys; follow-up `recovery-key-scan`.
- **ADR 01.01** "24 random bytes" → UUID v4 (122 bits). Needs an update or a superseding ADR.
- **ADR 01.02** "A recovery link is `/r/CODE#k=KEY`": superseded; links are removed. The ID travels only in
  WebSocket messages; the fragment rule remains for narrator invites (`#gm=`).
- **ADR 02.01** still holds (identify before join), now triggered from the home field; adds "the ID decides the
  role".
- **ADR 02.02** "a recovery link works once", "keys a narrator hands to a player are recovery links": wording
  becomes "a recovery by ID works once". Consequence "every recovery means printing again" becomes
  "writing down a new ID".
- **ADR 02.03** unchanged in substance ("printout" → "ID").
- **ADR 03.03** "shown once … as a QR code" → UUID; Copy copies the ID only.
- **ADR 01.03** text "scanned or saved" → "typed or saved"; behaviour unchanged.
- **Features**: `recovery-key.feature` (key screen, PT screen, printing, "never part of the address",
  menu), `account-recovery.feature` (every "opens/scans the recovery link" step), `narrator-access-management.feature`
  (issued key QR/link/Share). `home-site-qr.feature`: unchanged except the home layout gains a field.
- **Diagrams** `.specs/diagrams/recovery-key.md` flow 2 (recovery starts from the home field).
- **Code**: `room/keyscreen.ts` (no QR, Copy), `room/qr.ts` (`recoveryUrl` removed), `home.ts`
  (field, prefill, new-character prompt, ID validation), `recover.ts` (called from home, not only from
  `main.ts`), `main.ts` (`#k=` ignored), `room/narrator.ts` (share text), `i18n.ts`, `style.css`
  (print rules), `server/src/store.ts` (`randomUUID` in `addMember`/`replaceKey`, normalisation in
  `findMemberByToken`), `test/` (server tests for UUID keys and case-insensitive lookup; UI tests for the
  field).
- **README** "How it works" and the debt file (S3 "links in history" shrinks if links go).

## Decisions
- 2026-12-19: The key screen shows a UUID instead of a QR code; QR codes are for sharing only (user request).
- 2026-12-19: The home screen gets a "User ID" field below the room code, prefilled from localStorage (user
  request).

- 2026-12-19: The UUID is the key itself: every new member token is a UUID v4; the server keeps only its hash.
- 2026-12-19: Existing non-UUID keys keep working and are shown as they are; "New key" gives a UUID.
- 2026-12-19: Recovery links (`#k=`) are removed entirely; old printed QR codes stop working.
- 2026-12-19: Recovery by typed ID stays single-use (a new ID, other devices leave); the creator's ID is the
  exception (ADR 02.03).
- 2026-12-19: The key screen has only Copy and Close; no print view.
- 2026-12-19: Emptying the User ID field when the device already plays a character asks before joining as new.
- 2026-12-19: A narrator-issued key is shown as a UUID with Copy (the ID only); no share text or link.
- 2026-12-19: Accepted as recommended: the prefilled ID is visible, filled per code and role and empty without a
  valid code; an ID of the other role switches the "I am" choice; label "User ID" / "ID do usuário" with a hint
  and the "don't share" warning; narrators too; input accepts upper case, surrounding spaces and UUIDs without
  hyphens.
- 2026-12-19: The `recovery-key-scan` follow-up is dropped (no QR to scan).
- 2026-12-19 (step 2): ADRs 01.04, 01.05, 02.04, 02.05 and 03.06 accepted; 01.01, 01.02 and 02.02 superseded.
- 2026-12-19 (step 2): An old `#k=` link fills the room code and User ID on the home screen instead of being
  ignored, so holders of old printed QR codes are not locked out (amends the "removed entirely" decision).
- 2026-12-19 (step 2): The server returns the normalised key (lowercase UUID) in `joined`, and the device stores
  that.
- 2026-12-19 (step 3): Texts: field hint "Your recovery key for this room. Don't share it." / "Sua chave de
  recuperação desta mesa. Não compartilhe."; narrator-issued hint "Give this ID only to the person who plays
  <name>. It is shown only now." / "Entregue este ID só para quem joga <nome>. Ele aparece só agora."; New key
  warning "Your current User ID will stop working everywhere: other devices and anywhere it is written down.
  Create a new one?" / "Seu ID atual deixa de funcionar em todos os lugares: outros aparelhos e onde estiver
  anotado. Criar um novo?"
- 2026-12-19 (step 3): Cancelling "Join as a new character?" fills the User ID field again with the saved ID.
- 2026-12-19 (step 3): An old `#k=` link keeps the selected role; the ID decides the role on Join.
- 2026-12-19 (step 4): "ID copied" shows as a status line inside the key screen (the room toast is hidden
  behind it).
- 2026-12-19 (step 4): Without a clipboard API (e.g. plain http on a LAN), Copy selects the ID text so the user
  can copy it by hand.
- 2026-12-19 (step 4): An error while recovering from home (offline, rate limited, room not found) returns to
  home with the room code and typed ID still filled in.
- 2026-12-19 (step 4): Accepted: `joinPlan` lives in its own pure module with unit tests; confirming "new
  character" forgets only that character's key and local sheet (`rooms.forgetKey`), keeping a narrator invite
  key; an ID of the other role goes through `identify` like any other, no local shortcut.
- 2026-12-19 (step 5): Accepted deviations: Join asks for a name only for a new character (returning and
  recovering use the stored name, so a fresh device recovers with the room code and ID alone); a typed User ID
  is kept when the code or role changes unless the device holds an ID for the new code and role; the "new
  character?" dialog buttons are "Join as a new character" / "Cancel".
- 2026-12-19 (step 5): PT texts approved: "Este não é um ID do usuário válido.", "Quem tiver este ID pode entrar
  na sala como …", "Ele funciona uma vez: ao digitá-lo, a pessoa recebe o próprio ID.", "Tente de novo quando
  estiver online." / "Try again when you are online."
- 2026-12-19 (step 5): The room creation limit is configurable (`ROOMS_PER_MINUTE`, default 10 per IP); the UI
  tests raise it because they create many rooms from one address. Production keeps 10.
- 2026-12-19 (step 6): `docker-compose.yml` is for local runs only (R1 accepted; header comment added).
  S5 (no limit on renew/issue) stays open as debt. ADR 01.04's guessing rationale corrected: keyed joins skip the
  join limiters (S6), so the bound is the message limit; 122 bits stays out of reach.

## Open questions
None.

## Impact
Step 2, 2026-12-19. Inputs: this prompt, `.specs/ADR.index` and ADRs 01.01–04.02, the four `.feature` files,
`.specs/diagrams/recovery-key.md`, `.specs/debt/recovery-key.md`, and the code below.

### ADRs
- New, Proposed: **01.04** the key is a UUID v4 shown as "User ID" (supersedes 01.01); **01.05** a key travels
  only inside WebSocket messages, `#k=` ignored (supersedes 01.02); **02.04** a recovery by typed ID works once
  (supersedes 02.02); **02.05** the home User ID field decides new / return / recover; **03.06** a key is shown as
  text with Copy, no QR, print or share.
- Marked "Superseded": 01.01, 01.02, 02.02 (status line and index only; their text is unchanged).
- No change needed: **01.03** (behaviour unchanged; "scanned" appears only in its Rejected line), **02.01** (it
  already joins with the server's role, so "the ID decides the role" is not new; 02.05 adds the home entry
  point), **02.03** (substance unchanged; "printout" is wording), **03.02** (the key date is still stored; its
  "and printout" falls away with 03.06), **03.03** (its decision never mentioned QR or links: messages and
  "shown once" are unchanged; how it is shown is 03.06), 03.01, 03.04, 03.05, 04.01, 04.02.

### Layer map
- **shared/** `protocol.ts`: no wire change. `join.recover` stays and means "first join after typing an ID this
  device did not hold"; only its doc comment changes. Old clients stay compatible: their saved keys work, they
  receive UUIDs on their next key change and put them in their own QR/`#k=` links.
- **server/** `store.ts`: `addMember` and `replaceKey` use `randomUUID()` (revoke's throwaway hash may stay
  random bytes). A `normalizeKey` (lowercase only when the value matches the hyphenated UUID pattern) is applied
  in `findMemberByToken`, so `join` and `identify` both get it. `hub.ts`: `joined.token` should carry the
  normalised key, not `msg.token` as sent, or a device that sent upper case compares and stores a different
  string than the one the server hashed. `isToken`, limiters (S4/S6 order), `tokenMiss`, creator rule and logging
  unchanged; the ID is never logged (the only catch-all logs the error, not the message). Config, http, env vars:
  none.
- **Database**: none. No new column, no migration; old base64url hashes stay valid, new rows get UUID hashes.
- **client/**
  - `home.ts`: User ID field below the room code (`autocomplete="off"`, `spellcheck="false"`,
    `autocapitalize="none"`, value escaped); prefill on code input, role change and `/r/CODE`; keep typed values
    while code and role stay; local check (UUID, 32 hex, or 32-char base64url); the three join paths (prefilled →
    ordinary join with saved name, S9; empty → "Join as a new character?" prompt when a key is held; other →
    `recover()`); "Create room" ignores it; `joinNew` empties the field and skips the prompt; an ID of the other
    role switches "I am" and `profile.role`.
  - `recover.ts`: called from home instead of `main.ts`; compares normalised keys; on `key_invalid` should also
    set `profile.role` (the gap noted in the debt file's deviations).
  - `main.ts`: drop the `#k=` branch; keep stripping the fragment; `/r/CODE` opens home with the code.
  - `room/keyscreen.ts`: ID as text, Copy and Close, warning and "not valid any more" texts; no QR, Print,
    `print-key` or `onShare`. `room/qr.ts`: `recoveryUrl` removed (`qrSvg` and `roomUrl` stay).
    `room/room.ts`: `recovered` compare on normalised keys; menu "Recovery key" unchanged in place.
    `room/narrator.ts`: issued key screen with Copy only (`ctx.share` no longer used for keys).
  - `i18n.ts` (PT/EN): new `userId`, `userIdHint`, `userIdInvalid`, `idCopied`, `joinNewAsk(name)`, `copy`; changed
    `keyWarn`, `keyHolder` ("ID"), `keyRecovered`, `issuedHint`, `issuedOnce`, `newKeyWarn` ("printouts … links"),
    `keyOffline` ("open the key again" → "try again"), `keyCopied`; removed `keyScan`, `print`, `shareKey`,
    `shareKeyText` (knip will flag leftovers).
  - `style.css`: `.ks-body .qr`, `.print-only`, `.screen-only` and the `@media print` block go; a monospace,
    wrapping `.ks-id` that fits 36 characters on 360 px; layout of the new field in or under `.joinrow`.
  - `public/sw.js`: no change. The shell is network-first and assets are hashed, so the new build arrives on the
    next online load; an offline device keeps the old client (with `#k=`) until then.
  - Local storage: unchanged (`rooms[CODE:role].token`).
- **Features** (step 3): `recovery-key.feature` (key screen content, PT warning, 360 px, Printing, "never part of
  the address" → "never in a URL", menu and new-key scenarios that compare QR codes and printouts),
  `account-recovery.feature` (every "scan the recovery key / printout" step becomes typing the ID on home; new
  scenarios for prefill, empty field prompt, malformed ID, other-role ID, old `#k=` link), 
  `narrator-access-management.feature` ("New key" QR/link/share/print, revoke and delete steps that "scan"),
  `home-site-qr.feature` ("round button under the room code field": the User ID field now sits in between).
- **Diagrams** (step 4): `.specs/diagrams/recovery-key.md` flows 1 (key screen), 2 (starts at the home field,
  not `main.ts`), 4 (issued key) and the change plan row for `qr.ts`.
- **Tests**: `test/integration/server.test.ts` — new: keys from join, `renewKey`, `issueKey` and recovery are UUID
  v4; an upper-case UUID finds the member on `join` and `identify`; a base64url key is still case-sensitive;
  `joined.token` is the normalised key. Existing token tests keep passing (they reuse tokens from `joined`).
  `e2e/helpers.ts`: `recoveryLink` → a helper that reads the ID from the key screen or storage and types it on
  home. `e2e/recovery-key.spec.ts`: "Don't share this QR code" and "old printout" texts, and the move to a new
  device by typed ID; add an old `#k=` link opening home with the code. `e2e/home.spec.ts`: unchanged, but
  `getByLabel('Room code')` must stay unique next to "User ID".
- **README**: "Recovery key" bullet (QR of `/r/CODE#k=KEY`, scanning, printing), rate-limit paragraph ("a
  recovery link"), project tree line for `recover.ts`, protocol table text for `join.recover` and `identify`.
- **Debt** (step 6): S3 (links in history) is resolved for member keys and narrows to `#gm=` links; S2 stays fixed
  by 02.04; accepted risks "Anyone holding the paper" and "Scanning a key while offline" need rewording; new
  risks below to record.

### Risks
- **Old printed QR codes and unscanned issued links** (mitigated in step 2: an old link now fills the home fields, see Decisions) would have stopped working on deploy (01.05). A printout holds only a
  QR, no readable ID, so its holder cannot "type it instead" without a scanner that shows the URL. Members whose
  device still holds the key can open the menu and write the new-style ID down; members with only a printout
  need a narrator "New key" (players) or a narrator link (narrators); a creator with only a printout loses the
  creator protection for good (04.01). See Questions.
- **Shoulder-surfing**: the ID is in clear text on the key screen and in the prefilled home field; anyone who
  picks up the phone and types the room code sees it. Accepted by decision; "New key" is the remedy.
- **"ID" read as shareable** (like a username): mitigated only by the label hint and the warning; a shared ID is
  used up on first use (02.04), which cuts the owner off visibly, except the creator's (02.03).
- **Weaker key space**: 122 vs 192 bits; still infeasible under the limiters. The debt file's "only 24-byte keys
  were ever issued" statement no longer holds.
- **Case mismatch** between what the client stores and what the server hashed (see server row) could show a
  wrong "new ID" screen or a needless recovery; avoided by normalising on both sides.
- **Clipboard**: Copy exposes the ID to other apps (accepted).
- **Rollback**: safe. The previous build accepts UUID keys (hash lookup, `isToken`) and shows them in its QR
  again; upper-case lookup is lost, which only matters for hand-typed IDs. No data to undo.
