# One User ID per person, the same in every room

**Status (2026-12-20): final.** All questions answered (Q1–Q17, see Decisions).

## Goal
Today each membership (room + role) has its own key, the "User ID", so a person who plays in three rooms holds three
IDs, and a narrator can make a new ID for a player ("New key"), which means a narrator can take over a character.
This feature gives each person (in practice: each device) **one User ID used in every room**. Typed once on a new
device, it lets the person back into each room whose code they know. Only the person can change it; narrators can no
longer create, see or replace anyone's ID. Narrators keep "Revoke access" (now with "Restore access") and "Delete
character" for their own room. It changes the shipped `recovery-key` and `recovery-id` features.

## Scope
- In:
  - one User ID per device, created by the device and stored once in localStorage; every join sends it;
  - the server stores only its SHA-256 hash on each membership (the same hash in every room of that person);
  - an ID the room does not know joins it; a player then presses "Create my character sheet";
  - "Change my User ID" (replaces own "New key"): swaps old hash for new hash in all the person's rooms at once;
  - removal of narrator "New key" (`issueKey`), of single-use recovery (02.04) and of the creator exception (02.03);
  - revoke keeps the hash; new "Restore access";
  - moving existing per-room keys to the person's ID on the next visit of each room, nobody logged out;
  - key screen, menu, home field and narrator access details adjusted; PT and EN texts.
- Out:
  - any server list of "which rooms is this ID in": Recent rooms stay local to the device (Q4);
  - moving a sheet from a lost ID to a new one; merging two IDs;
  - per-room salted hashes; accounts, passwords, e-mail;
  - the home redesign (`home-steps`, on hold until this feature is through step 2);
  - narrator invite links (`#gm=`), room codes, sheets, rolls: unchanged.

## Behaviour

### The ID
1. A device with no User ID creates one the first time it needs one: a lowercase UUID v4 from
   `crypto.getRandomValues` (works on plain http on a LAN, unlike `crypto.randomUUID`), stored once in
   localStorage, not per room.
2. Every join sends the ID. The server stores only the SHA-256 hash of its canonical form; the ID is never stored,
   logged, or sent to anyone but the device that holds it.
3. One ID has at most one membership per room, whatever the role. The database rule stays unique on
   `(room_code, token_hash)`. A revoked membership keeps the hash, so it still counts.
4. The server accepts only the canonical UUID form for a **new** membership. Older base64url keys still find their
   existing membership until it is moved (item 19); an unknown base64url key gets `key_invalid`.
5. A join from an older client without any key still works: the server makes a UUID and returns it in `joined`,
   as today.

### Joining
6. ID with a membership in the room, not revoked: an ordinary return, as today (no join limiter).
7. ID with a revoked membership in the room: refused; the device shows "The narrator removed your access to this
   room." Nothing is created.
8. ID unknown in the room: a new membership is made with today's checks for a keyless join (join rate, failed-join
   block, room exists, narrator key for a narrator, room full, name required). A new player membership has **no
   sheet**: the player sees a "Create my character sheet" button where the sheet would be, and the sheet is stored
   when they press it. `joined` tells the device the membership is new (Q15 decision: a device that expected
   to return shows).
9. A narrator link (`#gm=`) opened by a person who is already a narrator of that room joins that membership; the
   creator who still has their ID is the creator again.

### The home field and switching
10. The home User ID field is prefilled with the device's ID (Q16 decision covers devices that joined rooms with more than
    one ID). Typing another ID and pressing Join enters as that person: normalised and checked locally as in
    ADR 02.05, then an ordinary join (items 6–8). No merge and no prompt beyond today's.
11. A malformed ID never reaches the server (as today).
12. Recovery on a new device: type the ID once with a room code; after that the device uses it for every room, so
    each further room needs only its code. Recent rooms start empty on a new device and fill as rooms are joined.

### Changing my ID
13. The room menu item "New key" becomes "Change my User ID", with a warning that the old ID stops working in every
    room, on other devices and wherever it is written down. Confirming sends `changeId`.
14. The server makes a new UUID, writes its hash on every membership that had the old hash (all rooms, revoked ones
    included, so they stay revoked), sets `key_created_at`, and sends `newKey {token, keyCreatedAt}` only to the
    asking connection. One transaction.
15. Every other connection of those memberships gets `id_changed` and is closed. Other tabs of the same device find
    the new ID in storage and reconnect by themselves. Other devices drop the old ID, open home with "Your User ID
    was changed on another device. Type the new one to continue." and leave the field empty.
16. The asking device stores the new ID and shows the key screen with it.
17. `changeId` shares the existing key-change limit: 10 per minute per membership (S5, `keyChanges`), with revoke
    and restore.

### Existing per-room keys
18. A device with saved per-room keys and no person ID creates its person ID (item 1).
19. On the next join of each saved room it sends the saved key plus `adopt: <person ID>`; the server checks the
    saved key as today, writes the person ID's hash on that membership and replies `joined` with the person ID.
    Rooms move one by one; nobody is logged out. Other devices still on the old key fall under Q15 on their next
    join.
20. If the person ID already has a membership in that room (any role, item 3), the move is refused (`id_in_use`)
    and that entry silently keeps its old key.
21. The first time any room moves, the key screen shows once: "Your User ID is now the same in every room. Write it
    down. The IDs you wrote down for single rooms stop working as each room moves."
22. An old per-room key typed on a device recovers that one room and moves it to the device's ID (item 19).

### Narrators
23. "New key" for players is removed from the narrator's member menu; `issueKey` is refused (`forbidden`).
24. "Revoke access" stays, for that room only: it sets `revoked_at` and keeps the hash (item 7). "Restore access"
    clears `revoked_at`. Both are narrator-only and count against the key-change limit.
25. "Delete character" and "Remove narrator" stay as today (ADR 03.05, 04.02). After a deletion the same ID can
    join that room again as a new membership (item 8).
26. Access details for narrators: "Joined <date>" (`created_at`), "Last online", "Online: N connections",
    "No access". The key date is no longer shown.
27. A narrator never receives any ID or ID hash.

### Key screen and menu
28. The key screen says "Your User ID (all your rooms)", with no room code or character name. It shows by itself
    after the device's very first join, after a change and once after the migration (item 21).
29. The room menu item "Recovery key" becomes "My User ID" and opens the same screen. Copy and Close stay
    (ADR 03.06).

### Texts (EN / PT)
30. - Field hint: "Your User ID, the same in every room. Don't share it." / "Seu ID do usuário, o mesmo em todas as
      salas. Não compartilhe."
    - Key screen: "Your User ID" / "Seu ID do usuário"; "This ID opens all your rooms. Don't share it. Write it down
      to use on another device." / "Este ID abre todas as suas salas. Não compartilhe. Anote para usar em outro
      aparelho."
    - Menu: "My User ID" / "Meu ID do usuário"; "Change my User ID" / "Trocar meu ID do usuário".
    - Change warning: "Your current User ID will stop working in all your rooms, on other devices and wherever it
      is written down. Create a new one?" / "Seu ID atual deixa de funcionar em todas as suas salas, em outros
      aparelhos e onde estiver anotado. Criar um novo?"
    - Other devices: "Your User ID was changed on another device. Type the new one to continue." / "Seu ID do
      usuário foi trocado em outro aparelho. Digite o novo para continuar."
    - Migration: "Your User ID is now the same in every room. Write it down. The IDs you wrote down for single
      rooms stop working as each room moves." / "Agora seu ID do usuário é o mesmo em todas as salas. Anote. Os IDs
      que você anotou para cada sala deixam de funcionar conforme cada sala muda."
    - Revoked: "The narrator removed your access to this room." / "O narrador removeu seu acesso a esta sala."
    - Narrator: "Restore access" / "Devolver acesso"; "Joined <date>" / "Entrou em <data>".
    - Sheet button: "Create my character sheet" / "Criar minha ficha" (confirmed in Q17).

## Constraints
- Security: the ID is a bearer secret for **all** of the person's rooms. It travels only in WebSocket messages
  (ADR 01.05), is never logged, never sent to a narrator, never in a URL. The server stores only its hash.
- Accepted costs (user, 2026-12-20): a leaked ID opens all the person's rooms (remedy: Change my ID); a lost ID with
  no device left cannot be rescued by a narrator; the same hash in every room lets a database reader link a
  person's rooms; a new device must know the room codes (no server list, Q4); the change limit is per membership,
  so a person in many rooms can change more often than 10 a minute in total (Q9).
- Client-made IDs: a hand-made client could choose a weak ID; that only weakens its own memberships. The server
  rejects anything but a lowercase UUID for a new membership.
- Unknown IDs now create memberships (item 8), so every such join goes through the join limiter and the room-full
  check, exactly like a keyless join today; guessing an ID yields only a new empty membership.
- Data: no column added or dropped. The unique index `members_token (room_code, token_hash)` stays; one plain index
  on `token_hash` is added for `changeId`. Revoke no longer overwrites the hash. Player memberships may now exist
  without a `sheets` row. All additive, so the previous build still starts on the new database.
- Rollback: the previous build ignores the new index and treats `revoked_at` as today (revoked stays revoked). Rooms
  already moved keep working with the person ID, which the previous build stored per room via `joined`.
- Compatibility for open tabs of the previous build: keyless joins (item 5), per-room keys (item 19), `identify`
  answered for one release, `renewKey` handled as `changeId`, `issueKey` refused, `join.recover` ignored.
- Performance: Change my ID writes one row per membership and drops connections in each affected room; bounded by
  room expiry and item 17.
- Plain code (AGENTS.md): no new dependency; the ID helper stays in `client/src/userid.ts`.
- Overlap with uncommitted work: `client/src/store.ts` (dice `settings`), `client/src/room/room.ts`,
  `client/src/i18n.ts`, `client/src/style.css`, `server/src/hub.ts` and `test/integration/server.test.ts` (S5
  `keyChanges`) are touched by both. Commit that work first, or stage by hunk.

## What this changes (input for step 2)
- ADRs superseded: 02.03 (creator exception), 02.04 (single-use recovery), 03.03 (narrator "New key").
- ADRs amended: 01.03 (an unknown UUID now joins and creates; revoked, unknown base64url and the Q15 case still
  fail), 01.04 (one device-made ID per person), 02.01 (`identify` kept only for old tabs), 02.05 (one field value,
  not per code and role), 03.01 (revoke keeps the hash; Restore access), 03.02 (key date no longer shown;
  "Joined"), 03.06 (screen wording).
- Specs: `recovery-key.feature`, `account-recovery.feature`, `home-user-id.feature`,
  `narrator-access-management.feature`; diagrams `recovery-key.md`, `recovery-id.md`; README.
- `home-steps`: items 5, 6, 10 and 11 and its Scope "Out" (see that file's status).

## Decisions
- 2026-12-20: Feature name `player-id`. The player UUID can be the same across rooms (user request).
- 2026-12-20: Strategy accepted by the user: one User ID per person (device) used in every room; server stores
  only its SHA-256 hash per membership; recovery is typing the ID; recovery no longer replaces the ID (ADR 02.04
  and the creator exception 02.03 go away). The "server lists rooms" part is withdrawn by Q4.
- 2026-12-20: Only the owner changes their ID. Narrators lose "New key" (`issueKey`) and never create or see
  anyone's ID; they keep revoke (that room only) and delete character. "Change my ID" swaps old hash to new hash in
  all the person's rooms at once. A revoked membership stays revoked after a change.
- 2026-12-20: Costs accepted: a leaked ID opens all the person's rooms; a lost ID with no device cannot be rescued
  by a narrator; the same hash in every room lets a database reader link the person. Per-room salted hashes
  rejected for simplicity.
- 2026-12-20: Existing per-room keys move to the person's single ID on the next join of each room; nobody is
  logged out.
- 2026-12-20 (Q1): The device creates the ID the first time it needs one and stores it in localStorage. Re-entering
  a room, the User ID field is already filled with it; typing another ID in the field changes who enters.
- 2026-12-20 (Q2): One membership per room per ID, whatever the role (the database rule `(room_code, token_hash)`
  stays as it is).
- 2026-12-20 (Q3): An ID the room does not know joins the room (option B); the person then presses a button to
  create their character sheet, instead of a sheet being made automatically.
- 2026-12-20 (Q4): No "which rooms is this ID in" on the server: Recent rooms stay as today, stored only in the
  device's localStorage. (Amends the strategy's "the server can list rooms" item.)
- 2026-12-20 (Q5): Typing a different ID in the home field simply switches the person who enters; no merge, no
  extra prompt beyond today's.
- 2026-12-20 (Q9): "Change my ID" uses the existing key-change limit (10 per minute per member, S5).
- 2026-12-20 (Q10): Revoke blocks that ID from that room; narrators can undo it with "Restore access".
- 2026-12-20 (Q11): Narrators' access details show "Joined" instead of "Key created"; last online and connections
  stay.
- 2026-12-20 (Q6, Q7, Q8, Q12, Q13): Accepted as recommended. Q6: other devices get their own message ("Your ID
  was changed on another device. Type the new ID."); other tabs of the same device reconnect by themselves. Q7: the
  device creates its single ID and each room moves to it on its next visit; if the ID is already in that room, the
  room keeps its old key. Q8: the "Your User ID" screen shows on the very first join, after a change and once after
  the migration, and always under "My ID" in the menu. Q12: the proposed PT/EN texts. Q13: `renewKey` is handled as
  "Change my ID", `issueKey` is refused, `identify` stays for one release; ADRs 02.03, 02.04 and 03.03 superseded,
  the others amended in step 2.
- 2026-12-20 (Q14): Joining a room through the other role's link enters in the role the ID already has there;
  being both player and narrator in one room needs a second ID.
- 2026-12-20 (Q15): When the room does not know the ID but the device had that room in Recent rooms, the room shows
  "Your character in this room was not found" next to the create-sheet button (a new membership is still made).
- 2026-12-20 (Q16): Recent rooms always join with the device's current ID; after switching ID, a room the new ID is
  not in becomes a new membership there (with the Q15 notice).
- 2026-12-20 (Q17): A player without a sheet sees the room, the roll log and "Create my character sheet" / "Criar
  minha ficha"; attribute rolls are off until the sheet exists; narrators see "No sheet yet" / "Sem ficha ainda".
- 2026-12-20 (step 2, S2-1): A typed ID does not replace the device's ID until it finds an existing character;
  until then the device keeps its previous ID, and the Q15 notice offers "Use my previous ID".
- 2026-12-20 (step 2, S2-2): A typed ID always counts as switching person; only old base64url keys and `#k=` links
  move a room to the device's ID.
- 2026-12-20 (step 2, S2-3): The new client marks its joins (a `userId` field), so a bare `token` from a tab of the
  previous build keeps the old "unknown key fails" rule for one release.
- 2026-12-20 (step 2, S2-4): An empty home field means "use the device's ID"; a second ID (Q14) needs another browser
  or device.
- 2026-12-20 (step 2, S2-5): The server also refuses a roll from a player without a sheet.
- 2026-12-20 (step 2, S2-6): `id_in_use` is not an error: the join goes on with the saved per-room key.
- 2026-12-20 (step 2): ADRs 01.06, 01.07, 01.08, 02.06, 02.07, 02.08, 03.07, 03.08, 03.09 and 05.01 accepted, with
  the answers above folded in.
- 2026-12-20 (step 3): Texts: Q15 notice "Your character in this room was not found." / "Seu personagem nesta sala
  não foi encontrado." with "Use my previous ID" / "Usar meu ID anterior"; on revoke, open tabs show "The narrator
  removed your access to this room." / "O narrador removeu seu acesso a esta sala." "Restore access" asks for
  confirmation like the other narrator actions.
- 2026-12-20 (step 3): Typing an existing ID on a brand-new device does not open the "Your User ID" screen.
- 2026-12-20 (step 3): "Create my character sheet" makes an empty sheet with the character's name (no local copy).
- 2026-12-20 (step 3): The Q15 notice is for players only. A brand-new device that types an unknown ID does not keep
  it; its next visit makes another character with its own ID (accepted).
- 2026-12-20 (step 3, assumptions in the specs, shown to the user): the User ID field is empty on a device that never
  joined; a home tab left open after another tab changed the ID joins with the current device ID when the field was
  not touched; "This key is no longer valid." appears only for old keys and old recovery links, without "Join as a
  new character"; the screen title is "Your User ID"; Create room uses the device's ID.
- 2026-12-20 (step 4): "My User ID" and "Change my User ID" are hidden in tabs still playing with a room's old
  per-room key, so a change never overwrites the device's ID with an old key.
- 2026-12-20 (step 4): One Portuguese revoke text, "O narrador removeu seu acesso a esta sala."
- 2026-12-20 (step 4): Joining from home always needs a name; on a return the server ignores it and keeps the stored
  name.
- 2026-12-20 (step 4): A lost reply to "Change my User ID" (the device loses its new ID; its rooms join as new
  characters) is accepted as debt for step 6.
- 2026-12-20 (step 4, design notes shown to the user): `sheet.ts` needs no change; the server no longer renames a
  returning member on join; an old-style key also enters the role it already has; no "moved" flag (the device
  compares the ID in `joined`); revoke sends `access_revoked`; the "not found" notice shows when Recent rooms had
  this code and role or an ID was typed; e2e `joinAsPlayer` presses "Create my character sheet" by default so the
  3D-dice spec keeps passing.
- 2026-12-20 (step 5): Accepted: a last-build per-room key (a UUID) typed after its room moved counts as a User ID
  (S2-2) and joins as a new character with the "not found" notice; only older-format keys and `#k=` links show
  "This key is no longer valid."
- 2026-12-20 (step 6, default): Whoever changes a copied User ID first keeps it, including a room creator's place
  (debt P4). It follows from the costs accepted above; no undo is added.
- 2026-12-20 (step 6, default): No warning is added when a typed ID switches the device (Q5 stands), although someone
  could talk a player into typing an ID they also hold.
- 2026-12-20 (step 6, default): `access.keyCreatedAt` still reaches narrators' devices for one release (02.08) and is
  removed together with `identify`.
- 2026-12-20 (step 6, default): Debt P5 (a device offline during a change) and P6 (browser storage blocked) are Low and
  stay open as debt; they do not hold up the feature.
- 2026-12-20 (step 6): P1 (High) and P2 go back to step 5: moving a room closes that member's other connections;
  `changeId` only acts on the key the connection joined with; `changeId` is also limited per IP and skips rooms
  without connections for closing/broadcasting (the hash swap stays atomic for all rooms).
- 2026-12-20 (step 6): P3: add "Forget this User ID" to the home (ADR 02.09, scenarios in `home-user-id.feature`).
- 2026-12-20 (step 6): P5: wording fixed so only devices connected at that moment go home after a change.
- 2026-12-20 (step 6 re-review, default): The sender of an old `#k=` link decides which character it opens (debt P10);
  the per-IP limit on "Change my User ID" can delay people on the same Wi-Fi; tabs left open while the ID is forgotten
  are not cleaned up. All three accepted.
- 2026-12-20 (step 6): P9 fixed. Outside this feature, the 3D dice did not work in production: the user accepted
  `'wasm-unsafe-eval'` in the CSP's `script-src` (WebAssembly only, JavaScript `eval` stays blocked).

## Open questions
None.

## Impact (step 2, 2026-12-20; rerun with S2-1..S2-6 answered)

Behaviour items 10, 19, 20 and 22 were written before step 2; read them with Decisions S2-1 (a typed ID is kept
only once it finds a membership), S2-2 (item 22 covers base64url keys and `#k=` links only), S2-3 (joins send
`userId`) and S2-6 (item 20: nothing moves, no error). The ADRs below carry the final rules.

### ADRs
- New, Accepted 2026-12-20: 01.06 (one ID per device), 01.07 (unknown ID joins), 01.08 (per-room keys move), 02.06 (recovery
  never uses the ID up), 02.07 (home field holds the device ID), 02.08 (previous-build tabs, one release), 03.07
  (only the owner changes the ID), 03.08 (revoke keeps the hash, restore), 03.09 (narrators see "Joined"), 05.01
  (sheet made by the player; new area 05 Sheets).
- Superseded: 01.03 → 01.07, 01.04 → 01.06, 02.01 → 02.08, 02.03 and 02.04 → 02.06, 02.05 → 02.07, 03.01 → 03.08,
  03.02 → 03.09, 03.03 → 03.07. Their decisions changed, so "amended" in the section above became supersede.
- Still hold as written: 01.05 (its "narrator who issues" case simply no longer happens; `adopt` and `changeId`
  travel in WebSocket messages too), 03.04 (the field list grows by `joinedAt`, 03.09), 03.05, 03.06 (its list of
  screens is out of date; the rule, text plus Copy and Close, holds), 04.01, 04.02.

### Layer map
- **shared/protocol.ts**: client `changeId`, `restoreKey {memberId}`, `join.userId` (the device's ID, S2-3),
  `join.adopt`; `join.recover` and `join.sheet` become ignored; `identify`, `renewKey`, `issueKey` stay in the
  type for one release (02.08). Server `joined.created`, `AccessInfo.joinedAt`. Error codes `access_revoked`,
  `id_changed`; no `id_in_use` code (S2-6). A canonical-UUID check (`isUserId`) next to `parseUserId`. Old
  clients: new codes show the generic error text (`errorText` falls back to `bad_request`); new fields are ignored.
- **server/src/hub.ts**: `join` reordered: look up the ID including revoked rows first; known → return (outside the
  limiters), revoked → `access_revoked`, unknown UUID in `userId` → keyless-join checks and a new member with that hash,
  unknown bare `token` (UUID or base64url) → `tokenMiss` as today (S2-3). Role mismatch enters the existing role
  (Q14), so `joined.you.role` can differ from the request. `adopt` handling (01.08; device ID already in the room →
  plain return on the saved key, S2-6). `storedSheet` goes; `roll` refuses a player without a sheet (S2-5). `changeId`
  (`renewKey` as alias) closes connections in **every** room of the affected members with `id_changed`, so
  `dropMember` needs a cross-room form. `issueKey` → `forbidden`. New `restoreKey`. `keyChanges` covers
  `changeId`/`renewKey`/`revokeKey`/`restoreKey`. `access` adds `joinedAt`.
- **server/src/store.ts**: `addMember(code, name, role, token)` takes the device's ID; `findMemberByToken` returns
  revoked rows with a flag; `revokeKey` keeps the hash; `restoreKey`; `changeId(oldHash)` in a transaction,
  returning the affected member ids and rooms; `adoptId(memberId, newToken)`; `replaceKey` goes; `accessInfo` adds
  `created_at`. config.ts, http.ts, limiter.ts, cleanup.ts: none.
- **Database**: one `CREATE INDEX IF NOT EXISTS members_token_hash ON members(token_hash)`. No column, no row
  migration. New state: player members without a `sheets` row; revoked rows keep a real hash. Rows revoked before
  this release keep their random hash (their owners count as unknown).
- **client/src/store.ts**: a device ID (`userId` get/save/clear, compare-and-clear for `id_changed`); a typed ID is
  saved only after a join with it finds an existing membership, and the previous ID is kept for "Use my previous
  ID" until then (S2-1); room entries keep `token` only while not moved (01.08), but see Rollback; `forgetKey`
  stays for saved per-room keys that get `key_invalid` (the device then joins with its own ID, 01.08). `userid.ts`: `joinPlan` shrinks to "same / other / invalid"; a `newUserId()` helper from
  `crypto.getRandomValues`. `recover.ts` and `net.ts identifyKey` go.
- **client/src/home.ts**: field filled with the device ID (not per code and role); empty means the device ID
  (S2-4); a typed UUID is a switch, a typed base64url key moves its room (S2-2); the "Join as a new character?"
  question and the `joinNew` notice go; new notices (access removed, ID changed on another device). `main.ts`:
  `EnterOpts.recover` goes; an old `#k=` link moves its room (01.08).
- **client/src/room/room.ts**: join sends the device ID as `userId` (or a saved key as `token` plus `adopt`);
  `joined.created` + Recent rooms or a typed ID → Q15 notice, with "Use my previous ID" when a typed ID made the
  new membership and the device has a previous ID (S2-1); a role other than the one asked → reopen with that role (Q14); `id_changed` and
  `access_revoked` handling; menu "My User ID" / "Change my User ID". `keyscreen.ts`: no code, name or date;
  `issued`/`recovered` variants go; migration text. `player.ts`: no-sheet state with "Create my character sheet",
  rolls off (Q17). `narrator.ts`: "New key" and the issued-key screen go; "Restore access"; "Joined"; "No sheet
  yet" slide for sheetless players (today `slides()` skips players without a sheet). `sheet.ts`: rolls disabled
  state. `i18n.ts`: about 12 strings removed (`newKey`, `newKeyWarn`, `issued*`, `keyRecovered`, `switchAsk`,
  `joinNewAsk`, `keyCreated`, `recoveryKey`, ...) and the texts of item 30 added. `style.css`: no-sheet card.
  Service worker: none (hashed assets).
- **Specs** (step 3): `recovery-key.feature` (new key, key screen), `account-recovery.feature` (single-use,
  switch question, key no longer valid, creator), `home-user-id.feature` (field per code and role, join paths),
  `narrator-access-management.feature` (give a key, key date, creator's key) are largely rewritten; new
  scenarios for change-my-ID, migration, revoke/restore, no-sheet, Q14 to Q17. `home-site-qr.feature` and
  `3d-dice.feature`: unchanged text, but see Risks for 3d-dice. Diagrams `recovery-key.md` and `recovery-id.md`
  describe flows that go away; step 4 writes `player-id.md` and marks the replaced flows.
- **Tests**: `test/integration/server.test.ts` sections "recovery keys", "single-use recovery links", "room
  creator" (S7 key-not-used-up, cut off with new key), narrator `issueKey` and the S4/S6 blocks are rewritten;
  "made-up token gets key_invalid" stays for a bare `token` (S2-3); new tests for unknown `userId` join under the
  limiters, revoked join, changeId across rooms and its transaction, restore, adopt and the already-in-room case
  (S2-6), roll without a sheet refused (S2-5), Q14 role mismatch, old-client compatibility. `test/unit/userid.test.ts` rewritten. e2e: `helpers.ts` (`userIdOf` reads per-room tokens;
  `closeKeyScreen` assumes a key screen on every first join in a room, now only on the device's very first join),
  `home-user-id.spec.ts`, `recovery-key.spec.ts`, `narrator-keys.spec.ts` rewritten.
- **README**: "Identity", "Recovery key (User ID)", "Narrator tools" bullets, the security limits line (key
  changes), the protocol tables (`join`, `identify`, `renewKey`, `issueKey`, new `changeId`, `restoreKey`, error
  codes) and the Structure lines for `recover.ts` and `userid.ts`. No env var, no deploy change.
- **Debt** (step 6): S2 (a copied ID plays unnoticed) returns as an accepted risk, wider (every room); S7's
  creator-printout case dissolves into it; new accepted costs of the Constraints section; recheck S4/S6 with
  unknown-ID joins.

### Risks
- **Wrong ID typed** (02.07), reduced by S2-1: the device keeps its previous ID until the typed one finds a
  membership, so a typo makes one stray empty membership in one room and the Q15 notice offers "Use my previous
  ID". On a device with no ID yet the notice shows without that button. No longer a risk to the device's real ID.
- **Typed old per-room UUID key** (S2-2): keys made since 2026-12-19 are UUIDs; typing one finds its membership,
  so it becomes the device's ID (a switch). The device's previous ID is then gone unless written down, and other
  Recent rooms become new memberships with the Q15 notice. Narrow: only keys from the last build, and only when
  typed by hand; saved keys and `#k=` links still move their room (01.08).
- **Old tabs and unknown UUIDs**: resolved by S2-3. A tab of the previous build sends a bare `token`, which keeps
  "unknown gets `key_invalid`" for one release, so it sees "key no longer valid" and makes nothing.
- **Stray memberships take slots**: devices still on old keys (after `key_invalid`, 01.08), a second device of the
  same person, a wrong typed ID, and rooms after a real switch each make a new membership; each takes a player
  slot (8) or a narrator slot (4, with a saved narrator key) until a narrator deletes it.
- **Tab race on `id_changed`**: the asking tab gets `newKey` and other tabs of the same device get `id_changed` on
  different sockets; a tab that reads storage before the new ID is written would wrongly show "changed on another
  device". Clear the stored ID only if it still is the old one, and let a tab retry once (step 4).
- **`changeId` from a room still on an old per-room key** (an `id_in_use` entry): it must not replace the device's
  ID, or every other room breaks. Step 4 must either change only that room's key or hide the item there.
- **Rollback of the client**: the previous client reads per-room `token`s; if the new client stops writing them,
  a rollback makes every Recent room join without a key (new characters). Keep writing `token` (the device ID) in
  each room entry for one release. Server rollback is safe (additive index; `revoked_at` still refused; a sheet is
  made on join).
- **Uncommitted 3D-dice work** (someone else's): `client/src/store.ts`, `room/room.ts`, `room/player.ts`,
  `i18n.ts`, `sheet.ts`, `style.css`, `content/app-sheet.css`, `room/dice3d.ts`, `e2e/dice3d.spec.ts`,
  `.specs/features/3d-dice.feature`. Five of them are in this feature's path, and `e2e/dice3d.spec.ts` rolls right
  after `joinAsPlayer`, which breaks once a new player has no sheet (05.01). Commit that work first. (`hub.ts` and
  `server.test.ts` are no longer uncommitted: S5 is in 71bb709.)
- **Performance**: `changeId` updates one row per membership and drops connections across rooms; bounded by room
  expiry and the key-change limit. The new index keeps it a lookup.

### Other features
- `home-steps` (on hold): items 5, 6, 7, 10, 11 and its Scope "Out" change as its status note says. With Q14–Q17
  answered: item 5's "an ID of the other role switches I am" becomes "the role the ID has in the room wins" (01.06);
  the "new character" question goes (02.07); item 7's rows join with the device's current ID (Q16); item 10's
  `#k=` link moves that room (01.08); item 11's notices become "access removed", "ID changed on another device" and
  Q15. Its file is not changed by this step.

### Questions raised in step 2 (answered 2026-12-20)
All six answered with the recommended option; see Decisions "(step 2)". Folded into the ADRs as follows.
- **S2-1 Wrong ID typed**: answered (b), keep the previous ID until the typed one finds a membership; Q15 notice
  with "Use my previous ID" (02.07, 01.07).
- **S2-2 Typed old per-room UUID key**: answered (a), a typed UUID is always a switch; only base64url keys and
  `#k=` links move a room (01.08, 02.07).
- **S2-3 Old tabs and unknown UUIDs**: answered (a), the current client sends `userId`; a bare `token` keeps
  "unknown gets `key_invalid`" for one release (01.07, 02.08).
- **S2-4 Empty home field**: answered (a), empty means the device's ID; a second ID needs another browser or
  device (01.06, 02.07).
- **S2-5 Roll without a sheet**: answered, the server refuses it (`forbidden`) as well as the UI (05.01).
- **S2-6 `id_in_use`**: answered, not an error; the join goes on with the saved key (01.08).

### Deviations (step 2), all resolved
- The section above asked to amend 01.03, 01.04, 02.01, 02.05, 03.01 and 03.02; their decisions change, and accepted
  ADRs are not rewritten, so each got a superseding ADR (accepted with the new ADRs). 01.05 and 03.06 hold as
  written.
- New error code `access_revoked` (item 7 needs one): accepted with 01.07 and 03.08.
- Item 20's "the move is refused (`id_in_use`)": confirmed as "nothing moves, the join goes on" (S2-6, 01.08).
- 05.01's server refusal of `roll` without a sheet: confirmed (S2-5).
- Q16 "Recent rooms always join with the current ID" has one exception, an entry not moved by item 20: accepted
  with 02.07.
- Rollback (Constraints) holds only if the new client keeps writing the ID as each room entry's `token` for one
  release: carried to step 4 as a requirement (Risks).
- Constraints list `server/src/hub.ts` and `test/integration/server.test.ts` as uncommitted; S5 is committed
  (71bb709), so only the client files and the 3D-dice files overlap. Informational.
- Rerun: 01.08 now says what happens when a saved per-room key is unknown on the new client (the device drops it
  and joins with its own ID, Q15 notice). This follows from S2-3 plus Q15/Q16; before S2-3 the server made the new
  membership itself.
- (step 5, default) The limit on joins that make a new member (30 a minute per IP) is now `JOINS_PER_MINUTE`, like
  `ROOMS_PER_MINUTE`; the UI tests raise it and `MAX_CONNECTIONS_PER_IP`, because every test joins with a User ID
  the room does not know, all from one address.
- (step 5, default) A pre-join player screen with no local sheet shows the "Connecting…" card; the "Create my
  character sheet" card appears once the room answers.
- (step 5, default) `access_revoked` keeps the room in Recent rooms (the narrator may restore access).
- (step 5, default) A malformed `join.adopt` is ignored (the join goes on with the per-room key); a malformed
  `join.userId` gets `bad_request`.
- (step 5, default) After a Q14 reopen in the other role, a room moved from a per-room key shows the regular "Your
  User ID" screen (if the ID was never shown), not the move note.
- (step 5 follow-up, default) Changes of User ID are limited to 10 a minute per IP, fixed like the per-member limit.
- (step 5 follow-up, default) "Forget this User ID" also removes the narrator keys and sheet copies on the device, as ✕
  does for one room; the typed room code stays in its field.
- (step 5 follow-up, default) A room tab left open after the ID was forgotten reconnects with the ID it already plays
  with and saves neither the ID nor the room. If the device has a new ID by then, the tab follows that one, as after
  any switch.
- (step 5 follow-up, default) A tab whose room just moved to the device's ID counts as playing with it at once, so "My
  User ID" and "Change my User ID" show without reopening the room.
