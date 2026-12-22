# Plan: One home screen, and roles changed by narrators

**Goal.** One screen before a room: who I am on top, then two boxes, "Create a room" and "Join a room". Narrators can
change a member's role. Out of scope: the "Your User ID" screen after the first join.

**Decisions.**

1. Top: the name field, and the User ID in one closed line ("User ID c33ef4bd…"). The device makes the ID when the app
   first opens. Opening the line shows the whole ID in an editable field, "Copy" and "Forget this User ID". (user)
2. Two square boxes, both closed at first. A tap opens one below the boxes and closes the other. (user)
3. "Join a room": room code with "Join", then the recent rooms, one tap each with ✕. (user)
4. "Create a room": "Narrator" or "Player", then "Create room". Narrator is preselected. (user; preselection: default)
5. The first role in a room stays until a narrator changes it. (user)
6. A narrator can change the role of anyone else, after a confirmation; never their own, so a room keeps a narrator. The
   room's creator is protected, as in ADR 04.02. (default)
7. A player made narrator keeps the sheet, out of sight, and gets it back when made a player again. (default)
8. A room created by a player has no narrator. Until one joins, its creator has "Invite the narrator" in the room menu,
   which shares the narrator link. (default)
9. Creating, and joining by code, need a name. A recent room or another typed ID does not: the character has one. (default)
10. Another typed ID becomes the device's only when a room finds its character (ADR 02.07). Until then "Create room"
    refuses and says why. (default)
11. A room link shows the same top and "Join room CODE" instead of the boxes, with "Other options". (default)
12. Leaving a room, Back, and old step addresses lead to this screen. (default)

**Architecture.** Part of it is already in `client/src/home/`. In this order:

- `shared/protocol.ts`: client message `setRole { memberId, role }`. No new server message.
- `server/src/store.ts`: `setRole`. `server/src/hub.ts`: check narrator, same room, not self, not the creator, free
  place, rate limit; change it; a demotion also replaces the narrator key; close the member's connections. They
  reconnect in the new role, which the client already follows.
- `client/src/room/narrator.ts`: "Make narrator" / "Make player" on the member card. `player.ts`: "Invite the narrator".
- `client/src/store.ts`: a role change must not leave two recent entries for one room.
- `client/src/home/`: `identity.ts` (closed line), `create.ts` and `joinbox.ts` replace `newaccess.ts` and
  `returning.ts`; `index.ts` draws the boxes.
- `client/src/address.ts`, `main.ts`: only `/` and `/r/CODE`; the step rules go away.
- `i18n.ts`, `style.css`, `README.md`; `home.feature` replaces `home-steps` and `first-access-and-return`.
- Tests: `test/unit/address.test.ts`, `e2e/helpers.ts`, `e2e/home.spec.ts`; integration tests for `setRole`.

No database change, so a rollback is safe.

**Risks.**

- `setRole` gives power: test every refusal on the server, not only hidden buttons.
- A sheet edit sent just before a promotion must not be lost.
