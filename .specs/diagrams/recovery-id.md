> **Superseded in part (2026-12-20):** one User ID per device replaces the per-room key flows here; see `player-id.md`.

# Recovery ID: design

Step 4 of the feature workflow, 2026-12-19. Inputs: `.specs/prompts/recovery-id.md` (Behaviour 1-20, Decisions incl.
steps 2-3, Impact), ADRs 01.04, 01.05, 02.04, 02.05, 03.06 (superseding 01.01, 01.02, 02.02), the features
`home-user-id`, `recovery-key`, `account-recovery`, `narrator-access-management`, `home-site-qr`, and the code.
Changes the shipped design in `recovery-key.md` (flows 1, 2, 4); the rest of that file still holds.

## Overview

The member token stays the recovery key; only its format, how it is shown and where recovery starts change.

1. **Format (01.04).** `Store.addMember` and `Store.replaceKey` make keys with `randomUUID()`. One shared function
   `canonicalKey` lowercases a hyphenated UUID and leaves anything else (old base64url keys) as it is; the server
   applies it before hashing (`findMemberByToken`, so `join` and `identify` both get it) and sends the canonical key
   back in `joined.token`. No wire change, no migration.
2. **Showing it (03.06).** `room/keyscreen.ts` shows the ID as wrapping monospace text with Copy and Close. No QR,
   Print, Share, print stylesheet or `recoveryUrl`. The narrator's issued key uses the same screen.
3. **Recovering (02.05, 02.04).** The home screen gets a "User ID" field under the room code, prefilled from
   `rooms.get(code, role).token`. On Join a pure function `joinPlan` decides: prefilled/held → ordinary join; empty →
   new character (ask first if a key is held); malformed → local error; other → today's `recover()` (identify →
   switch prompt → `join {recover: true}`), now called from `home.ts` instead of `main.ts`.
4. **Old links (01.05).** `main.ts` no longer recovers from `#k=`: it strips the fragment and opens home with the
   code and the User ID filled in; the user presses Join.

Patterns kept: SQL in `Store`, messages in `Hub`, anything both sides need in `shared/protocol.ts` (next to
`isRoomCode`/`normalizeCode`), DOM-free logic in small testable functions, role-only UI in `NarratorView`.

## Modules

```mermaid
classDiagram
  direction LR
  class protocol_ts["shared/protocol.ts"] {
    <<changed>>
    canonicalKey(s) string  «new»
    parseUserId(input) string|null  «new»
    join.recover / identify: doc comments
  }
  class userid_ts["client/src/userid.ts"] {
    <<new>>
    joinPlan(input, held?) JoinPlan
  }
  class home_ts["home.ts"] {
    <<changed>>
    renderHome(root, enter, notice?, prefill?: code+userId)
    #uid field, prefill per code+role
    Join: saved | new(ask) | invalid | recover
  }
  class recover_ts["recover.ts"] {
    <<changed>>
    recover(code, key, enter, home)
    saves profile.role from identity
  }
  class main_ts["main.ts"] {
    <<changed>>
    #k= → renderHome(prefill code+userId)
    no recover import
  }
  class keyscreen_ts["room/keyscreen.ts"] {
    <<changed>>
    ID text .ks-id, Copy, Close, .ks-status
    no QR, Print, onShare
  }
  class qr_ts["room/qr.ts"] {
    <<changed>>
    qrSvg, roomUrl
    recoveryUrl «removed»
  }
  class NarratorView {
    <<changed>>
    showIssuedKey: no onShare
  }
  class Room {
    <<changed>>
    comments only (recovered compare unchanged)
  }
  class Hub {
    <<changed>>
    join: joined.token = canonicalKey(msg.token)
  }
  class Store {
    <<changed>>
    addMember / replaceKey: randomUUID()
    findMemberByToken: hash(canonicalKey(t))
  }
  class i18n_ts["i18n.ts"] {
    <<changed>>
    + userId, userIdHint, userIdInvalid, idCopied, copy, joinNewAsk(name)
    - keyScan, print, shareKey, shareKeyText, keyCopied
  }
  main_ts --> home_ts
  home_ts --> userid_ts
  home_ts --> recover_ts
  home_ts --> dialog_ts["dialog.ts"]
  recover_ts --> dialog_ts
  userid_ts ..> protocol_ts
  Room --> keyscreen_ts
  NarratorView --> keyscreen_ts
  Hub --> Store
  Hub ..> protocol_ts
  Store ..> protocol_ts
```

`JoinPlan = { t: 'saved' } | { t: 'new'; ask?: string } | { t: 'invalid' } | { t: 'recover'; key: string }`, where
`held` is `{ token, name }` of `rooms.get(code, role)` and `ask` is the held character's name.

`parseUserId`: trim; a UUID (any case) → lowercase; 32 hex digits → lowercase with hyphens added; a 32-character
base64url string → as is (old keys stay case-sensitive); anything else → `null`.

## Data

No ER change: no table, column or migration. Old base64url hashes stay valid; new rows get hashes of UUIDs.
`localStorage` is unchanged (`rooms[CODE:role].token`, now holding the canonical key the server returned).

## Flows

### 1. Home join with the prefilled ID

```mermaid
sequenceDiagram
  actor U as User
  participant HM as home.ts
  participant LS as localStorage
  participant R as Room
  participant H as Hub
  U->>HM: types code ABCD2345 (or /r/CODE, or role change)
  HM->>LS: rooms.get(code, role)
  LS-->>HM: {token: ID, name: Ana}
  HM->>HM: #uid = ID (only when code+role changed; typed values kept)
  U->>HM: Join
  HM->>HM: joinPlan(#uid, held) → saved
  HM->>R: enter(code, role, Ana) (saved name, S9)
  R->>H: join {token: ID} (no recover flag)
  H-->>R: joined {token: ID}
  Note over R: token sent → no key screen, other devices stay
```

### 2. Typed-ID recovery (identify → switch prompt → join recover)

```mermaid
sequenceDiagram
  actor U as User
  participant HM as home.ts
  participant RC as recover.ts
  participant H as Hub
  participant S as Store
  participant D as confirmDialog
  participant R as Room
  participant O as Ana's other devices
  U->>HM: types " 3F2A...8C47 " and Join
  HM->>HM: read() saves profile; joinPlan → parseUserId
  alt malformed
    HM-->>U: "This is not a valid User ID." (no request)
  else well-formed, not the held key
    HM->>RC: recover(code, key, enter, homeAgain)
    RC->>H: identify {code, token: key} (own socket)
    H->>S: findMemberByToken(code, canonicalKey(key))
    alt key does not work
      H-->>RC: error key_invalid / room_not_found / rate_limited (tokenMiss, S4 order)
      RC->>HM: homeAgain(notice) — code and typed ID kept; key_invalid offers "Join as a new character"
    else valid
      H-->>RC: identity {role, memberId, name}
      RC->>RC: profile.role = role (the ID decides the role)
      opt device holds another member of that role
        RC->>D: "This device is already Bruno… Switch to Ana?"
        D-->>RC: Cancel → enter(code, role, Bruno); stop
      end
      RC->>R: rooms.save(token: key); enter(code, role, Ana, {recover: held !== key})
      R->>H: join {token: key, recover: true}
      opt not the creator (02.03)
        H->>S: replaceKey → NEW (UUID)
        H-->>O: error key_invalid, close
      end
      H-->>R: joined {token: NEW or canonical key}
      R-->>U: key screen "This is a new User ID. Your old one no longer works." (only if token changed)
    end
  end
```

### 3. Empty field → confirm → new character

```mermaid
sequenceDiagram
  actor U as User
  participant HM as home.ts
  participant D as confirmDialog
  participant R as Room
  participant H as Hub
  U->>HM: empties #uid, Join
  HM->>HM: joinPlan('', held) → new {ask: Ana} (no ask if nothing held)
  HM->>D: "Join as a new character? Ana stays in the room, but this device forgets their User ID."
  alt Cancel
    HM->>HM: #uid = held token again, stay on home
  else Confirm
    HM->>HM: rooms.forgetKey(code, role, held.token) (Question 4)
    HM->>R: enter(code, role, typed name)
    R->>H: join (no token)
    H-->>R: joined {token: NEW}
    R-->>U: key screen with the new ID
  end
```

"Join as a new character" after `key_invalid` empties `#uid` and clicks Join; the key is already forgotten, so
`joinPlan` returns `new` without `ask`.

### 4. Old `#k=` link → home fields filled

```mermaid
sequenceDiagram
  actor U as User
  participant M as main.ts
  participant HM as home.ts
  U->>M: opens /r/ABCD2345#k=KEY (old printed QR)
  M->>M: read k; history.replaceState(pathname) — fragment gone
  M->>HM: renderHome(app, enterRoom, undefined, {code, userId: KEY})
  HM-->>U: code + User ID filled, selected role unchanged, not joined
  U->>HM: Join → flow 2 (an ID of the other role switches the role)
```

### 5. Narrator "New key" shown as a UUID with Copy

```mermaid
sequenceDiagram
  actor G as Narrator
  participant NV as NarratorView
  participant H as Hub
  participant S as Store
  participant KS as keyscreen.ts
  participant P as Ana's devices
  G->>NV: New key for Ana → confirm
  NV->>H: issueKey {memberId: ana}
  H->>S: replaceKey(ana) → UUID
  H-->>P: error key_invalid, close
  H-->>NV: newKey {memberId: ana, token, keyCreatedAt} (this narrator only)
  NV->>KS: openKeyScreen({issued: true, token, name: Ana})
  KS-->>G: ID text + "Give this ID only to…" + "It works once…", Copy, Close
  G->>KS: Copy
  KS->>KS: clipboard.writeText(token) → .ks-status "ID copied" (fails → select the ID text)
```

## Change plan

### shared/
- `protocol.ts`: add `canonicalKey` and `parseUserId` (both sides need the same rules); update the doc comments of
  `join.recover` ("first join after typing an ID this device did not hold") and `identify`.

### server/
- `store.ts`: `addMember`, `replaceKey` → `randomUUID()` (01.04); `findMemberByToken` hashes `canonicalKey(token)`.
  `revokeKey`'s throwaway hash stays random bytes. Update the token comments.
- `hub.ts`: in `join`, `token = canonicalKey(msg.token)` so `joined.token` is what the server hashed (step 2
  decision). `isToken`, limiters, `tokenMiss`, creator rule, logging unchanged.

### client/
- `userid.ts` (new): `joinPlan` only; no DOM, unit-testable.
- `home.ts`: `#uid` field under `.joinrow` (`autocomplete="off"`, `spellcheck="false"`, `autocapitalize="none"`,
  `aria-describedby` hint, value escaped); state `uid` + `uidFor` (`code:role`) so a language redraw keeps it;
  refill on code input, role change and prefill; Join follows `joinPlan` (`new` with `ask` → `confirmDialog`, then
  `rooms.forgetKey`; Cancel refills `#uid`), disables Join while `recover` runs;
  `enter` type gains `opts?: EnterOpts`; prefill parameter becomes `{ code?, userId? }`; `joinNew` empties `#uid`.
  "Create room" untouched.
- `recover.ts`: doc comment; `profile.save({ ..., role })` on `identity`; `home` callback now supplied by
  `home.ts` (re-renders home with the notice and keeps code + typed ID).
- `main.ts`: drop `recover` import and the `#k=` join branch; pass `{ code, userId: hash.get('k') }` to
  `renderHome`; keep stripping the fragment and the `#gm=` handling.
- `room/keyscreen.ts`: `.ks-id` text, Copy (writes `token` only, shows `idCopied` in its own `role="status"`
  line), Close; remove QR, Print, `print-key`, `onShare`; texts per 03.06.
- `room/qr.ts`: remove `recoveryUrl`.
- `room/narrator.ts`: `showIssuedKey` without `onShare`.
- `room/room.ts`: comments ("recovery link" → "typed ID"); no logic change.
- `i18n.ts` (PT/EN): new `userId`, `userIdHint`, `userIdInvalid`, `idCopied`, `copy`, `joinNewAsk(name)`; changed
  `keyWarn`, `keyHolder`, `keyRecovered`, `issuedHint`, `issuedOnce`, `newKeyWarn`, `keyOffline`; removed
  `keyScan`, `print`, `shareKey`, `shareKeyText`, `keyCopied` (knip checks leftovers).
- `style.css`: drop `.ks-body .qr`, `.print-only`, `.screen-only`, `@media print`; add `.ks-id` (monospace,
  `overflow-wrap: anywhere`, `user-select: all`, fits 36 chars at 360 px), `.ks-status`, the field hint.

### Docs
- README "Recovery key", rate-limit paragraph, `recover.ts` tree line, protocol table (`join.recover`,
  `identify`) — step 5. Debt S3 and accepted risks — step 6.

## Test plan

| Layer | File | Proves (feature → scenario) |
| --- | --- | --- |
| unit | `test/unit/userid.test.ts` (new) | `parseUserId`: malformed outline (`ana`, short, `zz`) → null; capitals, spaces, no hyphens → canonical; base64url kept, case kept. `canonicalKey`. `joinPlan`: saved, typed = held after normalising → saved, empty with/without held, invalid, recover (home-user-id) |
| integration | `test/integration/server.test.ts`, "recovery keys" | keys from new join, `renewKey`, `issueKey`, recover join are lowercase UUID v4; upper-case UUID found by `join` and `identify`, `joined.token` lowercase (recovery-key "one readable form", home-user-id "standard form"); seeded base64url key still works and is case-sensitive (recovery-key "older key"); existing token/limiter tests unchanged |
| UI | `e2e/helpers.ts` | `recoveryLink` → `userIdOf(page, code, role)` (from storage) and `joinWithId(page, code, id)` |
| UI | `e2e/recovery-key.spec.ts` | key screen shows a UUID, no `svg.qr`, only Copy and Close; Copy puts only the ID on the clipboard + "ID copied" (Chromium clipboard permission); typed ID on a new device → "This is a new User ID…", old device `key_invalid`, reuse → `key_invalid`; old `#k=` link fills code + ID, address has no hash, Join recovers once |
| UI | `e2e/home-user-id.spec.ts` (new) | field under room code; prefill follows code and role; typed value kept over a name change; malformed → error, still home; empty field → prompt text, Cancel refills; narrator ID with Player chosen → narrator; 360 px: no sideways scroll (`scrollWidth <= clientWidth`) |
| UI | `e2e/narrator-keys.spec.ts` (new, small) | narrator New key → ID text, Copy and Close only; player enters it → own new ID |

By hand (and why): PT texts on real screens (wording, not logic); a real 360 px phone and its keyboard (no
auto-capitalise or suggestions — browsers differ); Copy on iOS Safari and on plain-http LAN (no
`navigator.clipboard`, falls back to selecting the text); screen reader reading the hint; an offline device on the old
service-worker build opening an old `#k=` link.

## Decisions (step 4, 2026-12-19)
All questions answered; see the prompt's Decisions "(step 4)": status line inside the key screen for "ID copied";
Copy selects the text when there is no clipboard API; recovery errors keep the home fields; `joinPlan` in its own
module with unit tests; "new character" uses `rooms.forgetKey`; other-role IDs go through `identify`.

## Deviations
- `recover.ts` is called from `home.ts`, not `main.ts`; its `home` callback no longer resets the address (none to
  reset). Planned in the prompt's Impact.
- Impact asks `recover.ts` to set `profile.role` on `key_invalid`; here home's `read()` already saved the selected
  role before `recover` runs, and `recover` saves the server's role on `identity`. Same result, one place less.
- The server lowercases only hyphenated UUIDs (01.04); adding hyphens to 32 hex digits is client-side only. An old
  32-character base64url key made only of hex characters would be read as a UUID and miss (chance about 1e-15;
  accepted).
- A new e2e file for the narrator's issued key is added; if the members menu proves hard to drive, that scenario
  stays manual and step 5 reports it.

## Implementation notes (step 5, 2026-12-19)
Where the code differs from the plan above:
- Home "Join" needs the name only for a new character (`new` plan); returning (`saved`) and recovering use the name
  stored for the character, so a fresh device recovers with just the code and the ID (account-recovery
  "Entering a User ID" step).
- A value typed in `#uid` survives a code or role change unless this device holds an ID for the new code and role
  (pasting the ID before typing the code keeps it). Prefilled values still follow code and role as in flow 1.
- Copy falls back to selecting the ID when the page is not a secure context (`isSecureContext`) or `writeText`
  fails; the clipboard API exists only on secure pages.
- `client/src/userid.ts` imports `shared/protocol.js` with the extension, because the unit tests type-check it with
  Node's module rules.
- The "Join as a new character?" dialog's buttons are "Join as a new character" and "Cancel".
- UI tests: the key screen checks (text, buttons, 360 px, Copy) share one room, as room creation is limited to 10
  per minute per address and every UI test runs from 127.0.0.1.
