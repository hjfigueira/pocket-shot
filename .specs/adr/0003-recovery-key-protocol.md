# 0003. Protocol messages for recovery and access management

- Status: Accepted; superseded in part by 0006 (narrators cannot remove the room's creator); extended by 0005 (`join.recover`)
- Date: 2026-12-19
- Feature: recovery-key

## Context
`join` carries `code`, `role`, `name` and an optional `token`, and a token only works for its own role. A
recovery link carries only the room code and the key, yet the client must know the role before it opens the
room (the room screen is built per role) and before it asks "switch from Bruno to Ana?". Narrators need new
actions on player keys and access details that players must never receive. Clients already open in a tab, and
pages served by the service worker, may run the previous build for a while.

## Decision
New and changed messages in `shared/protocol.ts`:

- Client `{ t: 'identify'; code; token }` → server `{ t: 'identity'; code; role; name }`. It looks the key up
  without joining, so the client learns role and the name on the server, asks about switching if needed, and
  then sends an ordinary `join` with that role, name and token. `join` keeps its shape, and "recovery uses the
  name on the server" needs no server special case. `identify` counts against the per-IP join limiter, and a
  miss counts as a failed join.
- New error code `key_invalid`: sent for any token that is unknown, replaced, revoked, of a deleted character
  or of the other role, on `identify` or `join`. The same code, followed by closing the socket, tells a
  connected device its key was replaced or revoked. Each one counts as a failed join for that IP.
- Client `{ t: 'renewKey' }` (any member, own key) → server `{ t: 'newKey'; memberId; token }` to that
  connection only; every other connection of the member gets `key_invalid` and is closed.
- Client `{ t: 'issueKey'; memberId }` (narrator, player targets only) → server `{ t: 'newKey'; memberId;
  token }` to that narrator connection only; the player's connections get `key_invalid` and are closed.
- Client `{ t: 'revokeKey'; memberId }` (narrator, player targets only): the player's connections get
  `key_invalid` and are closed; the character stays.
- `kick` keeps its wire name; the UI calls it "Delete character" for players and "Remove narrator" for
  narrators. A narrator may now `kick` another narrator (never themselves), so abandoned narrator entries can be
  cleared and the narrator limit cannot get stuck. The deleted member's devices still get `kicked`.
- Server `{ t: 'access'; members: Record<memberId, { keyCreatedAt; lastSeenAt; devices; revoked }> }`, player
  characters only, sent only to narrator connections: after each narrator joins, and whenever presence or a
  key changes.
- The server checks role and room on every narrator action. Concurrent actions are applied in arrival order
  (one Node thread, synchronous SQLite): the last "New key" wins.

## Consequences
- Old clients keep working with their saved tokens. They ignore `identity`, `newKey` and `access`. An old client
  that gets `key_invalid` shows the generic error toast and stays on an empty room screen until reloaded; the
  network-first page shell brings the new build on reload.
- An old narrator client still deletes players with `kick`.
- A recovery takes one extra round trip (`identify` before `join`).
- A lost `newKey` reply (connection drops right after the server replaced the key) locks that device out; a
  narrator can issue a player a new key, a narrator has no way back. Rare, accepted.

## Alternatives considered
- `join` without a role, derived from the key: the client could not ask about switching before joining, and the
  narrator would briefly see the character come online.
- A new `kicked`-like message for revoke: `key_invalid` already means exactly "this key no longer works".
- Renaming `kick` to `deleteMember` on the wire: breaks open old narrator tabs for no behavioural gain.
- Access details inside `presence`: `presence` goes to players too; a separate narrator-only message keeps
  the privacy rule in one place.

## Addendum (2026-12-19, step 4)
Optional fields added; old clients ignore them:
- `identity` carries `memberId`, so a device holding an old key of the same character is not asked to switch.
- `joined` and `newKey` carry `keyCreatedAt`; the key screen and printout show the key's creation date.
