# Player ID: design

Step 4 of the feature workflow, 2026-12-20. Inputs: `.specs/prompts/player-id.md` (final; Decisions win over older
Behaviour items), ADRs 01.06, 01.07, 01.08, 02.06, 02.07, 02.08, 03.07, 03.08, 03.09, 05.01 and the unchanged 01.05,
03.04, 03.05, 03.06, 04.01, 04.02; the features `player-id`, `character-sheet-creation`, `home-user-id`,
`recovery-key`, `account-recovery`, `narrator-access-management`; and the code as of 71bb709 plus the uncommitted
3D-dice work. Replaces flows 1-5 of `recovery-id.md` and flows 1-3, 5 and 6 of `recovery-key.md`; their "Narrator
actions" flow holds except where flow 7 below changes it.

## Overview

One User ID per device, used in every room; the server keeps only its SHA-256 hash on each membership.

1. **The ID lives once on the device.** `client/src/store.ts` gets a `userId` store (`pocket-shot:userid`) and
   `userid.ts` makes the ID with `crypto.getRandomValues` (`newUserId`). Every join of the current client sends it
   as `join.userId` (S2-3). The Room decides what to send with one pure function, `joinRequest`.
2. **The server sorts a join by what it carries.** `userId` → known: return (outside the limiters; revoked →
   `access_revoked`); unknown: a new membership after every keyless-join check, `joined.created: true`. A bare
   `token` (previous build, or a saved per-room key) → known: return; unknown: `key_invalid` as today. No key → a
   server-made UUID as today. The role the ID already has in the room wins (Q14). A return never renames.
3. **No sheet on join (05.01).** `Hub.storedSheet` goes. A player without a `sheets` row sees a "Create my character
   sheet" card (with the Q15 notice when the device expected its character); pressing it sends an ordinary `sheet`
   message. `roll` without a sheet is refused (S2-5). Narrators get a "No sheet yet" slide.
4. **Change my User ID (03.07).** `changeId` (and `renewKey` from old tabs) swaps the hash on every row that had
   it, in one transaction, sends `newKey` to the asker and `error id_changed` to every other connection of those
   rows, in every room. Same-device tabs follow through localStorage; other devices go home.
5. **Per-room keys move (01.08).** A saved entry still on its own key joins with `token` plus `adopt: <device ID>`;
   the server moves the row to the device ID unless that ID is already in the room (S2-6: nothing moves, no
   error). An old base64url key typed at home, or an old `#k=` link, takes the same path.
6. **Revoke keeps the hash; Restore access (03.08).** `revoked_at` is the only flag; the hash stays, so the same ID
   is refused instead of making a new membership.
7. **Narrators see "Joined" (03.09)**, never key dates or IDs; "New key" is gone and `issueKey` is refused.

Patterns kept: SQL only in `Store`, messages in `Hub`, shared checks in `shared/protocol.ts`, DOM-free decisions
in small pure functions (`userid.ts`), role-only UI in `PlayerView` / `NarratorView`, the shell in `Room`. No new
dependency, table, column or module pattern.

### The three items step 2 left for step 4

1. **"Change my User ID" in a room still on an old per-room key** (the `id_in_use` entry, S2-6), and in a tab that
   plays a typed ID the device did not take (S2-1). Decided: **"My User ID" and "Change my User ID" show only in a
   tab that plays with the device's ID.** Elsewhere they are left out, so a change can never replace the device's
   ID with a per-room or stray key. Both cases are rare (one device with a player and a narrator key in one room
   from before; a mistyped ID). See Questions Q1 for the alternative.
2. **The tab race on `id_changed`.** Decided: **the asking tab writes a short-lived marker
   `pocket-shot:idchange {from: <old ID>, at}` before it sends `changeId`**, and clears it when `newKey` arrives.
   A tab that gets `id_changed` asks one pure function, `afterIdChanged(mine, stored, marker, now)`:
   - stored ID differs from the one this tab played with → `rejoin` (the other tab already wrote it);
   - stored ID is still the old one and the marker is from this ID, less than 30 s old → `wait`: the tab holds its
     joins (the auto-reconnect sends nothing) and rejoins on the `storage` event that brings the new ID; after
     10 s without it, it falls through to the next case;
   - otherwise → `elsewhere`: clear the stored ID **only if it is still the old one** (`userId.clearIf`), then home
     with "Your User ID was changed on another device. Type the new one to continue."
   Other devices never wait (no marker in their storage). Tested as a unit and with two pages of one browser
   context in e2e.
3. **Rollback of the client.** Decided: **every room entry keeps `token` for one release**, holding the ID that
   entry joins with (the device ID once moved). `userId.save` rewrites `token` in every entry marked
   `usesDeviceId`, so a switch or a change keeps the mirror right. The previous client reads `token` and finds the
   same rows. Removed in the release that drops `identify`, `renewKey` and the bare-`token` rule (02.08).

## Modules

```mermaid
classDiagram
  direction LR

  class protocol {
    <<changed>>
    shared/protocol.ts
    +ClientMsg join: userId?, adopt? (sheet, recover no longer sent)
    +ClientMsg changeId, restoreKey  [new]
    +ClientMsg identify, renewKey, issueKey  [kept one release, 02.08]
    +ServerMsg joined.created  [new]
    +AccessInfo.joinedAt  [new]
    +ErrorCode access_revoked, id_changed  [new]
    +isUserId(s) bool  [new]
    +parseUserId(input) string|null
    +canonicalKey(s) string
  }

  class Hub {
    <<changed>>
    server/src/hub.ts
    -join(c, msg)
    -joinWithUserId(c, code, role, name, msg)  [new]
    -joinWithToken(c, code, msg)  [new]
    -joinNew(c, code, role, name, gmKey, token)  [new]
    -admit(c, member, token, created)  [new]
    -storedSheet()  [removed]
    -identify(c, msg)  [kept, revoked = miss]
    -tokenMiss(c, code)
    onMessage: changeId|renewKey, restoreKey [new], revokeKey, issueKey=forbidden, roll needs sheet
  }

  class Store {
    <<changed>>
    server/src/store.ts
    +findMember(code, key) FoundMember  [was findMemberByToken]
    +addMember(code, name, role, token) MemberRow|undefined
    +adoptId(memberId, token)  [new]
    +changeId(memberId) token, members  [new]
    +hasKey(memberId, keyHash) bool  [new, P1]
    +revokeKey(id)  [keeps hash]
    +restoreKey(id)  [new]
    +accessInfo(code) + joinedAt
    +replaceKey()  [removed]
  }

  class db {
    <<changed>>
    server/src/db.ts
    SCHEMA + INDEX members_token_hash
  }

  class userid {
    <<changed>>
    client/src/userid.ts
    +newUserId(random) string  [new]
    +readUserIdField(input, shown, device, fromLink) FieldPlan  [replaces joinPlan]
    +joinRequest(o) JoinKeys  [new]
    +afterIdChanged(mine, stored, marker, now) rejoin|wait|elsewhere  [new]
  }

  class clientStore {
    <<changed>>
    client/src/store.ts
    +userId get, ensure, save, clearIf, shown, markShown, movedShown  [new]
    +idChange begin, end, read  [new]
    +RoomEntry.usesDeviceId  [new]
    +rooms (unchanged API)
    +forgetDeviceId()  [new, 02.09]
  }

  class home {
    <<changed>>
    client/src/home.ts
    field = device ID, empty = device ID
    typed UUID -> typedId, base64url or link -> legacyKey
    joinNew notice removed
  }

  class main {
    <<changed>>
    client/src/main.ts
    EnterOpts typedId?, legacyKey?, expected?
    enterRoom passes reopen(role)
  }

  class Room {
    <<changed>>
    client/src/room/room.ts
    -join() via joinRequest
    -onJoined: Q14 reopen, typed ID kept or not, move, key screen
    -onIdChanged()  [new]
    menu: My User ID, Change my User ID (device-ID tabs only)
  }

  class PlayerView {
    <<changed>>
    client/src/room/player.ts
    no-sheet card + Q15 notice + Use my previous ID
    joinFields(): none
  }

  class NarratorView {
    <<changed>>
    client/src/room/narrator.ts
    No sheet yet slide, Restore access, Joined date
    New key and issued-key screen removed
  }

  class keyscreen {
    <<changed>>
    client/src/room/keyscreen.ts
    openKeyScreen(token, moved?)
  }

  class recover {
    <<removed>>
    client/src/recover.ts
  }

  class net {
    <<changed>>
    client/src/net.ts
    identifyKey()  [removed]
  }

  home --> userid : readUserIdField
  home --> clientStore
  home --> main : enter(code, role, name, opts)
  main --> Room : openRoom
  Room --> userid : joinRequest, afterIdChanged
  Room --> clientStore
  Room --> keyscreen
  Room --> PlayerView
  Room --> NarratorView
  Room --> net : Connection
  net ..> protocol
  Hub --> Store
  Hub ..> protocol
  Store --> db
  home ..> recover : no longer used
```

## Data

```mermaid
erDiagram
  rooms ||--o{ members : "has"
  members ||--o| sheets : "0 or 1 (new: a player may have none)"
  rooms ||--o{ rolls : "keeps"

  rooms {
    TEXT code PK
    INTEGER created_at
    INTEGER last_entered_at
    TEXT gm_key_hash
    TEXT creator_member_id
  }
  members {
    TEXT id PK
    TEXT room_code FK
    TEXT token_hash "SHA-256 of the canonical ID, same value in every room of one person"
    TEXT name
    TEXT role "player or gm"
    INTEGER created_at "shown to narrators as Joined (03.09)"
    INTEGER last_seen_at
    INTEGER key_created_at "still written, sent only for old tabs"
    INTEGER revoked_at "NULL = access, set = refused, hash kept (03.08)"
  }
  sheets {
    TEXT member_id PK
    TEXT data
    INTEGER updated_at
  }
  rolls {
    INTEGER id PK
    TEXT room_code FK
    TEXT member_id
    TEXT name
    TEXT data
    INTEGER created_at
  }
```

Indexes on `members`: `members_room (room_code)`, unique `members_token (room_code, token_hash)` (unchanged: one
membership per ID per room, whatever the role, revoked rows included), and **new**
`members_token_hash (token_hash)` for `changeId`.

**Migration.** One line added to `SCHEMA` in `db.ts`:
`CREATE INDEX IF NOT EXISTS members_token_hash ON members(token_hash);`. It runs on every start and is a no-op once
made. No column, no row change. New states arrive over time: player rows without a `sheets` row; revoked rows that
keep a real hash. Rows revoked before this release keep their random hash (their owners count as unknown).

**Rollback.** Server: the previous build starts on the new database unchanged (it does not know the index and never
needs to drop it; it refuses rows with `revoked_at` as today; it makes a sheet for a sheetless player on the next
join). Client: entries keep `token` (decision 3), so the previous client joins the same rows. Nothing to undo by
hand; dropping the index is optional (`DROP INDEX IF EXISTS members_token_hash`).

**Client storage (localStorage, prefix `pocket-shot:`).**

| Key | Shape | Change |
|-----|-------|--------|
| `userid` | `{ id: string; shown?: true; movedShown?: true }` | new: the device's ID; `shown` once the key screen showed it (or a typed ID was taken), `movedShown` once the migration text showed |
| `idchange` | `{ from: string; at: number }` | new: written by the tab that sends `changeId`, cleared on `newKey` (decision 2) |
| `rooms` | `Record<"CODE:role", RoomEntry>` | `RoomEntry.usesDeviceId?: true` added; `token` kept as the mirror (decision 3) |
| `profile`, `gmkeys`, `sheet:CODE:MEMBER`, `settings` | unchanged | |

An entry is **on an old per-room key** when it has a `token`, no `usesDeviceId`, and its `token` is not the device
ID (the last test covers entries an old tab rewrote without the flag).

## Flows

### 1. First join on a new device

```mermaid
sequenceDiagram
  actor U as User
  participant H as home.ts
  participant R as Room (room.ts)
  participant S as client store
  participant HB as Hub
  participant ST as Store

  U->>H: room code, empty User ID field, name, Join
  H->>H: readUserIdField("") = device
  H->>R: enter(code, player, name, {expected: false})
  R->>S: userId.ensure()
  S-->>R: new ID (newUserId, saved, shown = false)
  R->>HB: join {code, role, name, userId}
  HB->>ST: findMember(code, userId)
  ST-->>HB: none
  HB->>HB: joins.hit(ip), failedJoins.blocked, roomExists, room full
  HB->>ST: addMember(code, name, player, userId)
  HB-->>R: joined {created: true, token: userId, sheets: {}}
  R->>S: rooms.save({token: userId, usesDeviceId, memberId})
  R->>R: PlayerView shows "Create my character sheet" (no Q15 notice: not expected)
  R->>S: userId.shown? no -> markShown()
  R->>U: key screen "Your User ID" (no code, name or date)
```

Narrator link or "Create room" on a new device: the same, with `role: gm` and the narrator key; the key screen
shows because `shown` is false. A first join that fails (room not found) leaves the ID made but not shown, so the
next successful join shows it.

### 2. Return to a room (Recent rooms, prefilled field, Q14 role)

```mermaid
sequenceDiagram
  actor U as User
  participant H as home.ts
  participant R as Room
  participant S as client store
  participant HB as Hub
  participant ST as Store

  U->>H: Recent room ABCD2345 (or Join with the prefilled field)
  H->>R: enter(code, entry.role, entry.name, {expected: true})
  R->>S: rooms.get, userId.get
  R->>R: joinRequest = {userId}
  R->>HB: join {code, role, name, userId}
  HB->>ST: findMember(code, userId)
  alt known, not revoked
    ST-->>HB: member (no limiter, no rename)
    HB-->>R: joined {created: false, you.role}
    alt you.role differs from the role asked (Q14)
      R->>S: profile.role = you.role
      R->>H: reopen(you.role): a new Room joins again in that role
    else same role
      R->>R: render with the stored sheet (or the no-sheet card)
    end
  else known, revoked
    HB-->>R: error access_revoked
    R->>H: home "The narrator removed your access to this room."
  else unknown (deleted, or another ID now)
    HB->>HB: keyless-join checks, addMember
    HB-->>R: joined {created: true}
    R->>R: no-sheet card with "Your character in this room was not found." (expected and player)
  end
```

### 3. Typed ID switch (S2-1: keep the previous ID until the typed one finds a character)

```mermaid
sequenceDiagram
  actor U as User
  participant H as home.ts
  participant R as Room
  participant S as client store
  participant HB as Hub

  U->>H: types another UUID, Join
  H->>H: readUserIdField = typed(id)
  H->>R: enter(code, role, name, {typedId: id, expected: true})
  R->>HB: join {userId: typedId}
  alt typed ID has a character here
    HB-->>R: joined {created: false, token: typedId}
    R->>S: userId.save(typedId) (shown = true, entries with usesDeviceId get token = typedId)
    R->>S: rooms.save(entry)
    Note over R: no key screen (step 3 decision)
  else revoked
    HB-->>R: error access_revoked
    R->>H: home with the notice, device ID unchanged
  else unknown here
    HB-->>R: joined {created: true}
    Note over R,S: device ID unchanged, Recent entry not written, this tab keeps sending typedId on reconnect
    R->>R: Q15 notice + "Use my previous ID" if userId.get() exists
    U->>R: Use my previous ID
    R->>R: typedId = undefined
    R->>HB: join {userId: device ID} on the same socket
    HB-->>R: joined (the previous character, or created if none)
  end
```

### 4. Unknown ID joins, then "Create my character sheet"

```mermaid
sequenceDiagram
  actor P as Player
  participant PV as PlayerView
  participant R as Room
  participant HB as Hub
  participant ST as Store
  participant N as Narrator tabs

  R-->>PV: joined {created: true, sheets: {}}
  PV->>PV: slides(): no-sheet card, no pick bar (rolls off)
  HB-->>N: presence (Ana, player)
  N->>N: NarratorView slide "No sheet yet" for Ana
  P->>PV: Create my character sheet
  PV->>PV: sheet = emptySheet() with f.name = me.name, localSheet.save(dirty)
  PV->>R: send {t: sheet, sheet}
  R->>HB: sheet
  HB->>ST: saveSheet(me.id)
  HB-->>N: sheet {memberId, sheet}
  N->>N: no view yet -> rerender: Ana's sheet replaces "No sheet yet"
  PV->>PV: rerender: sheet and pick bar
  Note over HB: roll before this point: getSheet = none -> error forbidden (S2-5)
```

Offline press: the sheet stays dirty in `localSheet` and is sent by `onJoined` after the reconnect, as for any
offline edit.

### 5. Change my User ID across rooms, devices and tabs

```mermaid
sequenceDiagram
  actor U as User
  participant A as Tab A (asks)
  participant LS as localStorage (same device)
  participant B as Tab B (same device, any room)
  participant HB as Hub
  participant ST as Store
  participant D as Other device

  U->>A: Change my User ID, confirm warning
  A->>LS: idchange = {from: old, at: now}
  A->>HB: changeId
  HB->>HB: keyChanges.hit(me.id) (10 a minute, S5)
  HB->>ST: hasKey(me.id, hash this connection joined with), else key_invalid (P1)
  HB->>HB: idChanges.hit(ip) (10 a minute, P2)
  HB->>ST: changeId(me.id) in one transaction
  ST-->>HB: new token, rows that had the old hash (every room, revoked ones too)
  HB-->>A: newKey {memberId, token, keyCreatedAt}
  HB-->>B: error id_changed, then close
  HB-->>D: error id_changed, then close
  HB->>HB: presence(room) for each affected room with a connection (P2)
  A->>LS: userId.save(new) (entries' token mirror rewritten), idchange cleared
  A->>U: key screen with the new ID
  B->>B: afterIdChanged(old, LS.userid, LS.idchange)
  alt LS already holds the new ID
    B->>HB: rejoin {userId: new} on reconnect
  else marker from old, fresh
    B->>B: hold joins, wait for the storage event (max 10 s)
    LS-->>B: storage: userid = new
    B->>HB: join {userId: new}
  end
  D->>D: afterIdChanged = elsewhere (no marker on that device)
  D->>D: userId.clearIf(old)
  D->>U: home "Your User ID was changed on another device. Type the new one to continue." (field empty)
```

`renewKey` from a tab of the previous build runs the same server path (02.08). A tab that played a typed ID not
taken by the device, or an old per-room key, goes home with the same notice and does not clear the device ID.

If "Forget this User ID" on the home (ADR 02.09, `forgetDeviceId` in `store.ts`) runs while tabs are open, they
reconnect with the ID they already play with and save nothing.

### 6. Migration of an old per-room key (adopt; already-in-room goes on; stale key)

```mermaid
sequenceDiagram
  participant R as Room
  participant S as client store
  participant HB as Hub
  participant ST as Store

  R->>S: rooms.get(code, role): token K, no usesDeviceId, K != device ID
  R->>S: userId.ensure() = D (made now if the device had none, 01.08)
  R->>HB: join {code, role, name, token: K, adopt: D}
  HB->>ST: findMember(code, K)
  alt K unknown
    HB->>HB: tokenMiss (failedJoins, key_invalid)
    HB-->>R: error key_invalid
    alt K came from a saved entry
      R->>S: rooms.forgetKey(code, role, K)
      R->>HB: join {userId: D} on the same socket (expected: Q15 notice if created)
    else K was typed, or came from an old k= link
      R->>R: home "This key is no longer valid." (no "Join as a new character")
    end
  else K revoked
    HB-->>R: error access_revoked
  else K known
    HB->>ST: findMember(code, D)
    alt D has no membership here
      HB->>ST: adoptId(member.id, D) (hash, key_created_at)
      HB->>HB: other connections of this member: error key_invalid, then close (P1)
      HB-->>R: joined {token: D}
      R->>S: rooms.save({token: D, usesDeviceId})
      R->>R: movedShown? no -> key screen with the migration text, markShown + markMovedShown
    else D already in this room (S2-6)
      HB-->>R: joined {token: K}
      R->>S: entry keeps K, no error, menu without My User ID / Change (decision 1)
    end
  end
```

### 7. Revoke and Restore access

```mermaid
sequenceDiagram
  actor N as Narrator
  participant NV as NarratorView
  participant HB as Hub
  participant ST as Store
  participant P as Player's tabs
  participant O as Other narrators

  N->>NV: Revoke access (tap again)
  NV->>HB: revokeKey {memberId}
  HB->>HB: keyChanges.hit(narrator), gm, player of this room
  HB->>ST: revokeKey(id): revoked_at = now, hash kept
  HB-->>P: error access_revoked, then close
  P->>P: home "The narrator removed your access to this room."
  HB-->>O: presence + access {revoked: true, joinedAt, ...}
  Note over P,HB: a later join with that ID: findMember -> revoked -> access_revoked, nothing created
  N->>NV: Restore access (tap again)
  NV->>HB: restoreKey {memberId}
  HB->>HB: keyChanges.hit, gm, player of this room
  HB->>ST: restoreKey(id): revoked_at = NULL
  HB-->>O: presence + access {revoked: false}
  Note over P: next join with the same ID is an ordinary return
```

### 8. Tabs of the previous build (02.08)

```mermaid
sequenceDiagram
  participant T as Old tab
  participant HB as Hub
  participant ST as Store

  T->>HB: join {token: K, sheet, recover?}
  HB->>ST: findMember(code, K)
  alt known
    HB-->>T: joined (sheet and recover ignored, token, keyCreatedAt as before)
  else unknown (UUID or base64url)
    HB-->>T: error key_invalid, failed join counted (S2-3)
  else revoked
    HB-->>T: error access_revoked (generic error text on that tab)
  end
  T->>HB: join {} (no key)
  HB-->>T: joined with a server-made UUID, created: true
  T->>HB: identify {code, token}
  HB-->>T: identity, or tokenMiss for unknown and revoked
  T->>HB: renewKey
  HB-->>T: newKey (same path as changeId, flow 5)
  T->>HB: issueKey {memberId}
  HB-->>T: error forbidden
  T->>HB: roll (player without a sheet)
  HB-->>T: error forbidden
```

## Change plan

### shared/

- `shared/protocol.ts`
  - `ClientMsg.join`: add `userId?: string` (the device's ID, marks the current client, S2-3) and `adopt?: string`
    (01.08); drop `sheet` and `recover` from the type (old tabs still send them; the hub ignores them).
  - Add `{ t: 'changeId' }` and `{ t: 'restoreKey'; memberId: string }`. Keep `identify`, `renewKey`, `issueKey`
    with a "previous build only, remove next release (02.08)" comment.
  - `ServerMsg.joined`: add `created: boolean`. Comment on `newKey`: own change only.
  - `AccessInfo`: add `joinedAt: number`; keep `keyCreatedAt` (02.08).
  - `ErrorCode`: add `access_revoked`, `id_changed`.
  - `isUserId(s)`: true only for a lowercase hyphenated UUID; the hub accepts nothing else for `userId` and `adopt`.

### server/

- `server/src/db.ts`: the index line in `SCHEMA` (Data above).
- `server/src/store.ts`
  - `findMemberByToken` → `findMember(code, key): (MemberRow & { revoked: boolean }) | undefined`, revoked rows
    included (01.07 needs to tell revoked from unknown).
  - `addMember(code, name, role, token)`: takes the ID; returns `undefined` on a UNIQUE conflict (two tabs of one
    device joining a new room at once), so the hub treats it as a return.
  - `adoptId(memberId, token)`: new hash and `key_created_at`.
  - `changeId(memberId): { token, members: { id, room_code }[] }`: one transaction; reads the member's hash, lists
    rows with it, writes a new `randomUUID()` hash and `key_created_at` on all of them.
  - `revokeKey(id)`: sets `revoked_at` only. `restoreKey(id)`: clears it. `replaceKey` removed.
  - `accessInfo`: adds `joinedAt` (`created_at`).
- `server/src/hub.ts`
  - `join` validates code, role and name (unchanged), then calls `joinWithUserId`, `joinWithToken` or `joinNew`
    (no key: `randomUUID()`); all end in `admit(c, member, token, created)` (attach, `joined`, presence). No
    rename on return. `storedSheet` removed; a player's `joined.sheets` is their own sheet if it exists, else `{}`.
  - `onMessage`: `changeId` and `renewKey` → flow 5 (`dropMember` called per affected row with `id_changed`, then
    `presence` per affected room); `restoreKey` new; `revokeKey` drops with `access_revoked`; `issueKey` →
    `forbidden`; `roll` → `forbidden` without a sheet; `keyChanges` covers `changeId`, `renewKey`, `revokeKey`,
    `restoreKey`.
  - `identify`: revoked counts as a miss. `access`: adds `joinedAt`. Comments on S4/S6 updated for `userId` joins.
- `config.ts`, `http.ts`, `limiter.ts`, `cleanup.ts`, `health.ts`: no change.

### client/

- `client/src/userid.ts` (pure, unit tested)
  - `newUserId(random = crypto.getRandomValues)`: UUID v4, lowercase.
  - `readUserIdField(input, shown, device, fromLink)`: `device` (empty, unchanged from what was shown, or equal to
    the device ID), `invalid`, `typed` (another UUID), `legacy` (a base64url key, or the value an old `#k=` link
    filled in). Replaces `joinPlan`.
  - `joinRequest({ typedId, legacyKey, saved, deviceId })`: `{ userId }` or `{ token, adopt }`.
  - `afterIdChanged(mine, stored, marker, now)`: `rejoin`, `wait` or `elsewhere` (decision 2).
- `client/src/store.ts`: `userId` and `idChange` objects (after `narratorKeys`); `RoomEntry.usesDeviceId`;
  `RoomEntry` comment updated. `rooms`, `localSheet`, `narratorKeys` keep their API.
- `client/src/recover.ts`: removed. `client/src/net.ts`: `identifyKey` and `IdentifyReply` removed.
- `client/src/main.ts`: `EnterOpts = { typedId?, legacyKey?, expected? }`; `enterRoom` gives the room a
  `reopen(role)` for Q14; `#k=` prefill marks the field value as from a link.
- `client/src/home.ts`: field filled with `userId.get() ?? ''` (or the link key); per-code/role refill, `savedName`,
  the "join as new" question and the `joinNew` notice removed; `HomeNotice` becomes a string. Join: name required
  (see Deviations), then `readUserIdField` → `enter` with `typedId` / `legacyKey` / nothing; `expected` = a Recent
  entry exists for code and role, or an ID was typed. Recent rooms and "Create room" use the device ID.
- `client/src/room/index.ts`: passes `reopen` through `openRoom`.
- `client/src/room/room.ts`: `join()` via `joinRequest` and holds while waiting (flow 5); `joined` handling
  (flows 1-3, 6); `newKey` → `userId.save`, `idChange.end`, key screen; `error` handling for `access_revoked`,
  `id_changed`, `key_invalid` (flow 6); menu items "My User ID" / "Change my User ID" for device-ID tabs only, the
  latter writing `idChange` before `changeId`; `recoverPending`, `showSavedKey`'s per-room lookup and `askNewKey`
  replaced. `RoomContext` gains `notFound` state for the view (Q15 and "previous ID" available) and
  `usePreviousId()`.
- `client/src/room/view.ts`: `RoomContext.usePreviousId`, `RoomState.notFound?: { previous: boolean }`;
  `joinFields` type loses `sheet`.
- `client/src/room/player.ts`: `joinFields` removed; `slides()` returns the no-sheet card when joined without a
  sheet (Q15 notice, "Use my previous ID", "Create my character sheet"); `createSheet()` handler.
- `client/src/room/narrator.ts`: "No sheet yet" slides for sheetless players; "Restore access" (confirm) for revoked
  players; "Joined <date>" instead of the key date; "New key", `showIssuedKey`, `closeIssuedKey` removed.
- `client/src/room/keyscreen.ts`: `openKeyScreen({ token, moved? })`; title "Your User ID", the new warning, the
  migration line when `moved`; no code, name, date; `issued` and `recovered` gone.
- `client/src/i18n.ts` (PT and EN): remove `recoveryKey`, `yourRecoveryKey`, `keyHolder`, `keyCreated`, `newKey`,
  `newKeyWarn`, `switchAsk`, `switch`, `joinNew`, `joinNewAsk`, `issuedTitle`, `issuedHint`, `issuedOnce`,
  `keyRecovered`, `keyOffline` (if unused); change `userIdHint`, `keyWarn`; add `yourUserId`, `myUserId`,
  `changeUserId`, `changeUserIdWarn`, `idChangedElsewhere`, `idMoved`, `createSheet`, `notFoundHere`,
  `usePreviousId`, `noSheetYet`, `restoreAccess`, `joined(date)`, `errors.access_revoked`, `errors.id_changed`.
- `client/src/style.css`: `.p.nosheet` card next to the `.p.waiting` rules (it reuses them).
- Not changed: `sheet.ts` (no sheet means no pick bar, see Deviations), `content/app-sheet.css`, `room/dice3d.ts`,
  `pwa.ts`, service worker.

### Overlap with the uncommitted 3D-dice work

Hunks of those files this feature must touch; the rest of each file is left alone.

| File | Dice hunks (theirs) | This feature's hunks | Clash |
|------|---------------------|----------------------|-------|
| `client/src/store.ts` | `ClientSettings` (lines 35-39), `settings` (56-60) | `RoomEntry` (40-49, directly under `ClientSettings`), `forgetKey` comment, new `userId`/`idChange` after `narratorKeys` | `RoomEntry` hunk touches the dice hunk's context |
| `client/src/room/room.ts` | import line 4 (`settings`), nav `.more` markup (233), `.more` click (266-273), `drawMenu` toggle (453-464) | import line 4 (`userId`), fields and constructor (30-50), `join` (103-121), `onMsg` (123-212), menu items (475-476), key section (497-514) | same import line; menu items 11 lines below the toggle hunk |
| `client/src/room/player.ts` | imports (1, 3), `diceOverlay`, `slides()` (`setSheetSettings`, `onRoll3D`), `destroy` | imports (1-5), `joinFields` (removed), `slides()` (no-sheet branch before `createSheet`) | same `slides()` function |
| `client/src/i18n.ts` | 5 strings after `keyRecovered` in both dicts | removes `issued*`/`keyRecovered` right above them; other strings elsewhere | adjacent hunks in both dicts |
| `client/src/style.css` | new block at the end | `.p.nosheet` near `.p.waiting` (~line 360) | none |
| `client/src/sheet.ts`, `content/app-sheet.css`, `room/dice3d.ts` | theirs | none | none |
| `e2e/dice3d.spec.ts` | theirs | none (see below) | **breaks** under 05.01 |
| `.specs/features/3d-dice.feature` | theirs | none | its Background needs a sheet |

`e2e/dice3d.spec.ts` picks attributes right after `joinAsPlayer`. A new player has no sheet now, so the pick
buttons do not exist and the second and third tests fail. Plan: `e2e/helpers.ts joinAsPlayer` presses "Create my
character sheet" by default (`{ sheet: false }` for the no-sheet tests), so the dice spec passes unchanged. The
3d-dice Background ("a player character Ana in that room") silently means "with a sheet"; its author may want to
say so. Commit the dice work first, or stage this feature by hunk with the clashes above in mind.

### Docs

- `README.md`: Identity, Recovery, Narrator tools, security limits line, protocol tables (`join.userId/adopt`,
  `joined.created`, `changeId`, `restoreKey`, `identify`/`renewKey`/`issueKey` as previous-build only, error codes),
  Structure lines for `recover.ts` (gone) and `userid.ts`.
- `.specs/diagrams/recovery-id.md` and `recovery-key.md`: one line at the top pointing here.

## Test plan

Cheapest layer that proves each scenario. "pid" = `player-id.feature`, "csc" = `character-sheet-creation`,
"huid" = `home-user-id`, "rk" = `recovery-key`, "ar" = `account-recovery`, "nam" = `narrator-access-management`.

### Unit (`test/unit/userid.test.ts`, rewritten)

| Test | Scenarios |
|------|-----------|
| `parseUserId`, `canonicalKey` (kept), `isUserId` (lowercase hyphenated only) | huid "accepted however it is typed", "malformed", "standard form" |
| `newUserId` with fixed bytes: 36 chars, version 4, variant bits, lowercase | rk "New User IDs share one readable form" |
| `readUserIdField`: empty → device; unchanged shown value → device (another tab changed it); own ID typed differently → device; other UUID → typed; base64url → legacy; link value → legacy; malformed → invalid | huid "empty field", "home page left open", ar "same User ID on the same device", "Typing another person's", pid "old per-room key typed" |
| `joinRequest`: typed wins; saved per-room entry → token+adopt; entry with token = device ID but no flag → userId; flagged entry → userId; legacyKey → token+adopt | pid migration scenarios, huid/ar return |
| `afterIdChanged`: stored differs → rejoin; marker fresh → wait; marker old or other `from` → elsewhere; no stored ID → elsewhere | rk "Other tabs ... follow", "Other devices ... sent home" |

### Integration (`test/integration/server.test.ts`, real server)

Rewrite "recovery keys", "single-use recovery links", "room creator" key cases, "User IDs (UUID v4)" and the S4/S6
blocks; keep the rest.

| Test | Scenarios |
|------|-----------|
| `userId` unknown → new member, `created: true`, `token` echoed, no sheet row; same `userId` again → same member, `created: false`, no rename | pid "same User ID enters every room", "ordinary return"; ar "uses the name stored in the room" |
| one `userId` in two rooms, player in one, narrator (with key) in another | pid "player in one room and narrator in another" |
| Q14: known player joins with role gm (and the reverse) → `you.role` is the existing role, no new row | pid "player who opens a narrator link", "narrator with Player chosen", huid "role wins" |
| unknown `userId` as gm without narrator key → `narrator_key`, nothing created | ar "narrator whose User ID the room does not know" |
| unknown `userId` goes through `joins` limiter, `failedJoins` block and room full; known `userId` and known bare token pass a blocked IP and a full room | ar "Trying many User IDs", "blocked network", "still works from a blocked network", "works when the room is full" |
| malformed `userId` / `adopt` (uppercase, base64url, too long) → `bad_request` / ignored | defence (S2-3) |
| bare `token` unknown (UUID and base64url) → `key_invalid`, counted, nothing created | pid "tab opened before ... key no longer works", "written-down per-room key stops working" |
| revoked: `revokeKey` keeps the hash; join with that `userId` or token → `access_revoked`, no row; other room with the same ID still joins; `restoreKey` → return works; both narrator-only, players only, own room only; count against `keyChanges` | nam revoke/restore scenarios, rk "access removed stays removed after a change" |
| `changeId`: rows in two rooms (one revoked) get the new hash in one go; asker gets `newKey`; other connections in both rooms get `id_changed` and close; old ID → new member, new ID → return; revoked stays revoked; `access` shows no key date change via `joinedAt` | rk "changes it in every room", "Other devices ...", nam "change of User ID is not visible" |
| `renewKey` behaves as `changeId`; `issueKey` → `forbidden`, ID still works | pid old-build "New key" scenarios |
| `changeId` limited to 10 a minute per member, shared with revoke/restore | rk "over and over is slowed down", nam "slowed down, only for that narrator" |
| adopt: per-room key + `adopt` moves the row (`joined.token` = adopt), old key then `key_invalid`; adopt when the ID is already in the room → `joined.token` = old key, row unchanged | pid migration, "already has a character ... keeps its old key" |
| no-sheet: new player's `joined.sheets` is `{}`; `roll` → `forbidden`; `join.sheet` ignored; first `sheet` reaches narrators; after delete, same `userId` joins as new without sheet | csc "refuses a roll", "sheet brought from the device", "Narrators see the sheet", "deleted character joins again" |
| keyless join (old client) still gets a server UUID and `created: true` | 02.08 |
| `identify` still answers; revoked → miss | 02.08 |
| `access` carries `joinedAt` and reaches narrators only | nam "Seeing a character's access", "Players see no access details" |
| two simultaneous first joins with one `userId` → one row, both joined | robustness (UNIQUE race) |
| `openDb` makes `members_token_hash`; reopening an existing database keeps working | migration |

### UI (`e2e/`, Playwright, phone-sized)

`helpers.ts`: `userIdOf(page)` reads `pocket-shot:userid`; `closeKeyScreen` only where a screen is expected (first
join per browser context); `joinAsPlayer` presses "Create my character sheet" unless `{ sheet: false }`.

| Spec | Scenarios |
|------|-----------|
| `home-user-id.spec.ts` (rewritten) | field placement and texts PT/EN, empty on a new device, shows the device ID whatever code and role, typed value kept, malformed caught, capitals/no hyphens, role wins (Q14), 360 px fit, Create room ignores a typed ID |
| `recovery-key.spec.ts` (rewritten) | first join shows the screen (no code/name/date, Copy and Close, 360 px), second room shows none, menu "My User ID"/"Change my User ID" PT/EN, change: warning, new ID shown, other room enters with it; **two pages of one context**: other tab follows without the notice; **two contexts**: other device goes home with the notice and an empty field |
| `player-id.spec.ts` (new) | new device types an ID → both rooms with code only, no screen; wrong typed ID → Q15 + "Use my previous ID" → back as the previous character; deleted character from Recent → Q15; migration: seed per-room keys in localStorage → room moves, migration text once, second room no screen; old `#k=` link → moves the room |
| `character-sheet-creation.spec.ts` (new) | button instead of sheet, no pick buttons, Room rolls opens; press → empty sheet with the name, rolls work; reopen keeps it; narrator sees "No sheet yet" then the sheet live |
| `narrator-keys.spec.ts` → `narrator-access.spec.ts` (rewritten) | no "New key"; "Joined" date; revoke (tap again) → player home with the notice; Restore access → player back |
| `dice3d.spec.ts` | unchanged; passes through the new `joinAsPlayer` default |

### By hand (and why)

- A real phone and tablet: change the ID on one, see the other go home; type the new ID; Recent rooms follow.
  (e2e covers it with two contexts; a real device checks the reconnect timing and the `storage` event on mobile.)
- A tab of the previous build left open across the deploy: return, key no longer valid, "New key", narrator "New
  key" refused. (Needs the previous image running first; the integration tests cover the messages.)
- Rollback: run the previous image on a database written by this build; rooms moved to the device ID still open
  from the previous client. (Needs two images.)
- Copy on plain http on a LAN (no clipboard API; the ID is selected instead), and `newUserId` on plain http.
- PT texts read naturally on a 360 px phone (screens with the longer migration and change texts).

## Decisions (step 4, 2026-12-20)
All questions answered; see the prompt's Decisions "(step 4)": hide "My User ID" / "Change my User ID" in tabs on an
old per-room key; one PT revoke text ("removeu"); Join from home always needs a name; a lost `changeId` reply is
accepted as debt for step 6.

## Deviations

- **`sheet.ts` is not changed.** Step 2's layer map listed a "rolls disabled state" there. A player without a sheet
  has no sheet component and no pick bar, so there is nothing to disable; the server refusal (S2-5) covers any
  other client. This also keeps clear of the dice hunks in `sheet.ts`.
- **A return never renames the member** (the server ignores `join.name` unless it creates the membership). Needed
  for ar "Recovering uses the name stored in the room" without `identify`; renaming stays the `rename` message.
  Not written in an ADR; see Q3 for the name field it implies.
- **Q14 applies to bare-`token` joins too**, which used to get `key_invalid` on a role mismatch. Old tabs always
  send the key of their own role, so they are not affected.
- **No `moved` flag on the wire.** The device sees a move as `joined.token === adopt`; the layer map did not ask for
  one either.
- **Revoke drops open tabs with `access_revoked`** (was `key_invalid`), and a revoked bare-`token` join also gets
  `access_revoked`; old tabs show the generic error (accepted in 02.08).
- **Q15 "expected"** is defined as: a Recent entry exists for this code and role, or the user typed an ID or key.
  A key screen "very first join" is defined as "the device's ID has never been shown" (`userid.shown`), so an ID
  made by a failed first join is still shown on the next successful one.
- **A UNIQUE conflict on `addMember`** (two tabs of one device opening a new room at the same moment) is treated as
  a return instead of an error. Not in the specs.
- **Old-build "New key" during the deploy window.** If a tab of the previous build plays with the device's ID
  (its entry's `token` mirror) and presses "New key", the device's new tabs see `id_changed` without a marker and go
  home as "changed on another device"; the new ID is only in that old tab's room entry. Accepted as a one-release
  edge; listed for step 6.
- **`recovery-key.md`** also gets the pointer line at the top (the task named `recovery-id.md` only); its flows 1-3,
  5 and 6 are replaced here.
- **`e2e/helpers.ts joinAsPlayer` creates the sheet by default** so that `e2e/dice3d.spec.ts` (not ours) keeps
  passing without an edit.
- **(step 5) A written-down per-room key of the last build is a UUID**, so typing it counts as a User ID (S2-2):
  after its room moves it opens a new, sheetless character with the Q15 notice instead of "This key is no longer
  valid." (`player-id.feature` "A written-down per-room key stops working once its room moves"). Older base64url
  keys and `#k=` links still get "This key is no longer valid."; the e2e test checks the UUID case as built.
- **(step 5) `config.joinsPerMinute` (`JOINS_PER_MINUTE`, default 30)** replaces the hard-coded join limit, so the
  UI tests can raise it; `playwright.config.ts` also raises `MAX_CONNECTIONS_PER_IP`.
