# 0005. Recovery links are single-use: opening one moves the character to the new device

- Status: Accepted
- Date: 2026-12-19
- Feature: recovery-key
- Supersedes in part: 0001 (a scanned key no longer keeps working on the device that scanned it and on the others)

## Context
ADR 0001 made the printed key the same token the device keeps, so scanning a printout adds one more device that
uses that key, and the paper, the old device and the new device all keep working. The step 6 security review
showed what that allows (S2, S3): someone who hands over or swaps a printout, or finds the link in a browser or
scanner history, keeps a working key and can read and act as the character while its owner plays. The user
decided on 2026-12-19 that opening a recovery link must use it up: the new device gets a fresh key, and every
earlier holder of the character's key is cut off. A key a narrator issues for a player (ADR 0003, `issueKey`)
is handed over as the same kind of link, so it is single-use too.

The server cannot tell a scanned key from a saved one: both are the same token. Only the client knows that the
token came from a `/r/CODE#k=KEY` link. So the client has to say so.

## Decision
- `join` gains an optional flag: `{ t: 'join'; ...; token; recover?: true }`. The client sets it only on the
  first `join` after opening a recovery link, and only when the device did not already hold exactly that key for
  that room and role. Reconnects, returning to a saved room and every later `join` send the token without the flag.
- On a `join` with a valid token and `recover: true` the server, in this order:
  1. checks the token and role as for any token join (ADR 0004); a miss is `key_invalid` and changes nothing;
  2. replaces the member's key (`replaceKey`, as for "New key": new hash, `key_created_at` = now, `revoked_at`
     cleared);
  3. sends `key_invalid` to every other connection of that member and closes it (`dropMember`), exactly as
     `renewKey` does;
  4. attaches the new connection and sends `joined` with the **new** token and its `keyCreatedAt`.
  Room limits are skipped as for any recovery (requirement 13). Narrators get `access` and everyone `presence`
  as usual.
- A `join` with a valid token and no flag works exactly as today: the key is kept. So the device that recovered
  keeps working with its new key across reconnects, and multiple tabs on one device keep sharing one key.
- `identify` stays read-only (ADR 0003): nothing changes until the device actually joins. "Cancel" in the switch
  dialog therefore never spends a key.
- The client saves the token from `joined` at once (it already does) and, after a `join` sent with `recover`,
  opens the "Your recovery key" screen with the ordinary "Don't share this QR code..." warning, so the new key
  can be printed. The old printout no longer works.
- If the device already holds that exact key for that room and role (for example, scanning your own printout
  on the device that made it, or a second tab), the client sends no flag: nothing moves, nothing is replaced.
- The old devices see `key_invalid`, i.e. "This key is no longer valid." with "Join as a new character" (the
  neutral text decided in step 1). No new error code.
- Narrator-issued keys: when the player opens the link, the key the narrator saw is replaced, so the narrator no
  longer holds a working key for that player. The narrator's issued-key screen, if still open, now shows a dead
  key.
- Narrators' own recovery links follow the same rule (role `gm`).

## Consequences
- After a recovery a character is on exactly one device. "One key works on several devices" (requirement 7,
  `account-recovery.feature` "The same key works on several devices") no longer holds for devices; tabs on one
  device still share it.
- A printout, a link left in browser or scanner history, or a QR someone else kept stops working the moment the
  owner uses it, and using a stolen one cuts the owner off visibly (they see "no longer valid"), which tells them
  to act. This closes S2 and shortens S3.
- Every recovery means printing again. The key screen after recovery says so; the old paper is waste.
- Single-use is enforced by honest clients, not by the server: a hand-written client that holds the token can
  join without the flag and keep the key working. That is no worse than before, and it cannot revive a key that
  was already used.
- A lost `joined` reply after the server replaced the key leaves the new device with the old, now dead key, and
  the printout is dead too. Players can get a new key from a narrator; narrators have no way back (same class of
  risk as the lost `newKey` reply accepted in ADR 0003, but it also costs the printout).
- Old clients never send the flag. They predate recovery links, so nothing changes for them.
- The "the same character with an older key is not someone else" rule in `recover.ts` stays; after the join the
  device holds the new key.

## Alternatives considered
- Rotate the key on `identify`: a "Cancel" in the switch dialog, or a page closed before joining, would spend
  the key and lock everyone out.
- Rotate on every token `join`: every reconnect and every second tab would log out the others; lost replies
  would become common.
- A separate `recover` message: duplicates all of `join` (limits, sheets, presence) for one extra step.
- Separate printed key and device key (two hashes per member), so the server can enforce single-use: two
  secrets to rotate and explain; ruled out in step 1 ("more than one key per member").
- Keep the old key valid until the new device confirms it saved the new one (a pending hash column and an ack
  message): removes the lost-reply risk, at the cost of a column, a message and a window where two keys work.
  Not taken now; can be added later without changing this decision.

## Addendum (2026-12-19, second security review, S7)
The room's creator is the one exception: a recovery with the creator's key is an ordinary join. The key is not
replaced, other devices stay, and the printout keeps working. Otherwise a copied creator key would take the room
for good, since narrators cannot be given a new key and the creator cannot be removed. The creator cuts off a
copy with "New key".
