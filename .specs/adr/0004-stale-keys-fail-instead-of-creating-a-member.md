# 0004. A stale key fails instead of silently creating a new member

- Status: Accepted
- Date: 2026-12-19
- Feature: recovery-key

## Context
Today, when `join` carries a token the server does not know (or of the other role), the server ignores it and
creates a new member. With recovery keys that hides real problems: a revoked player would quietly get a fresh
character, a mistyped or replaced key would look like it worked, and a room could fill with stray characters.

## Decision
- A `join` or `identify` with a token that matches no valid member of that role in that room gets the error
  `key_invalid`. No member is created.
- The client then forgets that key (only if the stored key is still the one it sent, so a newer key saved by
  another tab is kept) and shows "This key is no longer valid." with a "Join as a new character" button. That
  button sends `join` without a token, which creates a member as today, subject to the room limits and, for
  narrators, the narrator key.
- A `join` without a token behaves exactly as today.
- Every `key_invalid` counts as a failed join for the per-IP limiter.

## Consequences
- After a database reset the rooms are usually gone too, so returning devices see "Room not found" (that check comes first). Only when the room exists but the key does not do they see this message and must press the button.
- A player token sent with role `gm` now gets `key_invalid` instead of `narrator_key`; the test
  "a player's token cannot be turned into a narrator" changes its expected code.
- Old clients that hold a stale token get `key_invalid`, which they show as a generic error until reloaded.

## Alternatives considered
- Keep silently creating a member: hides revocation and replacement; rejected by the user on 2026-12-19.
- Silently create for saved keys but fail for scanned ones: two behaviours for the same key; rejected.
