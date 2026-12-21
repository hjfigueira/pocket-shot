# Plan: Simpler join and room menu

**Goal.** Fewer steps and fields between opening the app and playing: the join step drops "I am the" and hides the
User ID, Recent rooms appear on the first screen, the room menu groups account items, and a new player's sheet opens
straight away. Out of scope: the server (wire protocol unchanged), the create step, the "Your User ID" screen.

**Decisions.**

1. The join step has no role choice. `roleFor(code)` asks for the role this device had in that room last, else
   narrator when the code holds a saved narrator key (invite link), else player. Existing narrators re-enter as
   narrator through their User ID — the server already answers that way. (user)
2. The User ID field sits in `<details>` "I already have a User ID" ("Já tenho um ID de usuário"), below the room
   code, closed by default; `form.uidOpen` keeps the state between steps. An old recovery link opens it with the
   link's key (`main.ts`). An invalid typed ID opens it too. "Forget this User ID" is inside it. (user)
3. Recent rooms render on the name step and stay on the join step, so the leave-room flow keeps one-tap return.
   (user; default: stay on both)
4. The room menu groups "My User ID", "Change my User ID" and the role's `accountItems()` ("Leave and delete")
   under a "My account" ("Minha conta") section. The 3D dice toggle renders only when `view.rollsDice` — players
   only; the device setting is untouched. (user)
5. A player who joins without a sheet gets one sent at once (`PlayerView.sendFirstSheet`), shown straight away.
   Where the room did not find the character, the not-found card keeps its notice, "Use my previous ID" and
   "Create my character sheet". The server still makes no sheet on joining and refuses rolls without one.
   ADR 05.02; 05.01 superseded. (user)
6. The name step may scroll vertically on a small phone when it lists Recent rooms; nothing scrolls sideways. (default)

**Architecture.** As built, in build order:

- `client/src/i18n.ts`: `alreadyHaveId`, `myAccount` (PT + EN); `iAm`, `gmHint`/`playerHint` unchanged (create keeps
  the role choice); no `iAm` use left.
- `client/src/style.css`: `.uidbox` disclosure and `.menu-group` styles.
- `client/src/home/parts.ts`: `recentRooms()` and `bindRecentRooms()`, shared by the name and join steps.
- `client/src/home/form.ts`: `uidOpen` (default false).
- `client/src/main.ts`: old recovery link sets `form.uidOpen`.
- `client/src/home/name.ts`: Recent rooms below the error line; a tap enters with the entry's code, role and name.
- `client/src/home/join.ts`: no role choice; `roleFor(code)`; uid field, hint and forget button in the disclosure;
  invalid ID opens it.
- `client/src/room/view.ts`: `rollsDice?`, `accountItems?()`.
- `client/src/room/room.ts`: dice toggle for `rollsDice` views only; "My account" group for My User ID, Change my
  User ID, `accountItems()`.
- `client/src/room/player.ts`: `rollsDice = true`; `sendFirstSheet` on join without a sheet and without the
  not-found notice; `accountItems()` holds "Leave and delete".
- `.specs/adr/05.02-sheets-open-on-joining.md` (Accepted); 05.01 superseded in `.specs/ADR.index`.
- Features: `home-steps`, `home-user-id`, `character-sheet-creation`, `player-id`, `3d-dice`, `recovery-key`.
- Tests: e2e `helpers.ts`, `home-steps.spec.ts`, `home-user-id.spec.ts`, `character-sheet-creation.spec.ts`,
  `player-id.spec.ts`, `dice3d.spec.ts`, `recovery-key.spec.ts`. Server untouched.

**Risks.**

- Narrator links must still enter as narrator: role `gm` when the code has a saved key; a known User ID still wins
  (server). Covered by the e2e narrator-link scenarios.
- A stale saved narrator key with an unknown device ID fails with "This key is no longer valid" instead of offering
  "Player" — accepted; the invite link still works when fresh.
- Old tabs and previous builds keep working: the wire protocol is unchanged (ADR 02.08).
- The not-found flow keeps its button: covered by e2e `player-id.spec.ts`.