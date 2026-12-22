# Plan: First access and return

**Goal.** A new player joins from a link on one screen. A returning player gets back in with one tap. Someone on a new
device gets back with only their User ID and the room code. Out of scope: the "Your User ID" screen, the default role on
create, links that enter by themselves, where "Leave room" goes, the server.

**Decisions.**

1. A room link opens "Join room CODE": the name field and "Join". The code is in the title, not in a field. (user)
2. The join and create steps have the name field themselves, filled in when known. So no address asks the name first any
   more, and the `nameAskedAt` rule in `main.ts` goes away (ADR 06.02). (default)
3. When this device already plays in the link's room, the step shows "You play as Ana" instead of the name field,
   because a return never renames. (default)
4. With Recent rooms, `/` shows "Hello, Ana", a main button "Back to CODE" for the last room with its ✕, the other
   recent rooms, "Another room" (to the choice step) and "Change name". Without them it stays the name step. (user)
5. "Change name" shows the name field with the hint "Used in the next rooms you join." and saves with "Continue". (default)
6. A new step `/return`, "I play on another device", asks only the User ID and the room code, both required. It is offered on the name
   step while the device has no User ID, and on the join step always. (user; join step: default)
7. The User ID field, its hint, "Forget this User ID" and old `#k=` links move there from the join step. (default)
8. The server needs a name, so without a saved one `/return` sends "Player". When the character is found, its name
   becomes the device's name. When it is not, today's "not found" notice shows. (default)

**Architecture.** Client only, in build order:

- `client/src/address.ts`: step `return` at `/return`; an old `#k=` link stands for it.
- `client/src/i18n.ts`: the new texts in PT and EN; drop `alreadyHaveId`.
- `client/src/home/form.ts`: drop `uidOpen`.
- `client/src/home/parts.ts`: `nameField()` replaces `nameLine()`; `recentRooms()` can skip the first room.
- `client/src/home/return.ts` (new): the User ID part of `join.ts`, moved.
- `client/src/home/join.ts`, `create.ts`: the name field; the code in the title for a link.
- `client/src/home/hello.ts` (new): the returning screen; `name.ts` picks it when there are Recent rooms.
- `client/src/main.ts`: remove `nameAskedAt`. "Back" on `/return` goes to the step it was opened from.
- `client/src/room/room.ts`: on 'joined' with a found character and no saved name, save the room's name.
- `README.md`, `.feature` files: remove the scenarios this plan replaces from `home-steps`, `home-user-id` and
  `account-recovery`.

Data and messages do not change, so a rollback is safe.

**Risks.**

- Browser Back is the fragile part: removing `nameAskedAt` must not bring back a Back that does nothing. The existing
  Back tests stay and must pass.
- Most UI tests start on these screens: change `e2e/helpers.ts` first.
