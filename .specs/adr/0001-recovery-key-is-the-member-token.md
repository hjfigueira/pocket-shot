# 0001. The recovery key is the member token

- Status: Accepted; superseded in part by 0005 (opening a recovery link replaces the key and moves the character to the new device)
- Date: 2026-12-19
- Feature: recovery-key

## Context
A member's identity in a room is a random token the server issues on first join. The device keeps it in
`localStorage`; the server keeps only its SHA-256 hash (`members.token_hash`). Losing the device or its data
means losing the character. People need a way back that survives a lost device, without accounts, e-mail or
passwords, and a way to cut off a key that leaked.

## Decision
- The recovery key **is** the member token (24 random bytes, base64url). Each member, player or narrator, has
  exactly one valid key at a time. There is no separate printed key.
- The printout is a QR code of `<origin>/r/<CODE>#k=<KEY>`. The key travels only in the URL fragment, so it
  never reaches the server in a request line, a path, a query string, a proxy log or a referrer. The client
  removes the fragment from the address bar as soon as it has read it, as it already does for `#gm=`.
- The server stores only the hash and finds members through the hash lookup. It sends a key only to the device
  that receives it (on join, on "New key") or to the narrator who issues it for a player.
- Replacing a key (by the member, or by a narrator for a player) invalidates the old one everywhere at once:
  printouts, other devices, shared links.
- A key a narrator issues for a player is shown to that narrator once and is never stored on the narrator's
  device or retrievable again.
- No room lock: anyone with the room code can still join as a new character.

## Consequences
- No new secret, no new table of keys, no migration of existing tokens: every device that joined before the
  feature already holds its recovery key, and the menu can show it.
- Anyone who holds the paper holds the character. That is the point, and the screen and printout say so.
- One key per member means "New key" on one device logs out the member's other devices; there is no
  per-device revocation.
- A member who loses both device and printout cannot come back as themselves; a player can be given a new
  key by a narrator, a narrator cannot (accepted in the refined prompt).

## Alternatives considered
- Separate printed key and device key: two secrets to rotate and explain, for little gain at a game table.
- Key in a query string or path (`/r/CODE/KEY`): it would reach the server and any proxy logs.
- Accounts with e-mail or passwords: out of scope and against "no login".
- Storing keys encrypted so they can be shown again: the server would hold usable secrets; a hash is enough.
