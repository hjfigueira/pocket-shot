# 0002. Key revocation and key age live on the members row

- Status: Accepted
- Date: 2026-12-19
- Feature: recovery-key

## Context
"Revoke access" must leave a player character and its sheet in the room with no valid key. Narrators must see
when the key was created. `members.token_hash` is `NOT NULL` and has a unique index on
`(room_code, token_hash)`. SQLite cannot drop `NOT NULL` with `ALTER TABLE`; it needs a table rebuild, and
`sheets` references `members(id) ON DELETE CASCADE`, so a careless rebuild deletes every sheet. Migrations here
are additive steps in `migrate()` in `server/src/db.ts`.

## Decision
- Add two nullable columns to `members` through `migrate()`:
  - `key_created_at INTEGER`: when the current key was issued. The migration fills existing rows with
    `created_at`, which is correct because tokens were never replaced before this feature. Reads use
    `COALESCE(key_created_at, created_at)` so rows written by an older build (after a rollback) still show a time.
  - `revoked_at INTEGER`: set when a narrator revokes access, `NULL` while the key is valid.
- Revoking sets `revoked_at` **and** overwrites `token_hash` with the hash of fresh random bytes that are thrown
  away. The lookup by token also requires `revoked_at IS NULL`. Either guard alone locks the key out.
- Issuing a new key (by the member or a narrator) writes the new hash, sets `key_created_at` to now and clears
  `revoked_at`.
- "Last used" is `members.last_seen_at`, which already exists. "Devices online" is counted from live
  connections in the hub and never stored.
- Deleting a character stays `DELETE FROM members`, which cascades to the sheet. Roll history keeps the name,
  as `rolls` already stores it and has no foreign key to members.

## Consequences
- The migration is two `ALTER TABLE ... ADD COLUMN` and one `UPDATE`; no table rebuild, no foreign-key risk.
- Rolling back to the previous build is safe: it ignores the new columns, and revoked members stay locked out
  because their stored hash matches no key.
- A revoked character still counts against the room's player limit, since it still exists.
- `last_seen_at` is also written when a device disconnects, so "last used" really means "last online".

## Alternatives considered
- Make `token_hash` nullable (`NULL` = no access): needs a full table rebuild with foreign keys switched off.
- A separate `member_keys` table: a join on every lookup and a data copy, for a strict one-to-one relation.
- Only the overwritten hash, no `revoked_at`: works, but narrators could not tell "no access" from "has a key".
