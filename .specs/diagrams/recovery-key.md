> **Superseded in part (2026-12-20):** one User ID per device replaces the per-room key flows here; see `player-id.md`.

# Recovery key: design

> **Partly replaced by [`recovery-id.md`](recovery-id.md)** (2026-12-19): the key screen (flow 1), recovery (flow 2, now from the home User ID field), the issued key (flow 4), `qr.ts`/`recoveryUrl` and key format follow that design. This file stays as the record of the earlier feature.

Step 4 of the feature workflow, 2026-12-19. Inputs: `.specs/prompts/recovery-key.md`, ADRs 01.01–03.05,
`recovery-key.feature`, `account-recovery.feature`, `narrator-access-management.feature`.

**Amended 2026-12-19** after the step 6 security review: ADR 02.02 (single-use recovery links), ADR 04.02 and its
addendum (protected room creator; removing a narrator replaces the narrator invite key), the S1 and S4 fixes, the
"Online: N connections" label and the new texts of the prompt's "(step 3, amendment)" decisions. The diagrams below
show the amended design; items added by the amendment are marked **(A)**. The amendment's own change plan and test
plan are at the end ("Amendment change plan", "Amendment test plan"); the original plans above them are kept as the
record of what the first implementation did. **Second review (S6-S9)**, also 2026-12-19: see "Second review
changes" at the very end; the overview and flows below already show them.

## Overview

The recovery key is the member token the device already keeps (ADR 01.01). The feature adds four things around it:

1. **Showing it.** A new client module `room/keyscreen.ts` draws the "Your recovery key" screen (QR of
   `/r/CODE#k=KEY`, room code, name, date, warning, Print, Close). The room shell opens it after a first join
   (a `join` sent without a saved token), from the menu ("Recovery key"), and after "New key". The narrator
   view opens a variant of it once for a key it issued to a player. Printing uses `window.print()` and an
   `@media print` block in `style.css`.
2. **Coming back with it.** `main.ts` reads `#k=KEY` on `/r/CODE`, removes the fragment, and hands over to a new
   `recover.ts`: it asks the server who the key belongs to (`identify` → `identity`, over a short-lived socket),
   asks "switch from Bruno to Ana?" when the device already holds another member of that role, saves the key in
   the `rooms` entry, and opens the room as usual. The room's normal `join` then sends that token.
3. **Failing loudly.** The server answers any unknown, replaced, revoked, deleted or other-role token with
   `key_invalid` and never creates a member for it (ADR 01.03). The client forgets that key (compare-and-delete)
   and shows "This key is no longer valid." on the home screen with a "Join as a new character" button.
4. **Managing it.** Any member can `renewKey`. Narrators can `issueKey` / `revokeKey` for player characters,
   `kick` a player ("Delete character") or another narrator ("Remove narrator"), and receive a narrator-only
   `access` message (key date, last online, devices online, revoked). The database gets two nullable columns on
   `members` (ADR 03.01).
   `renewKey`, `issueKey` and `revokeKey` share a limit of 10 per minute per acting member (S5, added
   2026-12-20); over it the sender gets `rate_limited` and nothing changes.

All SQL stays in `Store`, all messages in `Hub`, all shared types in `shared/protocol.ts`. Role-only UI stays in
`NarratorView`; what every member has (recovery key, new key, key_invalid handling) goes in the `Room` shell.

The amendment **(A)** adds, without new messages or error codes:

5. **Single-use links (ADR 02.02).** `recover.ts` tells the room it is a recovery unless the device already holds
   exactly that key; the room's `join` then carries `recover: true` until the first `joined`. The server replaces
   the key, cuts the member's other connections off with `key_invalid` and answers `joined` with the new token. The
   room opens the own key screen with the line "This is a new key. Your old printout no longer works."
6. **Protected creator (ADR 04.02).** `rooms.creator_member_id` is set by the first narrator member ever created
   (and by the migration for existing rooms). `Member.creator` tells narrator clients to hide "Remove narrator";
   the server refuses it with `forbidden` anyway. Removing any narrator also replaces the narrator invite key.
7. **A tab follows the device's character (S1, Option B, decided in step 4 amendment).** On every (re)connect a
   tab joins with the device's saved key and, after its first join, the name stored with it, so it never renames
   the saved character to its own old name. The saved entry is written compare-and-set and forgotten
   compare-and-delete against the key that tab used. The local sheet copy is stored per member
   (`sheet:CODE:MEMBERID`), and view messages wait until the server confirms the join, so unsent edits only ever go
   to their own character.
8. **A real key is never blocked (S4, S6).** For token joins and `identify` neither the per-IP join rate (`joins`)
   nor the failed-join block applies to a key that works; the block is checked only after the key turned out not to
   work. Joins without a key keep `joins` and the block before the room check. At the per-IP connection cap, the
   IP's oldest connection that has not joined is closed to make room (the cap itself stays).
9. **Second review (S7-S9).** A recovery with the room creator's key is an ordinary join (ADR 02.03). The
   server ignores `leave {deleteSheet}` from narrators. "Recent rooms" and the code box join with the saved
   character's name when the device holds a key for that room and role.

## Modules

```mermaid
classDiagram
  direction LR

  class main_ts["main.ts"] {
    <<changed>>
    parse /r/CODE#gm= and #k=
    goHome(notice?: HomeNotice)
    enterRoom(code, role, name, opts?: EnterOpts) (A)
  }
  class recover_ts["recover.ts"] {
    <<new>>
    recover(code, key, enter, home)
    enter(..., recover: key not held) (A)
  }
  class dialog_ts["dialog.ts"] {
    <<new>>
    confirmDialog(text, ok, cancel) Promise~boolean~
  }
  class home_ts["home.ts"] {
    <<changed>>
    renderHome(root, enter, notice?: HomeNotice, prefill?)
    joinNew button
  }
  class net_ts["net.ts"] {
    <<changed>>
    Connection
    identifyKey(code, token) Promise~identity | error~
  }
  class store_c["client store.ts"] {
    <<changed>>
    RoomEntry + memberId?, keyCreatedAt?
    rooms.saveIfMine(entry, usedToken) (A)
    rooms.forgetKey(code, role, token, opts?) (A: narratorKey opt)
    localSheet per member: sheet:CODE:MEMBERID, clearAll(code) (A)
  }
  class Room {
    <<changed>>
    join(): follows the saved character and name (A), recover flag until joined (A)
    views' sends wait for joined (A)
    onMsg: joined / newKey / key_invalid / kicked (A)
    menu: Recovery key, New key
    RoomContext.redrawMembers(), forgetSaved() (A)
  }
  class RoleView {
    <<changed>>
    memberInfo?(m) string
  }
  class NarratorView {
    <<changed>>
    access map
    memberActions: Revoke access, New key, Delete character, Remove narrator (not for creator, A)
    memberInfo: key date, last online, connections (A), no access
    onMessage: access, newKey (issued)
  }
  class PlayerView {
    <<changed>>
    localSheet calls carry me.id (A)
    leave+delete uses ctx.forgetSaved() (A)
  }
  class keyscreen_ts["room/keyscreen.ts"] {
    <<new>>
    openKeyScreen(opts) close()
    opts.recovered: old printout line (A)
    issued: works once line (A)
  }
  class qr_ts["room/qr.ts"] {
    <<changed>>
    qrSvg(text, label)
    recoveryUrl(code, token)
  }
  class i18n_ts["i18n.ts"] {
    <<changed>>
    new PT/EN strings
    keyRecovered, issuedOnce, connectionsOnline(n) (A)
  }
  class protocol_ts["shared/protocol.ts"] {
    <<changed>>
    identify, renewKey, issueKey, revokeKey
    identity, newKey, access, joined.keyCreatedAt
    AccessInfo, key_invalid
    join.recover?: true (A)
    Member.creator?: true (A)
  }
  class Hub {
    <<changed>>
    join(): key_invalid, recover rotates (A), claims creator (A)
    identify()
    tokenMiss(c, code) S4 order (A)
    renewKey / issueKey / revokeKey
    kick: creator forbidden, gm removal rotates gm key (A)
    dropMember(code, id, msg, except?)
    members() adds creator (A)
    presence() also sends access()
  }
  class Store {
    <<changed>>
    findMemberByToken + revoked_at IS NULL
    addMember sets key_created_at
    replaceKey(id) token
    revokeKey(id)
    keyCreatedAt(id)
    accessInfo(code) AccessRow[]
    creatorOf(code) string|null (A)
    claimCreator(code, memberId) (A)
  }
  class db_ts["db.ts migrate()"] {
    <<changed>>
    + key_created_at, revoked_at
    + rooms.creator_member_id, backfilled (A)
  }

  main_ts --> recover_ts
  main_ts --> home_ts
  recover_ts --> net_ts
  recover_ts --> dialog_ts
  recover_ts --> store_c
  Room --> RoleView
  RoleView <|.. NarratorView
  RoleView <|.. PlayerView
  PlayerView --> store_c
  Room --> keyscreen_ts
  Room --> dialog_ts
  Room --> store_c
  NarratorView --> keyscreen_ts
  keyscreen_ts --> qr_ts
  net_ts ..> protocol_ts
  Hub ..> protocol_ts
  Hub --> Store
  Store --> db_ts
```

## Data

Two nullable columns on `members` (ADR 03.01) and, with the amendment, one nullable column on `rooms` (ADR 04.02),
all added in `migrate()`. No table rebuild, no new foreign key.

```mermaid
erDiagram
  rooms ||--o{ members : has
  rooms |o..o| members : "creator (A), no FK"
  members ||--o| sheets : "player has"
  rooms ||--o{ rolls : keeps

  rooms {
    TEXT code PK
    INTEGER created_at
    INTEGER last_entered_at
    TEXT gm_key_hash "narrator invite key, replaced by gmInvite and (A) by removing a narrator"
    TEXT creator_member_id "(A) NEW, nullable, no FK, NULL = no narrator yet, stays set after that member is gone"
  }
  members {
    TEXT id PK
    TEXT room_code FK
    TEXT token_hash "SHA-256 of the key, replaced by renew, issue and (A) recover, throwaway hash on revoke"
    TEXT name
    TEXT role "player | gm"
    INTEGER created_at
    INTEGER last_seen_at "shown as last online"
    INTEGER key_created_at "NEW, nullable, filled from created_at by the migration"
    INTEGER revoked_at "NEW, nullable, NULL = key valid"
  }
  sheets {
    TEXT member_id PK "ON DELETE CASCADE"
    TEXT data
  }
  rolls {
    INTEGER id PK
    TEXT member_id "no FK: history keeps the name"
    TEXT name
  }
```

Reads use `COALESCE(key_created_at, created_at)` so rows written by an older build after a rollback still have a date.

**(A) Migration for `creator_member_id`**, guarded by `PRAGMA table_info(rooms)` like `gm_key_hash`:

```sql
ALTER TABLE rooms ADD COLUMN creator_member_id TEXT;
UPDATE rooms SET creator_member_id =
  (SELECT m.id FROM members m WHERE m.room_code = rooms.code AND m.role = 'gm' ORDER BY m.created_at, m.id LIMIT 1);
```

Rooms without a narrator stay `NULL`; the next new narrator claims the slot with
`UPDATE rooms SET creator_member_id = ? WHERE code = ? AND creator_member_id IS NULL`. Cleanup is unchanged (the
column goes with the room).

**(A) Client storage.** The local sheet copy moves from `sheet:CODE` (`{ sheet, dirty }`) to
`sheet:CODE:MEMBERID` (same value). A copy still under the old key belongs to a saved entry written by an earlier
build (no `memberId`); `rooms.save` moves it to the new key when that entry first gets its member id **with the same
key** (the first `joined` of the new build, or `recover.ts` saving the key the device already held). Otherwise it is
left unread and removed by `localSheet.clearAll` (room not found, forgetting the room). Copies of characters the
device no longer plays are kept (decision, step 4 amendment).

## Flows

### 1. First join and the key screen

Covers new player, room creator and narrator via narrator link: all three are a `join` without a saved token.

```mermaid
sequenceDiagram
  actor U as User
  participant R as Room (client)
  participant LS as localStorage
  participant H as Hub
  participant S as Store

  U->>R: enterRoom(code, role, name)
  R->>LS: rooms.get(code, role) → none
  R->>H: join {code, role, name, sheet?, gmKey?} (no token)
  H->>H: joins.hit, failedJoins.blocked? (before the room check, unchanged)
  H->>S: addMember(code, name, role) — key_created_at = now
  S-->>H: member, token
  opt role gm (A)
    H->>S: claimCreator(code, member.id) — only if creator_member_id IS NULL
  end
  H-->>R: joined {you, token, keyCreatedAt, members (creator flag, A), ...}
  R->>LS: rooms.saveIfMine({code, role, name, token, memberId, keyCreatedAt}, sentToken)
  Note over R: sentToken was empty → first join
  R->>U: openKeyScreen(own): QR of /r/CODE#k=TOKEN, code, name, date, warning
  U->>R: Close (or Print → window.print())
  Note over R: room is already behind the screen
  H-->>R: presence, access (narrators only)
```

A reconnect or a returning device sends the saved token, so the screen does not open again. Members from before
the feature also send a saved token: no screen (requirement 20). The first narrator ever created in a room is the
room's creator; that can only be the device that got the narrator key from `POST /api/rooms` (ADR 04.02).

### 2. Recovery via `/r/CODE#k=KEY` (amended: single-use, ADR 02.02; S4)

```mermaid
sequenceDiagram
  actor U as User
  participant M as main.ts
  participant RC as recover.ts
  participant N as net.identifyKey
  participant H as Hub
  participant S as Store
  participant LS as localStorage
  participant D as confirmDialog
  participant R as Room
  participant O as Ana's other connections

  U->>M: opens /r/ABCD2345#k=KEY (camera scan)
  M->>M: read k, history.replaceState(path) — fragment gone
  M->>RC: recover(code, key)
  RC->>N: identifyKey(code, key)
  N->>H: identify {code, token}  (own short-lived socket)
  H->>S: findMemberByToken(code, key) (no joins.hit: S6)
  alt key does not work (A: S4 order)
    H->>H: tokenMiss: blocked? → rate_limited (says nothing about the room)
    H->>H: failedJoins.hit, roomExists?
    alt room missing
      H-->>N: error room_not_found
      RC->>M: goHome("Room not found")
    else room exists
      H-->>N: error key_invalid
      RC->>M: goHome({text: key_invalid, joinNew: {code}})
    end
  else key valid (never blocked, A)
    H-->>N: identity {code, role, memberId, name} — read-only, nothing spent
    RC->>LS: rooms.get(code, role)
    opt device holds another member of this role
      RC->>D: "Switch from Bruno to Ana?"
      alt Cancel
        RC->>M: enterRoom(code, role, Bruno) — stored key unchanged, Ana's key not spent
      else Switch
        Note over RC,LS: (A) no sheet clearing: copies are per member, Bruno's unsent edits stay tagged
      end
    end
    RC->>LS: rooms.save({code, role, name: Ana, token: KEY, memberId})
    RC->>M: enterRoom(code, role, Ana, {recover: savedToken !== KEY}) (A)
    M->>R: openRoom(..., {recover})
    R->>H: join {code, role, name: Ana, token: KEY, recover: true} (A, flag kept until joined)
    H->>H: findMemberByToken, role matches (no joins.hit: S6)
    Note over H: existing member: no room-limit check, no rename
    opt recover and not the room's creator (A, S7)
      H->>S: replaceKey(ana) → NEW, key_created_at = now
      H-->>O: error key_invalid, close (dropMember)
    end
    H-->>R: joined {token: NEW, keyCreatedAt}
    R->>LS: rooms.saveIfMine({..., token: NEW}, KEY)
    R->>U: (A) openKeyScreen(own, recovered): new QR + "This is a new key. Your old printout no longer works."
    H-->>R: presence, access (narrators)
  end
```

Without the flag (the device already held exactly `KEY`, e.g. scanning your own printout on the device that made it)
the join is an ordinary return: no key change, no key screen, other tabs stay. The same holds with the flag when the
key is the room creator's (S7): `joined.token` equals the key sent, so the room shows no key screen. A player key and a narrator key of
the same room live in separate entries (`CODE:player`, `CODE:gm`), so recovering one never asks about the other.
Accepted risk (ADR 02.02): if the connection drops after `replaceKey` but before `joined` arrives, the device and the
printout both hold a dead key; the retried join (still flagged) gets `key_invalid`.

### 3. Own "New key"

```mermaid
sequenceDiagram
  actor U as Ana (phone)
  participant R as Room (phone)
  participant H as Hub
  participant S as Store
  participant T as Ana (tablet)
  participant G as Narrator devices

  U->>R: menu → New key
  R->>U: confirmDialog("old key stops working everywhere")
  U->>R: Confirm
  R->>H: renewKey
  H->>S: replaceKey(ana) — new hash, key_created_at = now, revoked_at = NULL
  S-->>H: token
  H-->>R: newKey {memberId: ana, token, keyCreatedAt}
  R->>R: rooms.saveIfMine({..., token}, sentToken), openKeyScreen(own)
  H-->>T: error key_invalid, then close
  T->>T: rooms.forgetKey(code, role, oldToken) — no-op if the entry already holds the new token
  T->>T: exit → home "This key is no longer valid." + Join as a new character
  H-->>G: presence, access (new keyCreatedAt)
```

Accepted risk (Decisions, step 2): if the phone's connection drops before `newKey` arrives, the phone is locked out.

### 4. Narrator actions on members (amended: ADR 04.02 and addendum)

```mermaid
sequenceDiagram
  actor N as Narrator Rui (creator)
  participant NV as NarratorView
  participant H as Hub
  participant S as Store
  participant P as Ana's devices
  participant G as Other narrators (Bia)

  Note over N,NV: every action needs a second tap (tap again), tapping elsewhere cancels
  alt Revoke access
    NV->>H: revokeKey {memberId: ana}
    H->>H: me.role gm? target player in my room?
    H->>S: revokeKey(ana) — throwaway hash, revoked_at = now
    H-->>P: error key_invalid, close
    H-->>G: presence, access (revoked: true)
    H-->>N: presence, access
  else New key
    NV->>H: issueKey {memberId: ana}
    H->>S: replaceKey(ana)
    H-->>N: newKey {memberId: ana, token, keyCreatedAt} (this connection only)
    NV->>N: openKeyScreen(issued): QR + Share + Print, hint + (A) "It works once: ..."
    H-->>P: error key_invalid, close
    H-->>G: presence, access (new keyCreatedAt, revoked: false)
    Note over P,H: when the player opens it, flow 2 runs with recover: the key Rui saw dies (A)
  else Delete character
    NV->>H: kick {memberId: ana}
    H->>S: removeMember(ana) — sheet cascades
    H-->>P: kicked, close ("The narrator removed you from the room.")
    H-->>G: sheetRemoved, presence, access
  else Remove narrator (target Bia: not self, not the creator)
    NV->>H: kick {memberId: bia}
    H->>S: creatorOf(code) (A)
    alt bia is the creator (A)
      H-->>N: error forbidden — nothing changes
    else
      H->>S: removeMember(bia)
      H->>S: rotateGmKey(code) (A) — new key is sent to nobody, old #gm= links die
      H-->>G: kicked, close
      H-->>N: presence
    end
  end
```

Invalid requests: a player sending `issueKey`/`revokeKey`/`kick` gets `forbidden`; a narrator targeting a narrator with
`issueKey`/`revokeKey`, themselves with `kick`, or a member of another room gets `bad_request`; **(A)** a narrator
other than the creator targeting the creator with `kick` gets `forbidden`. `NarratorView` hides "Remove narrator"
when `m.creator`, so honest clients never send it. After a removal, narrators press "Narrator invite" to get a
working link again.

### 5. Stale saved key (amended: S4 order)

```mermaid
sequenceDiagram
  actor U as User
  participant R as Room
  participant LS as localStorage
  participant H as Hub
  participant HM as home.ts

  U->>R: open room (recent list, code box or /r/CODE; name = saved character's name, S9)
  R->>H: join {code, role, name, token: OLD}
  H->>H: findMemberByToken(code, OLD) (no joins.hit: S6)
  alt valid member of this role
    H-->>R: joined (even from an IP blocked for failed joins, A)
  else IP blocked (A)
    H-->>R: error rate_limited (room existence not revealed)
    R->>R: toast "Too many actions. Wait a moment."
  else room gone
    H->>H: failedJoins.hit(ip)
    H-->>R: error room_not_found
    R->>LS: rooms.forget(code, role), localSheet.clear(code) (every member's copy)
    R->>HM: exit("Room not found. Check the code.")
  else token matches no valid member of this role
    H->>H: failedJoins.hit(ip)
    H-->>R: error key_invalid (no member created)
    R->>LS: rooms.forgetKey(code, role, OLD) — entry + that member's sheet copy, only if entry.token === OLD
    R->>LS: profile.role = role
    R->>HM: exit({text: "This key is no longer valid.", joinNew: {code}})
    U->>HM: Join as a new character (name from the name field)
    HM->>R: enterRoom(code, role, name) — no saved token → flow 1, new key screen
    Note over HM,H: narrator without narrator key → narrator_key error, as today
  end
```

`tokenMiss(c, code)` is the one place for this order, used by `join` (token given) and `identify`:
`if (failedJoins.blocked(ip)) rate_limited; failedJoins.hit(ip); roomExists ? key_invalid : room_not_found`.
A join **without** a token keeps today's order: `joins.hit` → `blocked` → room check → narrator key → limits.

### 6. A stale tab (amended: S1, Option B)

Tab A still has "Bruno" open (or offline) when tab B on the same device switches to "Ana" with her recovery key.

```mermaid
sequenceDiagram
  participant A as Tab A (Bruno)
  participant LS as localStorage
  participant B as Tab B (Ana)
  participant H as Hub

  B->>LS: rooms[CODE:player] = Ana (flow 2), sheet:CODE:ana
  Note over A: offline edit → sheet:CODE:bruno {dirty: true}
  alt narrator deletes Bruno while tab A is still connected
    H-->>A: kicked
    A->>LS: rooms.forgetKey(code, player, BRUNO, {narratorKey}) → no-op (entry is Ana's)
    A->>A: exit("The narrator removed you from the room.")
  else tab A reconnects
    A->>LS: rooms.get → Ana's entry
    Note over A: (A) the tab follows the saved character: token ANA, name "Ana" from storage; sends wait
    A->>H: join {name: Ana, token: ANA}
    H-->>A: joined {you: ana}
    A->>LS: rooms.saveIfMine(Ana, ANA), localSheet.load(code, ana) (clean)
    Note over A,LS: Bruno's edits stay under sheet:CODE:bruno until a tab plays Bruno again
  end
  Note over B,LS: opening the room later still gives Ana
```

The tab's first join (from the home screen or a recovery link) uses the name it was opened with. Since S9 the home
screen passes the saved character's name when the device holds a key for that room and role, so the name field no
longer renames a saved character; renaming goes through the room's own rename. If the saved entry is gone when a joined tab reconnects, it keeps its
own key: a key that stopped working is reported (`key_invalid`) instead of silently making a new character.
"Recovery key" in the menu shows the saved character's key.

## Change plan

The first implementation's plan, kept as done. The amendment's changes are in "Amendment change plan" below.

### shared/

| File | Change | Why |
|---|---|---|
| `shared/protocol.ts` | `ClientMsg` + `identify {code, token}`, `renewKey`, `issueKey {memberId}`, `revokeKey {memberId}` | ADR 03.03 |
| | `ServerMsg` + `identity {code, role, memberId, name}`, `newKey {memberId, token, keyCreatedAt}`, `access {members: Record<string, AccessInfo>}`; `joined` + `keyCreatedAt: number` | ADR 03.03; `memberId` and `keyCreatedAt` are additions, see Deviations |
| | `export interface AccessInfo { keyCreatedAt: number; lastSeenAt: number; devices: number; revoked: boolean }` | one type for server and narrator view |
| | `ErrorCode` + `'key_invalid'` | ADR 01.03 |

### server/

| File | Change | Why |
|---|---|---|
| `server/src/db.ts` | `migrate()`: if `members` lacks `key_created_at`, `ALTER TABLE members ADD COLUMN key_created_at INTEGER` then `UPDATE members SET key_created_at = created_at WHERE key_created_at IS NULL`; if it lacks `revoked_at`, add `revoked_at INTEGER`. `SCHEMA` unchanged (same pattern as `gm_key_hash`). | ADR 03.01, additive |
| `server/src/store.ts` | `findMemberByToken`: `AND revoked_at IS NULL` | revoked keys never match |
| | `addMember`: also writes `key_created_at = now` | key date for new members |
| | `replaceKey(id): string`: new 24-byte token, `token_hash`, `key_created_at = now`, `revoked_at = NULL` | own and narrator "New key" |
| | `revokeKey(id)`: `token_hash` = hash of throwaway bytes, `revoked_at = now` | ADR 03.01, two guards |
| | `keyCreatedAt(id): number` (`COALESCE`) | for `joined` |
| | `accessInfo(code): { id; keyCreatedAt; lastSeenAt; revoked }[]` for `role = 'player'` | narrator access view |
| `server/src/hub.ts` | `join`: a `token` given but no valid member, or of the other role → `failedJoins.hit`, `key_invalid`, return. No token → unchanged. `joined` gets `keyCreatedAt`. | ADR 01.03 |
| | `identify(c, msg)` (before the `me` check, like `join`): validate code and token (string, ≤ 100 chars), `joins.hit` / `failedJoins.blocked` → `rate_limited`; room missing → failed hit + `room_not_found`; no member → failed hit + `key_invalid`; else `identity`. Never attaches. | ADR 03.03, room check first |
| | `dropMember(code, memberId, msg, except?)`: send `msg` to each connection of that member, detach, close | one place for kick / renew / issue / revoke |
| | `renewKey`: any member; `replaceKey(me.id)`, `newKey` to `c`, `dropMember(..., key_invalid, c)`, `presence` | requirement 9 |
| | `issueKey` / `revokeKey`: `me.role === 'gm'` else `forbidden`; target player in same room else `bad_request`; store call; `newKey` to `c` (issue only); `dropMember(..., key_invalid)`; `presence` | requirements 15, 16 |
| | `kick`: allow a `gm` target when `target.id !== me.id` | Remove narrator (step 2 decision) |
| | `access(code)`: build `AccessInfo` from `store.accessInfo` + device count per member from `this.rooms`; send only to `gm` connections. Called at the end of `presence()`. | ADR 03.03, privacy in one place |
| `server/src/http.ts`, `config.ts`, `limiter.ts`, `cleanup.ts`, `health.ts` | none | no new env var, CSP unchanged |

No new log lines. The only log remains `console.error('message failed', e)`, which logs the error, not the message.

### client/

| File | Change | Why |
|---|---|---|
| `client/src/main.ts` | Read `k` beside `gm` from the hash; remove the hash (already done); if path matches and `k` is set, `recover(code, k, enterRoom, goHome)` instead of `renderHome`. `goHome(notice?: HomeNotice)`. | requirement 5 |
| `client/src/recover.ts` (new) | `recover()`: `identifyKey` → on error go home with the right notice → switch prompt via `confirmDialog` when `rooms.get(code, role)` holds another token and another `memberId` → on Switch `localSheet.clear(code)` for players → `rooms.save` with the key, server name and `memberId` → `enterRoom`. Network failure → home with `offline` notice. | keeps main.ts a router |
| `client/src/dialog.ts` (new) | `confirmDialog(text, ok, cancel): Promise<boolean>` using the existing `.modal` / `.mbox` styles, appended to `body`, Escape = cancel | switch prompt (before a room exists) and own "New key" warning |
| `client/src/net.ts` | `identifyKey(code, token)`: opens a plain `WebSocket` to `/ws`, sends `identify`, resolves on the first `identity` or `error`, closes; rejects after 10 s or on close | one round trip, no reconnect loop |
| `client/src/store.ts` | `RoomEntry` + `memberId?`, `keyCreatedAt?`. `rooms.forgetKey(code, role, token)`: deletes the entry and `sheet:CODE` only if `entry.token === token`; keeps `narratorKeys`. `localSheet.clear(code)`. | compare-and-delete (multi-tab), empty sheet for "Join as a new character" |
| `client/src/home.ts` | `export type HomeNotice = string \| { text: string; joinNew?: { code: string } }`. With `joinNew`, the notice shows a "Join as a new character" button that fills the code and runs the Join button's path (name and role from the form). | requirement 10 |
| `client/src/room/room.ts` | `join()` remembers `sentToken`. `joined`: save entry with `memberId`, `keyCreatedAt`; if `!sentToken`, open own key screen. `newKey` with `memberId === me.id`: save token, open key screen. `error key_invalid`: `forgetKey(code, role, sentToken)`, set `profile.role`, `exit({ text, joinNew: { code } })`. Menu: "Recovery key" (opens the screen from the saved entry) and "New key" (`confirmDialog`, then `renewKey`). `openPop` adds `view.memberInfo?.(m)`; keeps the open pop's member id and refreshes it in `redrawMembers()`. `exit` type becomes `(notice?: HomeNotice)`. | shell owns what every role has |
| `client/src/room/view.ts` | `RoleView.memberInfo?(m: Member): string` (HTML under the role line). `RoomContext.redrawMembers()`. `exit(notice?: HomeNotice)`. | narrator details without role checks in the shell |
| `client/src/room/narrator.ts` | Keep `access` from the `access` message, then `ctx.redrawMembers()`. `memberActions`: players → View sheet, Revoke access, New key, Delete character (all `confirm`); other narrators → Remove narrator (`confirm`); self → none. `memberInfo`: players only → "Key created <date>", "Last online <date time>", "<n> devices online", "No access" when revoked. `newKey` with another `memberId` → `openKeyScreen({ issued: true, ... })` with Share via `ctx.share`. | requirements 14-19 |
| `client/src/room/player.ts` | none | players have no new actions |
| `client/src/room/keyscreen.ts` (new) | `openKeyScreen({ code, name, token, createdAt, issued?, onShare? }): () => void`. Full-screen `.keyscreen` dialog on `body`: title, `qrSvg(recoveryUrl(code, token))`, code, name, date, warning, small "Anyone holding this key…", print-only "Scan it with your phone's camera"; buttons Print (`window.print()`), Share (issued only), Close. Adds `print-key` class to `body` while open. Escape closes. | one screen for both own and issued keys |
| `client/src/room/qr.ts` | `recoveryUrl(code, token) = ${origin}/r/${code}#k=${encodeURIComponent(token)}` | key only in the fragment |
| `client/src/style.css` | `.keyscreen` layout (column, scrolls vertically, QR `width: min(80vw, 60vh, 22rem)`, fits 360 px); `.no-access` marker; `@media print { body.print-key > :not(.keyscreen) { display: none } .keyscreen button { display: none } .keyscreen .print-only { display: block } }`; `.print-only { display: none }` on screen | CSP: no inline styles |
| `client/src/i18n.ts` | PT/EN: `recoveryKey`, `yourRecoveryKey`, `keyWarn`, `keyHolder(name)`, `keyScan`, `keyDate(date)`, `print`, `newKey`, `newKeyWarn`, `confirm`, `cancel`, `switchAsk(from, to)`, `switch`, `joinNew`, `revokeAccess`, `deleteCharacter` (replaces `kick` label), `removeNarrator`, `noAccess`, `keyCreated(date)`, `lastOnline(date)`, `devicesOnline(n)`, `issuedTitle(name)`, `issuedHint`, `shareKey`, `errors.key_invalid` | requirement 22 |
| `public/sw.js` | none | no new cached file, fragment never requested |

### Docs

| File | Change |
|---|---|
| `README.md` | "How it works": recovery key, narrator actions, narrators can remove narrators. Protocol table: new messages. "Security limits": invalid keys count as failed joins. |

## Test plan

### Automated: `test/server.test.ts`

Existing tests that change:
- "a player's token cannot be turned into a narrator": expect `key_invalid`, and no narrator created.
- "a narrator cannot remove another narrator": becomes "a narrator can remove another narrator, never themselves"
  (self → `bad_request`, other → `kicked` on their socket, member gone).

New `describe('recovery keys')`:

| Test | Scenarios covered |
|---|---|
| a made-up or stale token gets `key_invalid` and creates no member | account-recovery "A key that no longer works" (made-up), "The key saved on this device stops working" |
| `identify` returns role, memberId and name without joining (others get no presence); unknown key → `key_invalid`; unknown room → `room_not_found` | "Recovering on a new device", "Recovering as a narrator", "The room no longer exists" |
| recovering with a token uses the server name and works when the room is full (raise and restore `config.maxPlayersPerRoom` / `maxNarratorsPerRoom`) | "Recovering uses the name stored in the room", "Recovering works even when the room is full" |
| `renewKey`: caller gets `newKey` and stays joined; the member's other socket gets `key_invalid` and closes; old token → `key_invalid`; new token → same member | "Creating a new key", "A narrator creates a new key for themselves" |
| `issueKey`: narrator gets `newKey`, other narrator does not but gets `access` with a newer `keyCreatedAt`; player sockets get `key_invalid`; old token fails, new token returns the same member with the sheet; last of two issues wins | "Giving a character a new key", "Only the narrator who gives a key sees it", "When two narrators give a new key, the last one counts" |
| `revokeKey`: player sockets get `key_invalid`; sheet and member stay; `access` says `revoked: true`; old token fails; a later `issueKey` clears `revoked` and works; revoked member still counts for `room_full` | "Revoking access", "Giving a new key after revoking access", "A character without access still takes a player place" |
| `kick` of a player: `kicked`, sheet gone, rolls keep the name, token → `key_invalid` | "Deleting a character", "Rolls of a deleted character stay in the room history" |
| players get `forbidden` for `renewKey`-others / `issueKey` / `revokeKey` / `kick`; narrator targeting a narrator with `issueKey` / `revokeKey` gets `bad_request` | "Players see no access details…", "A narrator cannot remove themselves or manage other narrators' keys" |
| `access` reaches narrators only, lists players only, `devices` goes 2 → 1 when a socket closes | "Seeing a character's access", "The device count follows the character live", "Other narrators see access changes live" |
| 20 invalid keys (via `identify` and `join`) from one IP → the real key gets `rate_limited` | "Guessing keys is blocked" (the "after a while" part relies on the existing limiter tests) |
| migration: a database file made with the old `members` schema opens, gets both columns, `key_created_at = created_at`, old token still joins | "Members from before recovery keys keep their character", "Characters from before recovery keys show when they joined as their key date" |

### By hand in the browser (dev server, two browsers or a phone)

- Key screen after first join for new player, room creator, narrator link; not after reconnect, return or recovery.
- Key screen content, PT and EN texts, 360 px wide without sideways scroll (DevTools device mode).
- Print preview: only QR, code, name, date, warning and "scan with your camera"; no buttons or menus.
- QR scan with a real phone camera opens the room as that member; address bar shows `/r/CODE` without `#k=`.
- Switch prompt: Switch shows the recovered sheet, not the old local copy; Cancel keeps the old member.
- Player and narrator keys for the same room on one device: no prompt, both still open.
- Own "New key": warning, cancel changes nothing, confirm shows a new QR; the other device and a second tab show
  "This key is no longer valid."; reopening the first tab's room still works (compare-and-delete).
- Home notice "Join as a new character": new character with an empty sheet and a new key screen; as narrator without
  a narrator link → the narrator-link message.
- Narrator member card: key date, last online, device count updating live, "No access" marker; actions need
  "tap again"; issued key shown once with Share and Print; second narrator sees changes live and no QR.
- Old open tab (previous build) on `key_invalid`: generic error, fine after reload.

## Amendment change plan

Inputs: prompt Decisions "(step 2, amendment)" and "(step 3, amendment)", "Impact (amendment)", ADR 02.02, ADR 04.02 with
its addendum, the updated `.feature` files and the current working tree. No new message, no new error code, no new
env var, no new file.

### shared/

| File | Change | Why |
|---|---|---|
| `shared/protocol.ts` | `join` + `recover?: true` (doc comment: only on the first join after opening a recovery link) | ADR 02.02 |
| | `Member` + `creator?: true` | ADR 04.02: narrator clients hide "Remove narrator" |

`AccessInfo.devices` is renamed to `connections` (decision, step 4 amendment).

### server/

| File | Change | Why |
|---|---|---|
| `server/src/db.ts` | `migrate()`: if `rooms` lacks `creator_member_id`, `ADD COLUMN creator_member_id TEXT` and backfill the oldest narrator per room (SQL in "Data"). `SCHEMA` unchanged. | ADR 04.02, additive, same pattern as `gm_key_hash` |
| `server/src/store.ts` | `creatorOf(code): string \| null` | one read for `members()` and `kick` |
| | `claimCreator(code, memberId)`: `UPDATE rooms SET creator_member_id = ? WHERE code = ? AND creator_member_id IS NULL` | only the first narrator ever matches |
| `server/src/hub.ts` | `private tokenMiss(c, code)`: `failedJoins.blocked` → `rate_limited`; else `failedJoins.hit`, then `room_not_found` if the room is gone, otherwise `key_invalid` | S4 rule and ADR 01.03 "room not found first" in one place |
| | `join`: `joins.hit` first (overall rate, every join). **Token given**: look the token up first; miss or other role → `tokenMiss`. Valid: if `msg.recover === true`, `token = store.replaceKey(member.id)` and `dropMember(code, member.id, key_invalid)` (the joining connection is not attached yet, so it is never dropped); rename as today. **No token**: `blocked` → room check → narrator key → limits → `addMember` (unchanged order); for `gm` then `claimCreator`. | ADR 02.02, ADR 04.02, S4 |
| | `identify`: `joins.hit` → `findMemberByToken` → miss: `tokenMiss`; valid: `identity` | S4: a real key is never blocked |
| | `members()`: `const creator = store.creatorOf(code)`; add `creator: true` on that member only | ADR 04.02 |
| | `kick`: after the self check, a `gm` target that is the room's creator → `forbidden`. After `removeMember` of a `gm`: `store.rotateGmKey(code)`; the returned key is discarded | ADR 04.02 and addendum |
| `http.ts`, `config.ts`, `limiter.ts`, `cleanup.ts`, `health.ts` | none | |

`msg.recover === true` is checked strictly; any other value means "no flag". `renewKey`, `issueKey`, `revokeKey`,
`access` and `dropMember` are unchanged.

### client/

| File | Change | Why |
|---|---|---|
| `client/src/store.ts` | `localSheet.load(code, memberId)`, `save(code, memberId, sheet, dirty)`, `clear(code, memberId)` on `sheet:CODE:MEMBERID`; `clearAll(code)` removes `sheet:CODE` and every `sheet:CODE:*`. The old `sheet:CODE` is moved by `rooms.save` (see Data). | S1: unsent edits stay with their character |
| | `rooms.saveIfMine(entry, usedToken)`: writes unless the saved entry holds another token **and** another member | S1: a stale tab never overwrites the character this device plays now |
| | `rooms.forgetKey(code, role, token, opts?: { narratorKey?: boolean })`: compare-and-delete as today; clears only the forgotten member's sheet copy; `narratorKey` also forgets the narrator key (role `gm`) | S1 for `kicked`; Impact: narrator key only when the token matched |
| | `rooms.forget(code, role)`: players `localSheet.clearAll(code)`, narrators forget the narrator key | `room_not_found` and the home screen's ✕ |
| `client/src/main.ts` | `export interface EnterOpts { recover?: boolean }`; `enterRoom(code, role, name, opts?)` passes it to `openRoom` | ADR 02.02 |
| `client/src/room/index.ts` | `openRoom(..., exit, opts?)` → `new Room(..., VIEWS[role], opts)` | pass-through |
| `client/src/recover.ts` | `Enter` type gains `opts`. After the switch prompt: `enter(code, role, name, { recover: current?.token !== key })`. Cancel: no flag. Remove `localSheet.clear(code)` on Switch. | ADR 02.02; copies are per member now |
| `client/src/room/view.ts` | `RoomContext.forgetSaved(): void` (compare-and-delete with the key this tab used) | player "Leave and delete" without wiping another character's key |
| `client/src/room/room.ts` | Constructor `opts?: EnterOpts` → `private recoverPending`. `join()` (as built, Option B): take the saved token; after the first join also the saved name; keep `this.sentToken` only if the saved entry is gone. `confirmed` flag: `ctx.send` refuses until `joined`. Originally planned: once `state.me` is set and the saved entry names another member, keep `this.sentToken`. Add `recover: true` while `recoverPending`. `joined`: `saveIfMine(entry, sentToken)`; keep `keyCreatedAt` in the tab; open the own key screen if `!sentToken` or the join was a recovery (`recovered: true`); clear `recoverPending`. `newKey` (own): `saveIfMine`. `kicked`: `forgetKey(code, role, sentToken, { narratorKey: true })` instead of `forget`. As built: the key screen after `joined` / own `newKey` shows the key from that message; the menu's "Recovery key" shows the saved entry (Option B). `context()` adds `forgetSaved`. | ADR 02.02, S1 |
| `client/src/room/player.ts` | Every `localSheet` call passes the member id: `state.me.id` after joining, `m.you.id` in `onJoined`, `rooms.get(code, 'player')?.memberId ?? state.me?.id` for the next join (`joinFields`, `slides`; the saved character first, Option B). Leave-and-delete calls `ctx.forgetSaved()` instead of `rooms.forget`. | S1 |
| `client/src/room/narrator.ts` | `memberActions`: no "Remove narrator" when `m.creator`. `memberInfo`: `L.connectionsOnline(a.devices)` (still hidden at 0). | ADR 04.02; "Online: N connections" |
| `client/src/room/keyscreen.ts` | `KeyScreenOptions.recovered?: boolean` → screen-only line `L.keyRecovered`. Issued: screen-only `L.issuedOnce` after `issuedHint`. Both use the existing `ks-small`/`screen-only` classes. | new texts (step 3, amendment) |
| `client/src/i18n.ts` | Replace `devicesOnline` by `connectionsOnline(n)`: EN `Online: ${n} connection(s)`, PT `Online: ${n} conexão/conexões`. Add `keyRecovered`: EN "This is a new key. Your old printout no longer works.", PT "Esta é uma chave nova. A chave impressa antiga não funciona mais."; `issuedOnce`: EN "It works once: when they open it, they get their own key.", PT "Ela funciona uma vez: ao abrir, a pessoa recebe a própria chave." | requirement 22 |
| `client/src/style.css`, `dialog.ts`, `home.ts`, `net.ts`, `qr.ts`, `public/sw.js` | none | |

### Docs

| File | Change |
|---|---|
| `README.md` | "How it works": a recovery link works once and moves the character to the new device (a new key to print); the room creator cannot be removed by other narrators; removing a narrator replaces the narrator link. Protocol table: `join.recover`, `Member.creator`, `kick` → `forbidden` for the creator. "Security limits": a working key is never refused by the failed-join block. |

## Amendment test plan

### Automated: `test/server.test.ts`

Existing tests that change:

| Test | Change |
|---|---|
| "wrong keys count as failed joins, so guessing is blocked" | after the 20 misses, `identify` and `join` with Ana's real key succeed (`identity`, `joined`); another wrong key → `rate_limited` |
| "a narrator can remove another narrator, never themselves" | A is the creator: removing B works; B's earlier narrator key (from a `gmInvite` before the removal) now gets `narrator_key` |
| "access details reach narrators only…" | title wording "connection count"; assertions unchanged |
| "recovering uses the name stored in the room and works when the room is full" | unchanged (no flag); a new recover test covers the full room with the flag |

New `describe('single-use recovery links')`:

| Test | Scenarios covered |
|---|---|
| `join` with `recover: true`: `joined.token` differs from the scanned key; the member's other socket gets `key_invalid` and closes; the scanned key then gets `key_invalid`; the new token returns the same member with the sheet | account-recovery "Recovering moves the character to the new device", "A printed key works only once", "Recovering shows a new key to print" (server part), "Someone using a stolen printout…" |
| a token join without the flag keeps the key and the other socket | "Opening my own key on the device that already holds it changes nothing", recovery-key "Tabs of the same device share one key" |
| `recover: true` with an invalid key → `key_invalid`, no key changes, nobody is dropped | "A key that no longer works" |
| `recover: true` works when the room is full, for player and narrator (`withLimits(1, 1)`) | "Recovering works even when the room is full", "Recovering as a narrator" |
| a narrator-issued key used with `recover` dies for the narrator: the issued token → `key_invalid` afterwards | narrator "A key the narrator gives stops working once the player opens it" |
| `recover` with a non-`true` value (`'yes'`, `1`) is treated as no flag | input validation |

New `describe('room creator')`:

| Test | Scenarios covered |
|---|---|
| the first narrator gets `creator: true` in `joined.members` and `presence`; a later narrator does not | narrator "Other narrators cannot remove the room's creator" (flag part) |
| a non-creator `kick` of the creator → `forbidden`, creator stays; creator can remove B; B can remove C (neither creator) | "Other narrators cannot remove the room's creator", "Removing another narrator", "A narrator who is not the creator can remove another such narrator" |
| removing a narrator rotates the narrator key: a `gmKey` obtained before → `narrator_key`; a new `gmInvite` afterwards works | "A removed narrator cannot come back with an earlier narrator link", "A narrator link made after the removal works" |
| the creator recovers with `recover: true` and is still `creator: true` | "The creator keeps the protection after recovering on a new device" |
| the creator slot is not handed on: after the creator's entry is gone (its own `leave {deleteSheet: true}`, which the server accepts from any role) a new narrator through a fresh narrator key is not creator, and `store.creatorOf` still returns the old id | "A creator who comes back through a narrator link is not protected" |
| migration: an old-schema file with two narrators (different `created_at`) and a room without narrators → `creator_member_id` = the older narrator, the other room `NULL`; then the first new narrator of the empty room becomes creator | ADR 04.02 migration |

New S4 tests (in `describe('recovery keys')`):

| Test | Scenarios covered |
|---|---|
| from a blocked IP: a saved-token join (player and narrator) and a recover join succeed | "A real key still works from a network blocked for wrong keys" (3 rows) |
| from a blocked IP: an invalid key for an existing room and for a missing room both get `rate_limited` (cannot tell them apart); `identify` the same | "Guessing keys is blocked" ("not told whether the room exists") |
| from a blocked IP: a join without a token gets `rate_limited` and creates no member, for an existing and a missing room | "A blocked network cannot join as a new character for a while" |

### By hand in the browser

- Recovery on a second browser: new key screen with "This is a new key. Your old printout no longer works." (PT and
  EN), not printed; the first browser drops to "This key is no longer valid."; scanning the old QR again fails.
- Scanning your own current key on the device that holds it: no key screen, other tabs stay.
- Switch prompt "Bruno → Ana": new key screen for Ana; Cancel spends nothing (Ana's devices stay).
- S1, two tabs: tab A Bruno, tab B switches to Ana; narrator deletes Bruno → tab A shows "removed", reopening the room
  gives Ana. Tab A offline edits Bruno's notes, tab B switches to Ana, tab A reconnects → tab A becomes Ana with her
  stored name, Ana's notes unchanged, Bruno's unsent notes stay on the device (Option B), nobody renamed. The menu
  "Recovery key" in tab A shows the saved character's key.
- Narrator member card: "Online: 2 connections" → "Online: 1 connection" (PT: conexões / conexão); no "Remove
  narrator" on the creator for a second narrator; creator sees it on others; after a removal the old narrator link
  shows the narrator-link message.
- Issued key screen: "It works once…" line on screen, not on the printout; after the player opens it, the narrator's
  QR fails.
- A local sheet copy saved by the previous build (`sheet:CODE`) is picked up after the upgrade and moved to
  `sheet:CODE:MEMBERID`.

## Second review changes (S6-S9)

Inputs: `.specs/debt/recovery-key.md` S6-S9, the ADR 02.03, the prompt Decisions "(second step 6)". No new
message, error code, env var or file.

| File | Change | Why |
|---|---|---|
| `server/src/hub.ts` | `join`: `joins.hit` moved into the keyless branch (before `failedJoins.blocked`); token joins only meet `tokenMiss` | S6 |
| | `identify`: no `joins.hit`; a miss goes to `tokenMiss` as before | S6 |
| | `handleUpgrade`: at `maxConnectionsPerIp`, `dropOldestIdle(ip)` terminates the IP's oldest open connection without a member and lets the new one in; only if there is none → 429 | S6, cap kept (see Deviations in the debt file) |
| | `join`: `recover === true` replaces the key only when `member.id !== creatorOf(code)` | S7, ADR 02.03 |
| | `leave`: `deleteSheet` only for `role === 'player'`; a narrator's leave is a plain leave | S8 |
| `client/src/room/room.ts` | `joined`: `recovered = recoverPending && m.token !== sentToken` | S7: no new key screen when the key was kept |
| `client/src/home.ts` | `savedName(code, role)`: the saved entry's name when it holds a token; "Join" and "Recent rooms" pass it to `enter` instead of the name field | S9 |

Tests (`test/server.test.ts`): "a valid key is never refused by the join rate limit; joins without a key still are
(S6)", "at the connection cap, the oldest connection that has not joined makes room; joined ones stay (S6)", "the
creator's printed key is not used up by a recovery (S7)", "the creator cuts off a copied key with a new key", "a
narrator's leave never deletes their entry (S8)"; "recovering works in a full room" now recovers a narrator who is
not the creator; "the creator slot is not handed on" removes the creator entry through the store (no message can).
S9 is client-only and checked by hand.
