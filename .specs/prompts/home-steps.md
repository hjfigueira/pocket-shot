# Home screen in steps: name, join or create, role

**Status: final (2026-12-20).** Builds on `player-id` (commit 4296a96).

## Goal
Today the home screen shows everything at once: name, role, "Create room", room code, User ID, "Join" and Recent
rooms. New players and narrators do not know which parts concern them. Split it into three short steps: your name;
join or create; then only what that choice needs. Nothing about rooms, User IDs or recovery changes, only where
things are and how the user moves between them.

## Scope
- In: `client/src/home.ts` (split into steps), `client/src/main.ts` (addresses, browser Back, links, returns from a
  room), PT/EN texts in `i18n.ts`, home styles in `style.css`, `e2e/` helpers and specs, the `.feature` files that
  describe the home screen, the README lines on the home screen.
- Out: new options for a room (name, settings); any server, protocol or storage change; what "Join", "Create room",
  the User ID field and "Forget this User ID" do (ADRs 01.06, 01.07, 02.07, 02.09); the room and key screens.

## The steps at 360 px
```
 1  /                          2  /start
+----------------------------+ +----------------------------+
| POCKET SHOT        [PT|EN] | | POCKET SHOT        [PT|EN] |
| (notice, if any)           | | < Back                     |
|                            | | WHAT DO YOU WANT TO DO?    |
| YOUR NAME                  | | +------------------------+ |
| Ana_______________________ | | | Join a room            | |
|                            | | | With a room code, ...  | |
| [        Continue        ] | | +------------------------+ |
| (error)                    | | +------------------------+ |
|                            | | | Create a room          | |
|     (install)  (app QR)    | | | Start a new game ...   | |
+----------------------------+ | +------------------------+ |
                               +----------------------------+
 3a /join or /r/CODE           3b /new
+----------------------------+ +----------------------------+
| POCKET SHOT        [PT|EN] | | POCKET SHOT        [PT|EN] |
| (notice, if any)           | | < Back                     |
| < Back                     | | CREATE A ROOM              |
| JOIN A ROOM                | | Your name: Ana             |
| Your name: Ana             | |                            |
|                            | | CREATE AS                  |
| RECENT ROOMS (if any)      | | (o) Narrator   ( ) Player  |
| ABCD2345  Ana - player [x] | |                            |
| WXYZ6789  Rui - narr.  [x] | | [      Create room       ] |
|                            | | (error)                    |
| I AM THE                   | +----------------------------+
| ( ) Narrator   (o) Player  |
| ROOM CODE                  |
| ABCD2345__________________ |
| USER ID                    |
| 3f2a9c1e-7b4d-4e8a-9f0c-.. |  (shown whole, not cut)
| Your User ID, the same ... |
| Forget this User ID        |
| [          Join          ] |
| (error)                    |
+----------------------------+
```

## Behaviour
**Steps**
1. Opening `/` always shows the name step: the name field, filled with the saved name, and "Continue". The round
   "Show app QR" and "Install app" buttons are on this step only.
2. "Continue" needs a name (spaces alone do not count); otherwise "Type your name to continue." shows and the field
   gets the focus. It then opens the choice step.
3. The choice step has two large buttons, "Join a room" above "Create a room", each with a one-line hint.
4. "Join a room" opens the join step: Recent rooms (when there are any), then the role, room code, User ID with its
   hint, "Forget this User ID" (when the device has an ID) and "Join".
5. "Create a room" opens the create step: "Create as" narrator or player, and "Create room". It has no code or
   User ID field and always uses the device's own User ID.
6. The join and create steps show the name as plain text ("Your name: Ana"); it is changed on the name step.
7. The role chosen last is preselected on both steps ("Player" on a new device).

**Joining, as today**
8. If the User ID already has a role in the room, that role wins over "I am", without an error, and is preselected
   next time.
9. Tapping a recent room enters it directly with its saved role, ignoring the form. ✕ removes it from the list. The
   list never shows a User ID.
10. "Forget this User ID" asks first, then stays on the join step with the code kept, the User ID field empty and no
    Recent rooms. The name stays.

**Moving between steps**
11. The addresses are `/` (name), `/start` (choice), `/join` and `/new`. Browser Back and the Android back gesture go
    one step back; on the first page opened they leave the app. A reload keeps the step. An unknown address opens the
    name step.
12. The on-screen "Back" goes to the step before (join or create to choice, choice to name), also when the page was
    opened directly on that step. Pressing browser Back afterwards does not return to the step just left.
13. Name, role, room code and typed User ID are kept while moving between steps and when the language changes. A
    reload keeps only what is saved today: name, role and the device's own User ID.
14. With no saved name, every address shows the name step first. "Continue" then opens the step that address stands
    for, filled in, without the choice step.
15. Enter in the name field presses "Continue"; Enter in the room code or User ID field presses "Join".

**Links and returns from a room**
16. `/r/CODE` opens the join step with the code filled in and keeps its address, so a reload keeps the code.
    `#gm=KEY` also preselects "Narrator". An old `#k=KEY` also puts that key in the User ID field. The fragment
    leaves the address bar at once, and survives item 14: after the name, the filled join step appears.
17. Every return from a room (Leave, removed, room deleted, access removed, ID changed on another device, key no
    longer valid) opens the join step, with the notice, if any, on top. The notice goes when the user changes step.
18. Browser Back inside a room leaves it, as "Leave" does, and opens the join step if the room was entered from these
    steps. If the room link was the first page, Back leaves the app as today. No Back press does nothing visible.

**Errors, access and size**
19. Errors show under the main button of the step that caused them, are announced (`role="alert"`) and go when the
    step changes. A failed "Create room" stays on the create step.
20. "Create room" cannot be pressed twice while waiting. If the user leaves the step before the answer, the app does
    not enter the room.
21. On a step change the focus moves to the step's title, so screen readers announce it and no keyboard pops up.
    Nothing takes the focus on the first page load. An open overlay or question closes when the step changes.
22. All steps fit 360 px without sideways scrolling, with the whole User ID readable. The name and choice steps fit
    360x640 without scrolling. Buttons that change step are at least 44 px high.
23. All texts exist in PT and EN. New ones:

| Where | EN | PT |
|---|---|---|
| Name step button | Continue | Continuar |
| Choice title | What do you want to do? | O que você quer fazer? |
| Choice, join step title | Join a room | Entrar numa sala |
| Its hint | With a room code, or back to a room you played | Com o código da sala, ou de volta a uma sala onde já jogou |
| Choice, create step title | Create a room | Criar uma sala |
| Its hint | Start a new game and invite others | Comece um jogo novo e convide os outros |
| Create step role | Create as | Criar como |
| Back | Back | Voltar |

"I am the" / "Eu sou", "Join" / "Entrar" and "Create room" / "Criar sala" stay; "or" / "ou" goes if unused.

## Constraints
- Plain code: no router library, no framework; one render function per step.
- No new stored data. If storage is blocked, the steps still work from memory until a reload.
- User IDs, keys and typed values never go into an address or `history.state` (ADR 01.05). The User ID is visible on
  the home screen only in its field on the join step.
- Today nothing listens to browser Back. Two traps: a room still connected behind a home step, and a link pasted into
  an open tab, which changes only the `#` part without a page load. That fragment must be read and removed as on load.
- No change to server, service worker or manifest: unknown paths already get `index.html`, offline too, and
  `start_url` is `/`. After a rollback, `/start`, `/join` and `/new` open the old home screen.
- Specs to update in step 3: `home-user-id`, `home-site-qr` (round buttons move to the name step),
  `account-recovery`, `player-id`, `recovery-key`: only where they say where things are.
- Tests: `e2e/helpers.ts` and the home specs go through the steps. "Join" and "Create room" need exact names in
  tests, since "Join a room" also matches "Join".

## Decisions
From the user, 2026-12-20:
- The steps are: 1 name; 2 join or create; 3 "I am" narrator or player. Join shows the User ID and room code; create
  shows "Create as".
- Recent rooms (code, character name, role; never the User ID) are on the join step, above the fields; a tap enters.
- `/join` and `/new` are addresses, and browser and Android Back work.
- `/` always shows the first step, also for devices with recent rooms.
- The texts in the table, except those listed as defaults below; "Join a room" above "Create a room"; QR and install
  only on the first step; links and returns from a room open the join step; errors under the step's main button; no
  new room options.
- A name is always required (`player-id`).

Replaced by the new request: name on both the join and create steps; the join/create choice as the first screen.

Defaults:
- The request ended at "display the create as"; read as "Create as" narrator or player (step 1, default).
- Saved name prefilled. A returning person reaches a recent room in three taps without typing (Continue, Join a room,
  the room); no shortcut on the name step, since the user put Recent rooms under Join (step 1, default).
- With a saved name, links and direct addresses skip the name step; without one, name first, then the step asked
  for. The name shows as text on step 3, so nobody joins under an old name unnoticed (step 1, default).
- The choice step's address is `/start` (step 1, default).
- Values kept between steps in memory only (step 1, default).
- Enter moves on; focus goes to the step title (step 1, default).
- No progress hint: links start at step 3, and the title and "Back" are enough (step 1, default).
- Role preselected from the last use; narrator listed first, as in the request (step 1, default).
- "I am" is ignored when the ID already has a role in the room, as in ADR 01.06 (step 1, default).
- "Forget this User ID" stays by the User ID field, on the join step only (step 1, default).
- Header with language switch on every step, because links open step 3 directly (step 1, default).
- Browser Back inside a room leaves it and opens the join step (step 1, default).
- "Create room" ignores a second press, and its answer after the step was left (step 1, default).
- Texts "Continue", "What do you want to do?" and "Create as", with their PT versions (step 1, default).
- Browser Back in a room only closes this tab's connection. It does not send the server's `leave`, which would also
  drop the person's other tabs and devices from the room; item 18's "as Leave does" is about what this screen shows
  (step 2, default).
- A sheet edit still waiting to be sent (up to 250 ms) is sent before the room closes, on Back and on "Leave"
  (step 2, default).
- A return from a room starts the join step afresh, as today: no room code, the device's own User ID, role and name
  as saved (step 2, default).
- A link for the same room pasted into an open tab acts like opening it: the room, if open, is left and the filled
  join step shows (step 2, default).
- A reload inside a room, or browser Forward to one, shows the join step with the code, as a reload does today; it
  does not enter by itself (step 2, default).
- A "Create room" answer that comes too late is dropped, narrator key included. The empty room goes with the normal
  cleanup of inactive rooms (step 2, default).
- When a link or direct address asked the name first, browser Back from the step after it shows the name step again,
  filled in, so a mistyped name can be fixed; the on-screen "Back" still goes to the choice step (step 3, default).
- An answer from the room after "Join" ("Room not found. Check the code." and the like) is a return from a room: it
  shows as the notice on top of the join step, as today, not under "Join" (step 3, default).
- On a new device, browser Back from a link's room shows the join step, not the name step again; the next Back leaves
  the app (step 4, default).
- A code the user typed wins over the code of an address reached with browser Back or Forward; the address only fills an
  empty field (step 4, default).
- A room entered from an `/r/...` address takes that history entry, also for another code or a recent room (step 4,
  default).
- When only second entries of the same step are below, browser Back shows the step before it, so no press does nothing
  (step 4, default).
- An unknown address shows the name step and the address bar then says `/` (step 5, default).
- Every step opens at its top, also with browser Back, Forward and a reload (step 5, default).
- If the role is changed while "Create room" is waiting, the room opens with the role shown when the answer comes
  (step 5, default).

## Open questions
None.

## Impact (step 2, 2026-12-20)

### ADRs
- New: 06.01 (steps have addresses, Back works, values in memory only), Accepted: it records the Decisions above.
- Still hold: 01.05, 01.06, 01.07, 01.08, 02.06, 02.07, 02.08, 02.09, 03.07, 03.08. Where they say "home screen" or
  "home field", read the join step. All others are not touched. None superseded.

### Layer map
- **shared/**, **database**, **deploy, env vars**: none.
- **server/**: none. Any path that is not a file already gets `index.html`; health and rate limits do not look at
  these addresses. An abandoned "Create room" still counts towards 10 a minute per IP, as today.
- **client/src/home.ts**: split into name, choice, join and create, one render function each, sharing the header.
- **client/src/main.ts**: all address handling: load, `popstate`, `hashchange`, step changes, entering and leaving a
  room. `goHome` goes to `/join` instead of `/`; `enterRoom` adds an entry instead of always replacing.
- **client/src/room/**: Back and "Leave" send the pending edit first (trap 9); `destroy()` closes an open question.
- **client/src/dialog.ts**: a question can be closed from outside and then counts as "cancel".
- **client/src/i18n.ts**: the texts of item 23; `or` goes. **style.css**: choice buttons, Back, step title; `.sep` goes.
- **store.ts, userid.ts, net.ts, pwa.ts, sw.js, manifest**: none. The worker answers every page with the one cached
  shell; `start_url` `/` opens the name step. Room QR, share and narrator links keep their form; the app QR stays `/`.
- **README**: the User ID, install and language lines, and the `home.ts` line under Structure.

### Specs and tests
- New `home-steps.feature`. Changed, only where things are: `home-user-id` (field position, role and name scenarios,
  "Create room"), `home-site-qr` (intro, first scenario), `account-recovery` (intro, old links), `player-id`
  (joining with "Player" chosen), `recovery-key` (sent to the join step). `narrator-access-management`,
  `character-sheet-creation` and `3d-dice`: none.
- `e2e/helpers.ts`: `createRoom`, `joinAsPlayer`, `joinWithId` walk the steps; `entered`, `closeKeyScreen`, `userIdOf`,
  `oldStyleMember` stay. Add a helper that opens the join step.
- Specs that use the home directly: `home`, `home-user-id` (nearly every test; `/r/ABCD2345` on a new device now asks
  the name first), `recovery-key` (first two tests), `player-id` (all but the "deleted character" setup),
  `character-sheet-creation` (Recent rooms). `narrator-access` and `dice3d` only through the helpers.
- New `e2e/home-steps.spec.ts` for the traps below. Unit: address to step, as a pure function. Integration: one test
  that `/start`, `/join` and `/new` answer with the app.

### Traps for step 4
1. **Same step twice in history.** Leaving a room, reloading in one, or pasting a link leaves two entries that both show
   the join step, so one Back would do nothing visible. Suggested: number the entries in `history.state`; when Back
   lands on the step already shown, take the on-screen "Back" action once more. On-screen "Back" is `history.back()`
   when an own entry is below, else it replaces the address with the step before.
2. **Back from a created room** lands on `/new`; item 18 wants the join step, so that entry becomes `/join`.
3. **Role switch** (01.06) reopens the room through `enterRoom`; it must replace the entry, or Back finds the room again.
4. **Pasted links.** Changing only the `#` part adds an entry with the key in it and fires `popstate` and `hashchange`.
   Today `#gm=` stays in the address bar and history. One function strips it, whichever event comes first.
5. **User ID field.** Keep the typed value, the value first shown and "came from a link" together. If only the shown value
   is refreshed after another tab changed the ID, the untouched old ID reads as another person's and makes a stray
   member (02.07).
6. **No saved name** is judged on the name in memory, trimmed: with blocked storage the saved name is always empty
   and the name step would never end; a name of only spaces is saved as typed.
7. **Late answers.** "Create room" must check that its own step is still shown, for success and for the error, which
   would otherwise appear on another step. A language change redraws the step but must keep the button disabled.
8. **Open questions** ("Forget this User ID", "Change my User ID") sit on the page body and today survive a step change
   or a Back out of the room.
9. **Pending edit.** Sending marks the device's copy as saved. Send it before `leave`, and only when the user leaves:
   after `leave`, or once the server has ended the access, it is refused and the edit would be lost.

### Checked, nothing to do
- After `destroy()` the socket does not reconnect and no late message can reopen the room.
- Unsent edits are saved on the device first, so even a closed tab loses nothing: they go with the next join.
- Page restored from the browser's back/forward cache: a step keeps its fields; a room reconnects by itself, as today.
- Two tabs: each has its own history and typed values; stored name, role, ID and Recent rooms are shared, as today.

### Risks
- **Leaving by accident**: a back swipe in a room now lands on the join step; before, it left the app. Coming back is
  one tap in Recent rooms.
- **Browser differences**: Chrome may skip entries added without a tap. Entries should be added on a tap; the one
  after "Create room" follows a network answer. Try it on a real Android phone and on iPhone Safari.
- **Browser history list**: a browser may still log the address of an opened `#gm=` link before the app cleans it. Not
  new; same accepted limit as in 01.02 (debt S3).
- **Data loss**: none; nothing stored changes. **Rollback**: redeploy the previous image; the new addresses then open
  the old home screen.
