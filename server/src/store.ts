import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { DB } from './db.js';
import { normalizeSheet, type Sheet } from '../../shared/sheet.js';
import {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  canonicalKey,
  type Role,
  type RollEntry,
} from '../../shared/protocol.js';
import type { RollResult } from '../../shared/dice.js';

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');
const DAY = 86_400_000;

export interface MemberRow {
  id: string;
  room_code: string;
  name: string;
  role: Role;
}

/** All database access lives here, so the WebSocket layer stays about messages. */
export class Store {
  constructor(
    private db: DB,
    private now: () => number = Date.now,
  ) {}

  /** A new room and its narrator key. Only the key's hash is stored; the creator keeps the key. */
  createRoom(): { code: string; gmKey: string } {
    const gmKey = randomBytes(18).toString('base64url');
    const insert = this.db.prepare(
      'INSERT INTO rooms (code, created_at, last_entered_at, gm_key_hash) VALUES (?, ?, ?, ?)',
    );
    for (let tries = 0; tries < 20; tries++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++)
        code += ROOM_CODE_ALPHABET.charAt(randomInt(ROOM_CODE_ALPHABET.length));
      try {
        insert.run(code, this.now(), this.now(), hashToken(gmKey));
        return { code, gmKey };
      } catch (e) {
        if (!String(e).includes('UNIQUE')) throw e;
      }
    }
    throw new Error('could not allocate a room code');
  }

  /** True if the database answers a query (health check). */
  ping(): boolean {
    try {
      return !!this.db.prepare('SELECT 1 AS ok').get();
    } catch {
      return false;
    }
  }

  roomExists(code: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM rooms WHERE code = ?').get(code);
  }

  /** "Activity" means someone entered the room. */
  touchRoom(code: string) {
    this.db.prepare('UPDATE rooms SET last_entered_at = ? WHERE code = ?').run(this.now(), code);
  }

  /** The member whose current key this is; revoked keys never match. A UUID matches in any case (ADR 01.04). */
  findMemberByToken(code: string, token: string): MemberRow | undefined {
    return this.db
      .prepare(
        'SELECT id, room_code, name, role FROM members WHERE room_code = ? AND token_hash = ? AND revoked_at IS NULL',
      )
      .get(code, hashToken(canonicalKey(token))) as MemberRow | undefined;
  }

  countMembers(code: string, role: Role): number {
    return (
      this.db.prepare('SELECT COUNT(*) n FROM members WHERE room_code = ? AND role = ?').get(code, role) as {
        n: number;
      }
    ).n;
  }

  /** True if the key matches the room's narrator key (constant-time compare). */
  gmKeyValid(code: string, key: unknown): boolean {
    if (typeof key !== 'string' || !key || key.length > 100) return false;
    const row = this.db.prepare('SELECT gm_key_hash h FROM rooms WHERE code = ?').get(code) as
      { h: string | null } | undefined;
    if (!row?.h) return false;
    return timingSafeEqual(Buffer.from(row.h, 'hex'), Buffer.from(hashToken(key), 'hex'));
  }

  /** Issues a new narrator key for the room; the previous key stops working. */
  rotateGmKey(code: string): string {
    const key = randomBytes(18).toString('base64url');
    this.db.prepare('UPDATE rooms SET gm_key_hash = ? WHERE code = ?').run(hashToken(key), code);
    return key;
  }

  /** Id of the narrator who created the room, or null if no narrator joined yet. */
  creatorOf(code: string): string | null {
    const row = this.db.prepare('SELECT creator_member_id AS id FROM rooms WHERE code = ?').get(code) as
      { id: string | null } | undefined;
    return row?.id ?? null;
  }

  /** Makes the member the room's creator, unless the room already has one (only the first narrator ever matches). */
  claimCreator(code: string, memberId: string) {
    this.db
      .prepare('UPDATE rooms SET creator_member_id = ? WHERE code = ? AND creator_member_id IS NULL')
      .run(memberId, code);
  }

  /** A new member with a new key: a lowercase UUID v4, the User ID (ADR 01.04). */
  addMember(code: string, name: string, role: Role): { member: MemberRow; token: string } {
    const token = randomUUID();
    const member: MemberRow = { id: randomUUID(), room_code: code, name, role };
    this.db
      .prepare(
        'INSERT INTO members (id, room_code, token_hash, name, role, created_at, last_seen_at, key_created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(member.id, code, hashToken(token), name, role, this.now(), this.now(), this.now());
    return { member, token };
  }

  /** Gives the member a new key (also after a revoke); the previous key stops working. */
  replaceKey(id: string): string {
    const token = randomUUID();
    this.db
      .prepare('UPDATE members SET token_hash = ?, key_created_at = ?, revoked_at = NULL WHERE id = ?')
      .run(hashToken(token), this.now(), id);
    return token;
  }

  /**
   * Locks everyone out of the member; the member and sheet stay. The hash is overwritten with the hash of a key
   * nobody holds, so the old key fails even for code that forgets to check revoked_at.
   */
  revokeKey(id: string) {
    this.db
      .prepare('UPDATE members SET token_hash = ?, revoked_at = ? WHERE id = ?')
      .run(hashToken(randomBytes(24).toString('base64url')), this.now(), id);
  }

  /** When the member's current key was made (rows written by an older build fall back to the join date). */
  keyCreatedAt(id: string): number {
    const row = this.db
      .prepare('SELECT COALESCE(key_created_at, created_at) AS at FROM members WHERE id = ?')
      .get(id) as { at: number } | undefined;
    return row?.at ?? 0;
  }

  /** Key and last-seen details of the room's player characters, for narrators. */
  accessInfo(code: string): { id: string; keyCreatedAt: number; lastSeenAt: number; revoked: boolean }[] {
    const rows = this.db
      .prepare(
        "SELECT id, COALESCE(key_created_at, created_at) AS keyCreatedAt, last_seen_at AS lastSeenAt, revoked_at AS revokedAt FROM members WHERE room_code = ? AND role = 'player'",
      )
      .all(code) as { id: string; keyCreatedAt: number; lastSeenAt: number; revokedAt: number | null }[];
    return rows.map((r) => ({
      id: r.id,
      keyCreatedAt: r.keyCreatedAt,
      lastSeenAt: r.lastSeenAt,
      revoked: r.revokedAt !== null,
    }));
  }

  renameMember(id: string, name: string) {
    this.db.prepare('UPDATE members SET name = ? WHERE id = ?').run(name, id);
  }

  seen(id: string) {
    this.db.prepare('UPDATE members SET last_seen_at = ? WHERE id = ?').run(this.now(), id);
  }

  listMembers(code: string): MemberRow[] {
    return this.db
      .prepare('SELECT id, room_code, name, role FROM members WHERE room_code = ? ORDER BY created_at')
      .all(code) as MemberRow[];
  }

  getMember(id: string): MemberRow | undefined {
    return this.db.prepare('SELECT id, room_code, name, role FROM members WHERE id = ?').get(id) as
      MemberRow | undefined;
  }

  removeMember(id: string) {
    this.db.prepare('DELETE FROM members WHERE id = ?').run(id);
  }

  getSheet(memberId: string): Sheet | undefined {
    const row = this.db.prepare('SELECT data FROM sheets WHERE member_id = ?').get(memberId) as
      { data: string } | undefined;
    return row ? normalizeSheet(JSON.parse(row.data)) : undefined;
  }

  saveSheet(memberId: string, sheet: Sheet) {
    this.db
      .prepare(
        'INSERT INTO sheets (member_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
      )
      .run(memberId, JSON.stringify(sheet), this.now());
  }

  deleteSheet(memberId: string) {
    this.db.prepare('DELETE FROM sheets WHERE member_id = ?').run(memberId);
  }

  /** Player sheets of a room, keyed by member id. */
  playerSheets(code: string): Record<string, Sheet> {
    const rows = this.db
      .prepare(
        "SELECT s.member_id, s.data FROM sheets s JOIN members m ON m.id = s.member_id WHERE m.room_code = ? AND m.role = 'player'",
      )
      .all(code) as { member_id: string; data: string }[];
    return Object.fromEntries(rows.map((r) => [r.member_id, normalizeSheet(JSON.parse(r.data))]));
  }

  addRoll(code: string, memberId: string, name: string, result: RollResult, keep: number): RollEntry {
    const at = this.now();
    const info = this.db
      .prepare('INSERT INTO rolls (room_code, member_id, name, data, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(code, memberId, name, JSON.stringify(result), at);
    this.db
      .prepare(
        'DELETE FROM rolls WHERE room_code = ? AND id <= (SELECT id FROM rolls WHERE room_code = ? ORDER BY id DESC LIMIT 1 OFFSET ?)',
      )
      .run(code, code, keep);
    return { id: Number(info.lastInsertRowid), memberId, name, result, at };
  }

  recentRolls(code: string, limit: number): RollEntry[] {
    const rows = this.db
      .prepare('SELECT id, member_id, name, data, created_at FROM rolls WHERE room_code = ? ORDER BY id DESC LIMIT ?')
      .all(code, limit) as {
      id: number;
      member_id: string;
      name: string;
      data: string;
      created_at: number;
    }[];
    return rows.reverse().map((r) => ({
      id: r.id,
      memberId: r.member_id,
      name: r.name,
      result: JSON.parse(r.data) as RollResult,
      at: r.created_at,
    }));
  }

  /** Deletes rooms nobody entered for `days` days, with their members, sheets and rolls. */
  deleteInactiveRooms(days: number): string[] {
    const cutoff = this.now() - days * DAY;
    const codes = (
      this.db.prepare('SELECT code FROM rooms WHERE last_entered_at < ?').all(cutoff) as { code: string }[]
    ).map((r) => r.code);
    const del = this.db.prepare('DELETE FROM rooms WHERE code = ?');
    this.db.transaction(() => codes.forEach((c) => del.run(c)))();
    return codes;
  }
}
