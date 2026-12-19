import type { Sheet } from './sheet.js';
import type { RollResult } from './dice.js';

export type Role = 'player' | 'gm';

export interface Member { id: string; name: string; role: Role; online: boolean }
export interface RollEntry { id: number; memberId: string; name: string; result: RollResult; at: number }

/** Messages sent by the client. */
export type ClientMsg =
  | { t: 'join'; code: string; role: Role; name: string; token?: string; sheet?: Sheet; /** Narrator key, needed to join as a new narrator. */ gmKey?: string }
  | { t: 'sheet'; sheet: Sheet }
  | { t: 'roll'; attrs: [number, number] }
  | { t: 'leave'; deleteSheet: boolean }
  | { t: 'kick'; memberId: string }
  | { t: 'rename'; name: string }
  /** Narrator asks for a fresh narrator invite key (replaces the previous one). */
  | { t: 'gmInvite' }
  | { t: 'ping' };

/** Messages sent by the server. */
export type ServerMsg =
  | { t: 'joined'; code: string; you: Member; token: string; members: Member[]; sheets: Record<string, Sheet>; rolls: RollEntry[] }
  | { t: 'presence'; members: Member[] }
  | { t: 'sheet'; memberId: string; sheet: Sheet }
  | { t: 'sheetRemoved'; memberId: string }
  | { t: 'roll'; roll: RollEntry }
  | { t: 'kicked' }
  | { t: 'left' }
  | { t: 'error'; code: ErrorCode }
  | { t: 'gmInvite'; key: string }
  | { t: 'pong' };

export type ErrorCode = 'room_not_found' | 'room_full' | 'bad_request' | 'not_joined' | 'forbidden' | 'rate_limited' | 'narrator_key';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** New rooms get 8 characters (32^8 codes); rooms created before that keep their 6. */
export const ROOM_CODE_LENGTH = 8;
export const LEGACY_ROOM_CODE_LENGTH = 6;
export const isRoomCode = (s: string) => (s.length === ROOM_CODE_LENGTH || s.length === LEGACY_ROOM_CODE_LENGTH) && /^[A-Z0-9]+$/.test(s);
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
