# Home screen in steps: join or create

**Status (2026-12-20): on hold** until `player-id` (.specs/prompts/player-id.md) is through steps 1 and 2.
Its own Decisions stand; `player-id` (final for its Q1–Q13 on 2026-12-20) changes these items, to be rewritten
against the `player-id` ADRs before step 2 of this feature:
- Scope "Out": the join/recover/new-character logic and ADRs 02.01–02.05 no longer keep their substance;
  `player-id` replaces them, and `home-steps` builds on the result.
- Item 5: the User ID field holds the device's one ID (not one per code and role); an unknown ID joins and then
  creates a sheet, so the "new character" and "recover" paths become one join; the "Join as a new character?"
  question goes; the "ID of the other role switches I am" rule depends on `player-id` Q14.
- Item 6: a creator who picks "Player" cannot also be narrator of that room with the same ID (`player-id` Q2, Q14).
- Item 7: unchanged, but Recent rooms are empty on a new device after recovery (`player-id` Q4); whether rows keep
  their own ID depends on `player-id` Q16.
- Item 10: `/r/CODE` fills the device's ID; an old `#k=KEY` link moves that room to the device's ID.
- Item 11: the notices change: "key no longer valid" and the failed-recovery case mostly go; new ones are "access
  removed", "ID changed on another device" and `player-id` Q15.

## Goal
Today the home screen shows everything at once: name, "I am" role, "Create room", "or", room code, User ID,
"Join", the round buttons and "Recent rooms". New players and narrators do not know which parts concern them.
Split it into steps: a first screen that asks one question, "Join a room" or "Create a room", and then a screen
with only what that choice needs. Joining shows the rooms this device already joined plus the room code and User
ID fields; creating shows the options for a new room. Nothing about rooms, keys or recovery changes; only where
things are on the home screen and how the user moves between them.

## Scope
- In: `client/src/home.ts` (split into steps), the step navigation (on-screen Back and browser/Android Back),
  `client/src/main.ts` (which step a link or a return from a room opens), new PT/EN texts in `i18n.ts`, home
  styles in `style.css`, the e2e helpers and home specs, the `.feature` files that describe the home screen.
- Out: new room options (room name, settings; there are none today, see Q8); any server, protocol or storage
  change; the join/recover/new-character logic (`joinPlan`, `recover`, ADRs 02.01–02.05 keep their substance);
  the room screen; the key screen.

## Behaviour
Items marked (Qn) follow the recommendation of an open question and change if the user answers otherwise.

1. Opening `/` shows the **choice step**: the brand header with the language switch, any notice, and two large
   buttons, "Join a room" and "Create a room", each with a one-line hint (Q2, Q3). Nothing else asks for input.
2. The round "Show app QR" and "Install app" buttons appear on the choice step, below the two buttons, and not
   on the other steps (Q2).
3. "Join a room" opens the **join step**: a "Back" button, the title "Join a room", "Recent rooms" (when the device
   has any), then name, "I am", room code, User ID with its hint, and "Join" directly below the User ID hint (Q1, Q4).
4. "Create a room" opens the **create step**: a "Back" button, the title "Create a room", name, "I am" and
   "Create room" (Q1, Q8). It has no room code or User ID field.
5. The join step keeps today's rules unchanged: the User ID field is filled per valid code and role, a typed value
   is kept, the three Join paths (return, new character with the "Join as a new character?" question, recover),
   name required only for a new character, an ID of the other role switches "I am" (ADR 02.05,
   `home-user-id.feature`).
6. The create step keeps today's rules: name required; the device keeps the narrator key of the room it created
   whatever role is chosen; the room opens with the chosen role.
7. Recent rooms: each row shows code, character name and role, and a ✕ to forget it. Tapping a row enters that
   room directly, as today. The User ID is not shown in the list (Q4).
8. "Back" on the join or create step returns to the choice step. Browser Back and the Android back gesture do the
   same; from the choice step they leave the app as today (Q5).
9. Name and role typed on one step are kept when switching to the other step and on the next visit (the profile,
   as today).
10. A room link `/r/CODE` opens the join step with the code filled (and the User ID this device holds for it).
    A narrator link `/r/CODE#gm=KEY` does the same and selects "Narrator". An old recovery link `/r/CODE#k=KEY`
    opens the join step with the code and that key in the User ID field. The fragment is removed from the address
    bar as today (Q6).
11. Coming back from a room (Leave, removed, room deleted, key no longer valid, a recovery error) opens the join
    step with the notice at its top; "Join as a new character" and a failed recovery keep the code (and typed ID)
    filled as today (Q6).
12. A plain open of `/` always starts on the choice step, also for devices with recent rooms (Q7).
13. Errors ("Type your name to continue.", bad code, invalid User ID, create failed) appear in the step that caused
    them, under its main button, announced to screen readers (`role="alert"`). An error is cleared when the user
    changes step (Q9).
14. Each step change moves keyboard focus to the step's title, so screen readers announce the new step. The two
    choice buttons and Back are real `<button>`s with visible labels; the choice buttons are at least 48 px tall.
15. Every step fits a phone 360 px wide without sideways scrolling; on the choice step both buttons are visible
    without scrolling on a 360×640 screen.
16. All new texts exist in Portuguese and English; switching language keeps the current step and what was typed.

## Constraints
- Plain code (AGENTS.md): no router library, no framework; one render function per step is enough.
- No new data stored; the profile (`name`, `role`) and `rooms` stay as they are. A deep link never leaves a key in
  the address bar or in history (ADR 01.05, debt S3).
- If steps get their own URLs (Q5 option A), the server's SPA fallback already serves `index.html` for unknown
  paths, so no server change; the service worker is network-first for the shell and needs none either.
- The User ID stays visible only in its field on the join step (ADR 02.05 accepted risk); the steps must not show
  it anywhere else.
- Overlap with work in progress: `client/src/i18n.ts` and `client/src/style.css` carry someone else's uncommitted
  changes (3D dice texts and styles). This feature must add home texts and styles to the same files; the two
  changes should be committed separately (commit the dice work first, or stage by hunk). `home.ts` and `main.ts`
  are clean. `room/room.ts` only passes a `HomeNotice` back and should not need changes.
- Tests that change: `e2e/helpers.ts` (`createRoom`, join helpers and the typed-ID helper must first press
  "Create a room" / "Join a room"), `e2e/home.spec.ts` (the language test looks for "Criar sala"),
  `e2e/home-user-id.spec.ts`. `getByRole('button', { name: 'Join' })` also matches "Join a room" unless exact.

## Decisions
- 2026-12-20: Feature name `home-steps`. The first screen asks "Join a room" or "Create a room" (user request).
- 2026-12-20: The join step shows the rooms already joined plus the code and User ID fields; the create step shows
  the options to create a room (user request).
- 2026-12-20: Q1 A: both steps show name and "I am" (user).
- 2026-12-20: Q4 A: the join step shows "Recent rooms" (code, character name, role; never the User ID) and, below
  it, the room code and User ID fields. Tapping a recent room enters it directly (user).
- 2026-12-20: Q5 A (not the recommended B): the steps have their own addresses, `/join` and `/new`, pushed to
  history; browser and Android Back work and a reload keeps the step; `main.ts` gains the two routes (user).
- 2026-12-20: Q7 A: opening `/` always shows the choice step, also for devices with recent rooms (user).
- 2026-12-20: Accepted as recommended (user): Q2 A (choice step: brand and language switch, notice, "Join a room"
  then "Create a room" as two full-width stacked buttons with a hint each, round QR/install buttons below, only on
  the choice step); Q3 texts ("Join a room" / "Entrar numa sala", hint "With a room code, or back to a room you
  played" / "Com o código da sala, ou de volta a uma sala onde já jogou"; "Create a room" / "Criar uma sala", hint
  "Start a new game and invite others" / "Comece um jogo novo e convide os outros"; "Back" / "Voltar"; step buttons
  stay "Join" / "Entrar" and "Create room" / "Criar sala"); Q6 (`/r/CODE`, `#gm=` and old `#k=` links and every
  return from a room open the join step, filled in, with the notice); Q8 (no new room options in this feature);
  Q9 (errors under the step's main button, cleared on step change); Q10 (amend ADR 02.05 wording only, one small
  ADR for step navigation, feature files as listed in the former Q10).

## Open questions
None for this feature's own choices. On hold: the join step's User ID behaviour waits for `player-id`.
