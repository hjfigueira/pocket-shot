# Home in steps: design

Step 4 of the feature workflow, 2026-12-20. Inputs: `.specs/prompts/home-steps.md` (final, with its Decisions and
Impact), ADR 06.01 and the unchanged ADRs, `home-steps.feature` and the five updated feature files, and the code as of
4296a96. Client only: no server, protocol, storage or dependency change.

## Overview

1. **One place moves between screens: `main.ts`.** It writes every address, listens to browser Back, and decides
   whether a step or a room shows. Steps never touch `history`; they call `goTo`, `goBack` or `enter`.
2. **One pure module knows the addresses: `address.ts`.** Address to step, step to address, the step before.
3. **One render function per step** in `client/src/home/`, inside a shared shell (header, notice, title focus).
4. **What the user typed is one object in memory, the `HomeForm`.** `main.ts` owns it and hands it to each step. It is
   never written to an address or to `history.state`.
5. **`history.state` is only `{ n }`**, the position of the entry. Comparing it with the position on screen tells Back
   from Forward. An entry without a number was made by a pasted link.

The history rules below were tried as a small throw-away page in Chromium, along the paths in "History entries",
including a pasted link, a reload in a room and a double press of "Back". Safari and Firefox were not tried.

## Modules

```mermaid
classDiagram
  direction LR

  class address {
    <<new>>
    client/src/address.ts, pure
    +readAddress(pathname, hash) Address
    +stepPath(step) string
    +roomPath(code) string
    +cleanPath(address) string
    +stepBefore(step) Step
  }

  class main {
    <<changed>>
    client/src/main.ts
    form, room, shown, shownAt, nameAskedAt, wanted
    -openAddress(position, firstLoad)
    -arrive()
    -showStep(step, notice, firstLoad)
    -goTo(step)
    -continueFromName()
    -goBack()
    -enterRoom(code, role, name, opts)
    -openRoomHere(code, role, name, opts)
    -leaveRoom()
    -exitRoom(notice)
    -closeRoom()
    -writeEntry(path)
    -addEntry(path)
  }

  class homeIndex {
    <<new>>
    client/src/home/index.ts, was home.ts
    +renderHome(root, step, form, nav, view)
    +dropAnswer()
    +closeHome()
  }

  class form {
    <<new>>
    client/src/home/form.ts
    +HomeForm name, role, code, uid
    +freshForm(previous) HomeForm
    +saveProfile(form)
    +cleanName(name) string
  }

  class parts {
    <<new>>
    client/src/home/parts.ts
    +langSwitch() string
    +stepHead(title) string
    +nameLine(form) string
    +roleChoice(form, legend) string
    +errorLine() string
    +bindRoleChoice(root, form)
    +showError(root, text)
  }

  class overlay {
    <<new>>
    client/src/home/overlay.ts, moved from home.ts
    +openOverlay(opener, label, body)
    +closeOverlay()
  }

  class steps {
    <<new>>
    home/name.ts, choice.ts, join.ts, create.ts
    +renderName(box, ctx)
    +renderChoice(box, ctx)
    +renderJoin(box, ctx)
    +renderCreate(box, ctx)
  }

  class userid {
    <<changed>>
    client/src/userid.ts, pure
    +UserIdField value, shown, fromLink
    +refreshField(field, device) UserIdField
    +readUserIdField() unchanged
  }

  class dialog {
    <<changed>>
    client/src/dialog.ts
    +confirmDialog(text, ok, cancel)
    +cancelDialog()
  }

  class Room {
    <<changed>>
    client/src/room/room.ts
    +sendPending()
    +destroy() also cancels an open question
  }

  class RoleView {
    <<changed>>
    client/src/room/view.ts
    +sendPending() optional
  }

  class PlayerView {
    <<changed>>
    client/src/room/player.ts
    +sendPending() was the private flush
  }

  main --> address
  main --> homeIndex : renderHome
  main --> form : freshForm
  main --> Room : openRoom
  homeIndex --> steps : draws one
  homeIndex --> overlay
  homeIndex --> dialog
  steps --> parts
  steps --> form
  steps --> userid : join step only
  Room --> parts : langSwitch
  Room --> dialog
  Room --> RoleView
  PlayerView ..|> RoleView
```

### Shapes

```ts
// address.ts
type Step = 'name' | 'choice' | 'join' | 'create';
interface Address { step: Step; code?: string; gmKey?: string; oldKey?: string } // the last three only for /r/CODE

// userid.ts
interface UserIdField { value: string; shown: string; fromLink: boolean }

// home/form.ts
interface HomeForm { name: string; role: Role; code: string; uid: UserIdField }

// home/index.ts: what main.ts offers the steps
interface HomeNav { goTo(step: 'join' | 'create'): void; continueFromName(): void; goBack(): void; enter: Enter }

// home/index.ts: what each step function gets
interface StepContext {
  form: HomeForm;
  nav: HomeNav;
  signal: AbortSignal; // aborted when the user leaves this step
  waiting: boolean;    // "Create room" was pressed; kept when the language changes
  redraw(): void;
}
```

`StepContext` is made once per step change and kept for redraws (language, install button, ✕, "Forget"). `HomeNotice`
stays exported from `home/index.ts`, so `room/index.ts` and `room/view.ts` keep their imports.

## History entries

`shown` is the screen now (`Step` or `'room'`), `shownAt` its position. Three rules cover every path:

- **Forward** (Continue, a choice): `addEntry`. **Entering a room** from `/join` or `/new`: first the entry left behind
  becomes `/join`, then `addEntry('/r/CODE')`. From an `/r/...` address: the room takes that entry.
- **On-screen "Back"**: position 0: the entry becomes the step before. Otherwise `history.back()` with `wanted` set to
  the step before; the entry it lands on becomes that step, whatever it was.
- **Browser Back onto a second entry of the step already shown**: go back once more. On position 0, where nothing of
  ours is below, show the step before instead.

The browser cannot delete an entry. After "Leave", a reload in a room or a pasted link there may be two entries for
the join step; the third rule makes sure the user never notices.

| Path (name known unless said) | Entries, `[ ]` = on screen | Browser Back then shows |
|---|---|---|
| Open, Continue, Join a room | `/` `/start` `[/join]` | choice, name, leaves the app |
| ... Join, in the room | `/` `/start` `/join` `[/r/A]` | join, choice |
| ... Create a room, in the room | `/` `/start` `/join` (was `/new`) `[/r/A]` | join, choice |
| ... "Leave", removed, any exit with a notice | `/` `/start` `/join` `[/join]` | choice (one hidden hop) |
| ... reload in the room | `/` `/start` `/join` `[/r/A]` as join step | choice (one hidden hop) |
| ... narrator link pasted in the room | `/` `/start` `/join` `/r/A` `[/r/A]` | choice (two hidden hops) |
| ... browser Back, then Forward | `/` `/start` `/join` `[/r/A]` as join step, code A | choice (one hidden hop) |
| Room link first | `[/r/A]` as join step | leaves the app |
| Room link first, Join | `[/r/A]` as room | leaves the app |
| Room link first, no name, Continue | `/r/A` (asks the name) `[/r/A]` as join step | name step, leaves the app |
| ... Join, in the room | `/r/A` (asks the name) `[/r/A]` as room | join (entry becomes `/join`), leaves the app |
| ... on-screen "Back" instead | `[/start]` `/r/A` | leaves the app |
| `/join` first, on-screen "Back" | `[/start]` | leaves the app |
| Role switch in the room (ADR 01.06) | unchanged | as before the switch |

## Flows

### 1. Page load, links and pasted links

```mermaid
sequenceDiagram
  actor U as User
  participant B as Browser
  participant M as main.ts
  participant A as address.ts
  participant H as home

  alt page load or reload
    B->>M: script runs, position = history.state.n or 0
  else link pasted into a tab already at /r/CODE
    B->>M: popstate, then hashchange (no number in the state)
    Note over M: position = shownAt + 1. The second event finds a<br/>numbered entry already shown and does nothing
  end
  M->>A: readAddress(pathname, hash)
  A-->>M: step, code, narrator key or old key
  M->>B: replaceState(n, clean path) before anything else
  opt a room is open
    M->>M: room.sendPending(), room.destroy()
  end
  M->>M: form = freshForm(form), then code, old key into the User ID field
  opt narrator key
    M->>M: narratorKeys.save, form.role = gm, saveProfile
  end
  alt the form has a name, or the address is the name step
    M->>H: renderHome(step of the address)
  else no name
    M->>M: nameAskedAt = position
    M->>H: renderHome(name)
    U->>H: name, Continue
    H->>M: continueFromName()
    M->>B: pushState(n + 1, same path)
    M->>H: renderHome(step of the address), form already filled
  end
```

### 2. Forward and Back between steps

```mermaid
sequenceDiagram
  actor U as User
  participant H as home
  participant M as main.ts
  participant B as Browser

  U->>H: Join a room
  H->>M: goTo(join)
  M->>B: pushState(n + 1, /join)
  M->>H: renderHome(join), focus on the title

  U->>H: on-screen Back
  H->>M: goBack()
  Note over M: ignored while wanted is set (double press)
  M->>H: dropAnswer()
  alt position is 0
    M->>B: replaceState(0, /start)
    M->>H: renderHome(choice)
  else an own entry is below
    M->>M: wanted = choice
    M->>B: history.back()
    B->>M: popstate, arrive()
    M->>B: replaceState(n, /start) if the entry was another step
    M->>H: renderHome(choice), wanted cleared
  end
```

`arrive()` serves `popstate`, `hashchange` and a `pageshow` from the back/forward cache:

```ts
function arrive() {
  const n = entryNumber(); // history.state?.n
  if (n === undefined || location.hash) return openAddress(shownAt + 1); // a pasted link
  if (n === shownAt) return; // the second event of the same change
  const back = n < shownAt;
  shownAt = n;
  if (room) {
    leaveRoom(); // sendPending, destroy, fresh form
    if (back) {
      writeEntry(stepPath('join'));
      return showStep('join');
    }
  }
  const at = readAddress(location.pathname, location.hash);
  const here = stepToShow(at); // the name step when the name is missing or this entry asked for it
  const second = back && here === shown;
  if (second && (n > 0 || here === 'name')) return history.back();
  const step = wanted ?? (second ? stepBefore(here) : here);
  if (step !== here) writeEntry(stepPath(step));
  if (!form.code) form.code = at.code ?? '';
  showStep(step);
}
```

### 3. Enter and leave a room

```mermaid
sequenceDiagram
  actor U as User
  participant H as home
  participant M as main.ts
  participant B as Browser
  participant R as Room
  participant S as Server

  U->>H: Join, a recent room, or Create room answered
  H->>M: enter(code, role, name, opts)
  M->>H: closeHome()
  alt address is /r/...
    M->>B: replaceState(n, /r/CODE)
  else /join or /new
    M->>B: replaceState(n, /join)
    M->>B: pushState(n + 1, /r/CODE)
  end
  M->>R: openRoomHere()
  opt the User ID has the other role here
    R->>M: reopen(role)
    M->>R: openRoomHere() again, history untouched
  end

  alt browser Back
    U->>B: Back
    B->>M: popstate, arrive()
    M->>R: sendPending()
    R->>S: sheet (only if an edit waits)
    M->>R: destroy() closes the socket, the key screen and any question
    M->>B: replaceState(n, /join)
  else Leave room
    U->>R: Leave room
    R->>S: sheet (only if an edit waits), then leave
    R->>M: exitRoom()
    M->>R: destroy()
    M->>B: replaceState(n, /join)
  else removed, room deleted, access ended, ID changed
    S->>R: kicked or error
    R->>M: exitRoom(notice), no sendPending
    M->>R: destroy()
    M->>B: replaceState(n, /join)
  end
  M->>H: renderHome(join, fresh form, notice)
```

### 4. "Create room" and a late answer

```mermaid
sequenceDiagram
  actor U as User
  participant C as create step
  participant M as main.ts
  participant S as Server

  U->>C: Create room
  C->>C: ctx.waiting = true, button disabled
  C->>S: POST /api/rooms with ctx.signal
  alt answer while the step is shown (also after a language change)
    S-->>C: code, narrator key
    C->>C: narratorKeys.save
    C->>M: enter(code, role, name)
  else error while the step is shown
    S-->>C: error
    C->>C: ctx.waiting = false, button enabled again, error under it
  else the user left first
    U->>M: Back
    M->>C: the signal is aborted
    S-->>C: answer or error
    C->>C: signal.aborted, so nothing is saved, shown or entered
  end
```

`signal.aborted` is checked right after the answer or error, before anything else. The server may still have
made the room; it goes with the normal cleanup.

## The nine traps

1. **Same step twice in history.** `{ n }` in `history.state` and the "second entry" rule in `arrive()`. Each hidden
   hop fires `popstate` again, so several duplicates in a row need no loop. `wanted` survives the hops, so on-screen
   "Back" from a duplicated join step also ends on the choice step.
2. **Back from a created room.** `enterRoom` turns the `/new` entry into `/join` before it adds the room's entry. So
   both Back and "Leave" find a join step below.
3. **Role switch.** The reopen callback calls `openRoomHere`, which does not touch history; only `enterRoom` does. It
   also sets `form.role`, so the role is right with blocked storage.
4. **Pasted links.** `openAddress` is the only reader of a fragment, for load and paste. It cleans the entry the link
   made with `replaceState` before it uses the key, so no entry of ours keeps one. Whichever event comes first does the
   work; for the other, `n === shownAt`. Any other fragment is removed the same way.
5. **User ID field.** `UserIdField` keeps value, shown value and "from a link" together. `refreshField`, called when
   the join step is drawn, replaces value and shown value **together**, and only if the user left the field as it was
   and it did not come from a link. A typed value is never touched. If another tab changes the ID while the step is
   open, the value still equals `shown`, and `readUserIdField` reads that as the device's ID, as today.
6. **No saved name.** `stepToShow` asks `cleanName(form.name)`, the name in memory. `freshForm(previous)` takes name
   and role from storage when a name is stored there, else from `previous`, so blocked storage cannot bring the
   question back. The User ID and code always start afresh in it.
7. **Late answers.** Flow 4. `dropAnswer` aborts at the press of "Back", not only when `popstate` comes.
8. **Open questions.** `cancelDialog()` closes the open question as "cancel". `closeHome()` (every step change and
   entering a room) and `Room.destroy()` call it, so "Forget" or "Change" never runs afterwards. `closeHome()` also
   closes the overlay and drops the language and install listeners, which today stay active inside a room.
9. **Pending edit.** `sendPending()` is called in two places: `leaveRoom()` in `main.ts` (Back, Forward, pasted link)
   and the menu's "Leave room", before `leave`. Never from `destroy()` or `exitRoom()`: after the server ended the
   access, the edit would be marked as saved and lost. `close()` on a socket still delivers what was sent before.

Also asked for:

- **Name step and join step at one address.** Both entries are `/r/CODE`. `nameAskedAt` (memory) remembers the
  position that asked, so Back shows the name step there. Writing or adding an entry at that position clears it. After a
  reload it is gone and that entry shows the join step, now that the name is saved.
- **Page restored from the back/forward cache.** The step or room is still there with its fields. The `pageshow`
  listener (only when `persisted`) clears `wanted` and calls `arrive()`, which does nothing unless the restored entry is
  another one. A room reconnects by itself, as today.

## File plan, in order

Steps 1-3 each leave the app working. Steps 4 and 5 only compile together; e2e is green again after 6.

1. **`client/src/address.ts`** (new) and `test/unit/address.test.ts`. The `/r/CODE` pattern moves here from `main.ts`.
   Imports use `.js`, as in `userid.ts`, so the unit tests can load it.
2. **`client/src/userid.ts`**: `UserIdField`, `refreshField`. Tests in `test/unit/userid.test.ts`.
3. **Leaving cleanly.** `dialog.ts`: `cancelDialog`. `room/view.ts`: optional `sendPending`. `room/player.ts`: `flush`
   becomes the public `sendPending`. `room/room.ts`: `sendPending()`, "Leave room" calls it first, `destroy()` cancels
   the question, `langSwitch` comes from `../home/parts`.
4. **`client/src/home.ts` becomes `client/src/home/`:**

   | File | Holds |
   |---|---|
   | `index.ts` | `renderHome`: header, notice, the step's box, redraw on language, title focus (`preventScroll`, page scrolled to the top, for which `main.ts` turns the browser's own scroll restoring off; not on the first load), `StepContext`; `dropAnswer`, `closeHome`; types |
   | `form.ts` | `HomeForm`, `freshForm`, `saveProfile`, `cleanName` |
   | `parts.ts` | `langSwitch`, `stepHead` ("Back" and the title with `tabindex="-1"`), `roleChoice` with its listener (narrator first), `showError` |
   | `overlay.ts` | `openOverlay`, `closeOverlay`, unchanged |
   | `name.ts` | name field, Continue, needs-a-name error, install and app QR buttons and their icons |
   | `choice.ts` | the two large buttons |
   | `join.ts` | Recent rooms, role, code, User ID, "Forget", Join; the checks of today's `join()` minus the name |
   | `create.ts` | role, "Create room" (flow 4) |

   The name step's title is an `h2` that holds the field's `label`, so "Your name" is written once. The install
   listener redraws the name step only. The name is saved while typing, as today, and tidied on Continue.
5. **`client/src/main.ts`**: the functions in the class diagram, about 130 lines. `goHome` becomes `exitRoom`.
   Listeners: `popstate`, `hashchange`, `pageshow`. With it `i18n.ts` (item 23, `or` removed in both languages) and
   `style.css` (choice buttons, "Back" at least 44 px high, step title without a focus frame; `.sep` removed; the
   comments that say where the round buttons are).
6. **e2e**: `helpers.ts` first, then the specs (below).
7. **`test/integration/server.test.ts`**: one test for the addresses.
8. **README**: the User ID, install and language lines, and `src/home/` and `src/address.ts` under Structure.
9. Update this file if the code had to differ.

`net.ts`, `store.ts`, `pwa.ts`, `sw.js`, the manifest and `server/` do not change.

## Test plan

### Unit
- `address.test.ts`: every address to its step (`/`, `/start`, `/join`, `/new`, `/r/` with 6 and 8 characters, lower
  case, unknown, too long); fragment keys only with a room code; paths and the step before.
- `userid.test.ts`: `refreshField`: untouched follows the device; typed, cleared and from-a-link values stay; after a
  refresh `readUserIdField` still says "device".

### Integration
- `/start`, `/join`, `/new` and `/r/ABCD2345` answer 200 with the app.

### e2e helpers
- New `continueWithName(page, name?)`: on the name step, fills the name if one is given or the field is empty
  ("Visitor"), then presses "Continue".
- New `openJoinStep(page, name?)` and `openCreateStep(page, name?)`: `goto('/')`, `continueWithName`, the choice.
- `createRoom`, `joinAsPlayer`, `joinWithId` keep their signatures and use them. Role, code and ID are filled on the
  step; `joinWithId` leaves the role alone, as today.
- "Join" and "Create room" (and "Entrar", "Criar sala") are found with `exact: true`.

### e2e, existing specs
- `home`: the PT test expects "Continuar". `home-user-id`: field tests start at the join step; `/r/CODE` on a new
  device goes through `continueWithName`; the "typed ID is kept" test changes role and code instead of the name;
  "Create room uses the device ID" types on the join step, goes Back and creates; the round-button check goes.
- `recovery-key`: the first two tests walk the steps. `player-id`: `openJoinStep` before Recent rooms and the field; the
  old-link test gives the name first and checks the clean address on the name step.
- `character-sheet-creation`: `openJoinStep` before Recent rooms. `narrator-access`, `dice3d`: helpers only.

### e2e, new `home-steps.spec.ts`

| Test | Proves |
|---|---|
| Walk all steps; needs a name; Enter; role kept; PT texts | steps, texts, keyboard |
| "Back" and browser Back from each step; double press of "Back"; `/join` opened directly | trap 1, item 12 |
| Addresses, reload, unknown address; the same without a name | items 11, 14 |
| Values kept through all steps and a language change; a reload forgets them; address and `history.state` hold only `n` | item 13, ADR 06.01 |
| Narrator link and old link, with and without a name; Back after the asked name | item 16, name step sharing an address |
| Both links pasted (`goto` with only a new fragment) on the join step and in a room; Back and Forward never show a key | trap 4 |
| Room entered by Join, Recent, Create, and with a role switch: Back, Back, then Forward | traps 1, 2, 3 |
| "Leave", kicked and reload in a room, then Back once shows the choice step; the notice goes | traps 1, 2 |
| Room link first, Join, Back leaves the app | item 18 |
| Notes changed, then at once Back or "Leave": the narrator sees them. Two tabs: the other one stays | trap 9 |
| ID changed in another tab, join step untouched: joins as the same character, narrator sees no extra member | trap 5 |
| "Create room" held back with `page.route`: second press, language change, error, Back before success and error | trap 7 |
| Open "Forget" and "Change my User ID" questions and the QR overlay, then Back or Forward | trap 8 |
| `localStorage` that throws (`addInitScript`): name, join step, join, Leave | trap 6 |
| Focus on the title after a change, nothing focused on load; 360x640 in PT and EN, 44 px buttons | items 21, 22 |

### By hand
- Android phone, installed and in Chrome: the back gesture along every row of the table, above all after "Create room",
  since Chrome may skip entries (Playwright's Back does not go through that rule).
- iPhone Safari: the swipe back, a pasted narrator link, and returning from another site (back/forward cache).
- Firefox: a pasted link, and Back after a reload in a room.
- A screen reader announces the title on a step change, and errors.

## Defaults (step 4)

Also in the prompt's Decisions.

- On a new device, Back from a link's room shows the join step, not the name step again; the next Back leaves the app.
- A code the user typed wins over the code of an address reached with Back or Forward; the address fills an empty field.
- A room entered from an `/r/...` address takes that entry, also for another code or a recent room.
- When nothing but second entries of the same step is below, browser Back shows the step before instead of nothing.

## Changes made while implementing (step 5)

- An error on the create step does not redraw it: the button is enabled again and the error goes into the alert line
  that is already there, so a screen reader announces it.
- The address the page opened with is written back in its clean form: `/r/abcd2345` becomes `/r/ABCD2345`, and an
  unknown address becomes `/`. (Writing back an address such as `//x` as it is would make the browser throw.)
- The code of an address also fills an empty field when the name step shows there, so "Continue" finds it.

## Deviations

None from the prompt, ADRs or specs. Two suggestions in the Impact section are solved slightly differently: the `/new`
entry becomes `/join` when the room is entered, not when Back lands on it, so that "Leave" is covered too; and
on-screen "Back" corrects the entry it lands on, because below a join step there may be a name step or a second join.
