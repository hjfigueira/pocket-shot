import type { Sheet } from './sheet.js';
import type { RollFaces, RollResult } from './dice.js';

export type Role = 'player' | 'gm';

/** `creator` marks the narrator who created the room; other narrators cannot remove them. */
export interface Member {
  id: string;
  name: string;
  role: Role;
  online: boolean;
  creator?: true;
}
export interface RollEntry {
  id: number;
  memberId: string;
  name: string;
  result: RollResult;
  at: number;
}

/** Messages sent by the client. */
export type ClientMsg =
  | {
      t: 'join';
      code: string;
      role: Role;
      name: string;
      /** The device's User ID (ADR 01.06). Sent by the current client only: an unknown one joins as new (01.07). */
      userId?: string;
      /** A saved per-room key (or one from the previous build): an unknown one fails with key_invalid (02.08). */
      token?: string;
      /** With `token`: the device's User ID, which takes over that membership unless it is already in the room (01.08). */
      adopt?: string;
      /** Narrator key, needed to join as a new narrator. */ gmKey?: string;
    }
  | { t: 'sheet'; sheet: Sheet }
  /** `faces` are the 3D dice as they landed on the device (ADR 07.01); without them the server rolls. */
  | { t: 'roll'; attrs: [number, number]; faces?: RollFaces }
  | { t: 'leave'; deleteSheet: boolean }
  | { t: 'kick'; memberId: string }
  | { t: 'rename'; name: string }
  /** Narrator asks for a fresh narrator invite key (replaces the previous one). */
  | { t: 'gmInvite' }
  /** Replaces the sender's User ID in every room it is in; every other connection using the old one is closed (03.07). */
  | { t: 'changeId' }
  /** Narrator locks a player character's User ID out of this room; the character and sheet stay (03.08). */
  | { t: 'revokeKey'; memberId: string }
  /** Narrator lets a revoked player character's User ID back in (03.08). */
  | { t: 'restoreKey'; memberId: string }
  /** Narrator changes another member's role; the member's connections are closed and come back in it (03.10). */
  | { t: 'setRole'; memberId: string; role: Role }
  /** Previous build only, remove next release (02.08): asks who a key belongs to, without joining. */
  | { t: 'identify'; code: string; token: string }
  /** Previous build only, remove next release (02.08): handled as changeId. */
  | { t: 'renewKey' }
  /** Previous build only, remove next release (02.08): always refused with forbidden. */
  | { t: 'issueKey'; memberId: string }
  | { t: 'ping' };

/** Messages sent by the server. */
export type ServerMsg =
  | {
      t: 'joined';
      code: string;
      you: Member;
      /** The key this connection joined with, in the form the server hashed (the device's ID once moved). */
      token: string;
      /** True when this join made the membership (an ID the room did not know). */
      created: boolean;
      keyCreatedAt: number;
      members: Member[];
      sheets: Record<string, Sheet>;
      rolls: RollEntry[];
    }
  | { t: 'presence'; members: Member[] }
  | { t: 'sheet'; memberId: string; sheet: Sheet }
  | { t: 'sheetRemoved'; memberId: string }
  | { t: 'roll'; roll: RollEntry }
  | { t: 'kicked' }
  | { t: 'left' }
  | { t: 'error'; code: ErrorCode }
  | { t: 'gmInvite'; key: string }
  | { t: 'identity'; code: string; role: Role; memberId: string; name: string }
  /** The sender's new User ID after its own changeId (or renewKey), sent only to the connection that asked. */
  | { t: 'newKey'; memberId: string; token: string; keyCreatedAt: number }
  /** Narrators only: access and presence details of each player character, keyed by member id. */
  | { t: 'access'; members: Record<string, AccessInfo> }
  | { t: 'pong' };

/**
 * `connections` counts open connections (two tabs on one phone are two). `joinedAt` is what narrators see (03.09);
 * `keyCreatedAt` is kept for tabs of the previous build (02.08).
 */
export interface AccessInfo {
  joinedAt: number;
  keyCreatedAt: number;
  lastSeenAt: number;
  connections: number;
  revoked: boolean;
}

export type ErrorCode =
  | 'room_not_found'
  | 'room_full'
  | 'bad_request'
  | 'not_joined'
  | 'forbidden'
  | 'rate_limited'
  | 'narrator_key'
  | 'key_invalid'
  /** The User ID's membership in this room was revoked by a narrator (03.08). */
  | 'access_revoked'
  /** The User ID this connection used was changed by its owner on another connection (03.07). */
  | 'id_changed';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** New rooms get 8 characters (32^8 codes); rooms created before that keep their 6. */
export const ROOM_CODE_LENGTH = 8;
const LEGACY_ROOM_CODE_LENGTH = 6;
export const isRoomCode = (s: string) =>
  (s.length === ROOM_CODE_LENGTH || s.length === LEGACY_ROOM_CODE_LENGTH) && /^[A-Z0-9]+$/.test(s);
export const normalizeCode = (s: string) =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOWER_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEX32 = /^[0-9a-f]{32}$/i;
/** Keys made before User IDs were UUIDs: 24 random bytes in base64url. */
const LEGACY_KEY = /^[A-Za-z0-9_-]{32}$/;

/**
 * The form of a key the server hashes: a UUID in lower case. Older base64url keys are case-sensitive, so anything that
 * is not a hyphenated UUID is left as it is (ADR 01.04).
 */
export const canonicalKey = (s: string) => (UUID.test(s) ? s.toLowerCase() : s);

/** True only for a User ID in its canonical form, a lowercase hyphenated UUID: the only form a new membership takes (01.06). */
export const isUserId = (s: unknown): s is string => typeof s === 'string' && LOWER_UUID.test(s);

/**
 * A User ID as the user typed it, in its canonical form, or null when it cannot be one: surrounding spaces and capitals
 * are fine, and so is a UUID without hyphens; an older 32-character key is taken as it is.
 */
export function parseUserId(input: string): string | null {
  const s = input.trim();
  if (UUID.test(s)) return s.toLowerCase();
  if (HEX32.test(s)) {
    const h = s.toLowerCase();
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  return LEGACY_KEY.test(s) ? s : null;
}
