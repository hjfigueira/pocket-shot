# 0006. The room's creator is recorded and cannot be removed by other narrators

- Status: Accepted
- Date: 2026-12-19
- Feature: recovery-key
- Supersedes in part: 0003 ("a narrator may now `kick` another narrator": not the creator)

## Context
ADR 0003 lets any narrator remove any other narrator (never themselves), so abandoned entries cannot fill the
narrator limit. The step 6 review showed that this, plus "Narrator invite" (which replaces the narrator key),
lets one hostile narrator remove everyone else and keep the only narrator key, taking the room for good. The
user decided on 2026-12-19 that the room's creator cannot be removed by other narrators; the creator can still
remove others.

The server does not record who created a room. `POST /api/rooms` returns the code and the narrator key to the
creator's device; the creator then joins with that key, as narrator or as player. Narrator links come only from
`gmInvite`, which needs a narrator and replaces the key. So the first narrator member a room ever gets can only
have joined with the key `POST /api/rooms` returned, which only the creator's device received.

## Decision
- Add `rooms.creator_member_id TEXT`, nullable, **without** a foreign key, through `migrate()`.
  - `NULL`: no narrator has joined this room yet; the next new narrator becomes the creator.
  - Set: the member id of the creator. It stays set when that member is gone, so the role is never handed on.
- In `join`, when a new narrator member is created (`addMember` with role `gm`), the server runs
  `UPDATE rooms SET creator_member_id = ? WHERE code = ? AND creator_member_id IS NULL`. Only the first narrator
  ever matches.
- `kick`: if the target is the room's creator and the sender is someone else, the server answers `forbidden`
  and changes nothing. The creator can remove any other narrator or player. Nobody can remove themselves with
  `kick` (unchanged).
- `Member` gets an optional `creator?: true`, sent in `joined.members` and `presence`, so narrator clients hide
  "Remove narrator" for the creator. Old clients ignore it and get the generic "forbidden" toast if they try.
- Migration for existing rooms: set `creator_member_id` to the oldest narrator by `created_at` in that room;
  rooms with no narrator stay `NULL`. Before this feature narrators could not remove narrators, so the oldest
  narrator still in the room is the one who joined first, i.e. the creator.
- Recovering with a key (ADR 0005) keeps the same member id, so the creator keeps the protection after moving
  to a new device.
- A creator who loses both device and printout comes back as a new narrator through a narrator link. The new
  entry is **not** the creator; the protection does not move, because nothing proves it is the same person.

## Consequences
- A hostile narrator can no longer take the room for good: the creator stays and can remove them. Because they
  may have kept a narrator key they made themselves, the creator should press "Narrator invite" afterwards so
  that key stops working (see Questions in the prompt's amendment).
- The creator's lost entry can never be removed by anyone: it holds one narrator slot (4 by default) until the
  room expires for inactivity. The key screen and printout already tell people to keep the key.
- The protection is only as good as "the first narrator is the creator". Whoever else uses the creator's device
  first to join as narrator becomes the creator.
- Still possible while the creator is away: a hostile narrator can delete player characters and remove other
  narrators. The protection keeps the room recoverable, not undamaged.
- The migration is one `ADD COLUMN` and one `UPDATE`; no rebuild. Rolling back is safe: an older build ignores
  the column (and allows removing the creator again).

## Alternatives considered
- `members.is_creator`: dies with the member row, so after the creator's entry is gone the next new narrator
  could not be told apart from "no narrator yet" without a second marker.
- `creator_member_id` with `REFERENCES members(id) ON DELETE SET NULL`: a rooms/members foreign-key cycle, and
  `NULL` after deletion would make the next narrator the creator.
- A separate creator secret returned by `POST /api/rooms`: a second secret to keep and explain, for the same
  result as "first narrator".
- Mark no creator for existing rooms: leaves every existing room open to the takeover the user rejected.
- Hand the protection to the next narrator, or to the creator's new entry: no proof of identity; it would hand
  the room to whoever joins next.
- Let anyone remove a creator offline for N days: frees the slot, but brings the takeover back on a timer.

## Addendum (2026-12-19, accepted with)
- Removing a narrator also replaces the room's narrator invite key, so narrator links made before the removal
  stop working.
- A lost creator entry can never be removed and keeps a narrator slot until the room expires. Accepted.
