import type { Sheet } from './sheet.js';
import type { RollResult } from './dice.js';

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
      token?: string;
      sheet?: Sheet;
      /** Narrator key, needed to join as a new narrator. */ gmKey?: string;
      /** Only on the first join after typing a User ID this device did not hold: the key is replaced and the member's other connections are cut off. */ recover?: true;
    }
  | { t: 'sheet'; sheet: Sheet }
  | { t: 'roll'; attrs: [number, number] }
  | { t: 'leave'; deleteSheet: boolean }
  | { t: 'kick'; memberId: string }
  | { t: 'rename'; name: string }
  /** Narrator asks for a fresh narrator invite key (replaces the previous one). */
  | { t: 'gmInvite' }
  /** Asks who a User ID (recovery key) belongs to, without joining, before recovering with it. */
  | { t: 'identify'; code: string; token: string }
  /** Replaces the sender's own key; every other device using the old one is disconnected. */
  | { t: 'renewKey' }
  /** Narrator gives a player character a new key (shown once to that narrator). */
  | { t: 'issueKey'; memberId: string }
  /** Narrator locks everyone out of a player character; the character and sheet stay. */
  | { t: 'revokeKey'; memberId: string }
  | { t: 'ping' };

/** Messages sent by the server. */
export type ServerMsg =
  | {
      t: 'joined';
      code: string;
      you: Member;
      token: string;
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
  /** A new key, sent only to the connection that asked for it (own renewKey or a narrator's issueKey). */
  | { t: 'newKey'; memberId: string; token: string; keyCreatedAt: number }
  /** Narrators only: key and presence details of each player character, keyed by member id. */
  | { t: 'access'; members: Record<string, AccessInfo> }
  | { t: 'pong' };

/** `connections` counts open connections (two tabs on one phone are two). */
export interface AccessInfo {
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
  | 'key_invalid';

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
const HEX32 = /^[0-9a-f]{32}$/i;
/** Keys made before User IDs were UUIDs: 24 random bytes in base64url. */
const LEGACY_KEY = /^[A-Za-z0-9_-]{32}$/;

/**
 * The form of a key the server hashes: a UUID in lower case. Older base64url keys are case-sensitive, so anything that
 * is not a hyphenated UUID is left as it is (ADR 01.04).
 */
export const canonicalKey = (s: string) => (UUID.test(s) ? s.toLowerCase() : s);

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
