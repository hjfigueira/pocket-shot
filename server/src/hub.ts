import { WebSocket, WebSocketServer } from 'ws';
import type { IncomingMessage } from 'node:http';
import { randomUUID } from 'node:crypto';
import { Store, hashToken, type MemberRow } from './store.js';
import { config } from './config.js';
import { normalizeSheet, type Sheet } from '../../shared/sheet.js';
import { RateLimiter } from './limiter.js';
import { rollFromFaces, rollTest, type D6, cryptoD6 } from '../../shared/dice.js';
import {
  canonicalKey,
  isRoomCode,
  isUserId,
  normalizeCode,
  type AccessInfo,
  type ErrorCode,
  type Member,
  type Role,
  type ServerMsg,
} from '../../shared/protocol.js';

interface Conn {
  ws: WebSocket;
  ip: string;
  member?: MemberRow;
  /** Hash of the key this connection joined with; `changeId` needs it to still be the member's key (P1). */
  keyHash?: string;
  /** Id of the player this connection played until a narrator made them a narrator; see `lateSheet`. */
  promotedId?: string;
  alive: boolean;
  budget: number;
}

/** Messages a connection may send per second before it is told to slow down… */
const BUDGET = 40;
/** …and how far past that it may go before it is disconnected. */
const OVERDRAFT = 40;
/** Bytes queued for a slow reader before the connection is dropped. */
const MAX_BUFFERED = 1 << 20;

const maxMembers = (role: Role) => (role === 'player' ? config.maxPlayersPerRoom : config.maxNarratorsPerRoom);

const cleanName = (s: unknown) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, 40) : '');
const isToken = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length <= 100;

/**
 * A client message as it arrives. It should be a `ClientMsg` (shared/protocol.ts), but anyone can send anything,
 * so every field is read as unknown and checked before use.
 */
type IncomingMsg = Record<string, unknown>;
const isIncomingMsg = (v: unknown): v is IncomingMsg => typeof v === 'object' && v !== null;

/** Text from a message field (a room code or member id). Anything but a string or number is malformed and becomes ''. */
const fieldText = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');

const readRole = (v: unknown): Role | undefined => (v === 'gm' || v === 'player' ? v : undefined);

/** The two different attributes (0-7) a roll asks for, or undefined if the request is malformed. */
function rollAttrs(raw: unknown): [number, number] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const [a, b] = raw.map(Number);
  const isAttr = (x: number | undefined): x is number => x !== undefined && Number.isInteger(x) && x >= 0 && x < 8;
  return isAttr(a) && isAttr(b) && a !== b ? [a, b] : undefined;
}

/** Keeps track of who is connected to which room and relays sheet changes, presence and rolls. */
export class Hub {
  private rooms = new Map<string, Set<Conn>>();
  private closing = false;
  private perIp = new Map<string, number>();
  /**
   * Joins that would make a new membership (no key, or a User ID the room does not know) per IP, and failed joins
   * (unknown room, wrong narrator key, invalid key), which guessing produces. A User ID or key that already has a
   * membership is counted by neither, so someone on the table's Wi-Fi cannot lock the others out (S6).
   */
  private joins = new RateLimiter(config.joinsPerMinute, 60_000);
  private failedJoins = new RateLimiter(20, 10 * 60_000);
  /**
   * Access changes (change of User ID, revoke, restore, change of role) per acting member. Each one writes to the database and is
   * broadcast, so a flood would slow everyone down (S5); 10 a minute still lets a narrator handle a full table.
   */
  private accessChanges = new RateLimiter(10, 60_000);
  /** Changes of User ID per IP: one change rewrites the ID in all its rooms, so many members must not add up (P2). */
  private idChanges = new RateLimiter(10, 60_000);
  readonly wss: WebSocketServer;

  constructor(
    private store: Store,
    private d6: D6 = cryptoD6,
  ) {
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
    this.wss.on('connection', (ws: WebSocket, _req: IncomingMessage, ip: string) => this.onConnection(ws, ip));
    const beat = setInterval(() => {
      for (const ws of this.wss.clients) {
        const c = (ws as WebSocket & { conn?: Conn }).conn;
        if (c && !c.alive) {
          ws.terminate();
          continue;
        }
        if (c) c.alive = false;
        ws.ping();
      }
    }, 30_000);
    beat.unref();
    const refill = setInterval(() => {
      for (const ws of this.wss.clients) {
        const c = (ws as WebSocket & { conn?: Conn }).conn;
        if (c) c.budget = BUDGET;
      }
    }, 1_000);
    refill.unref();
  }

  handleUpgrade(
    req: IncomingMessage,
    socket: import('node:stream').Duplex,
    head: Buffer,
    ip = req.socket.remoteAddress ?? '?',
  ) {
    if ((this.perIp.get(ip) ?? 0) >= config.maxConnectionsPerIp && !this.dropOldestIdle(ip)) {
      socket.end('HTTP/1.1 429 Too Many Requests\r\n\r\n');
      return;
    }
    this.wss.handleUpgrade(req, socket, head, (ws) => this.wss.emit('connection', ws, req, ip));
  }

  /**
   * At the connection cap, the key is not known yet, so the cap stays. Instead the IP's oldest connection that has
   * not joined makes room: idle sockets cannot keep a table's shared IP out, and a new connection joins at once (S6).
   */
  private dropOldestIdle(ip: string): boolean {
    for (const ws of this.wss.clients) {
      const c = (ws as WebSocket & { conn?: Conn }).conn;
      if (c && c.ip === ip && !c.member && ws.readyState === WebSocket.OPEN) {
        ws.terminate();
        return true;
      }
    }
    return false;
  }

  private onConnection(ws: WebSocket, ip: string) {
    const c: Conn = { ws, ip, alive: true, budget: BUDGET };
    (ws as WebSocket & { conn?: Conn }).conn = c;
    this.perIp.set(ip, (this.perIp.get(ip) ?? 0) + 1);
    // without a listener, a protocol error (oversized or malformed frame) would throw and stop the process
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => (c.alive = true));
    ws.on('message', (raw) => {
      if (--c.budget < 0) {
        if (c.budget < -OVERDRAFT) {
          ws.terminate();
          return;
        }
        if (c.budget === -1) this.send(c, { t: 'error', code: 'rate_limited' });
        return;
      }
      // ws delivers each message as one Buffer (binaryType 'nodebuffer'); anything else cannot be parsed
      const text = Buffer.isBuffer(raw) ? raw.toString() : '';
      let msg: unknown;
      try {
        msg = JSON.parse(text);
      } catch {
        this.send(c, { t: 'error', code: 'bad_request' });
        return;
      }
      try {
        this.onMessage(c, msg);
      } catch (e) {
        console.error('message failed', e);
        this.send(c, { t: 'error', code: 'bad_request' });
      }
    });
    ws.on('close', () => {
      this.detach(c);
      const n = (this.perIp.get(ip) ?? 1) - 1;
      if (n > 0) this.perIp.set(ip, n);
      else this.perIp.delete(ip);
    });
  }

  private send(c: Conn, m: ServerMsg) {
    if (c.ws.readyState !== WebSocket.OPEN) return;
    if (c.ws.bufferedAmount > MAX_BUFFERED) {
      c.ws.terminate();
      return;
    } // a reader this slow would buffer without limit
    c.ws.send(JSON.stringify(m));
  }
  private err(c: Conn, code: ErrorCode) {
    this.send(c, { t: 'error', code });
  }

  private conns(code: string) {
    return this.rooms.get(code) ?? new Set<Conn>();
  }

  private members(code: string): Member[] {
    const online = new Set([...this.conns(code)].map((c) => c.member?.id));
    const creator = this.store.creatorOf(code);
    return this.store.listMembers(code).map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      online: online.has(m.id),
      ...(m.id === creator ? { creator: true as const } : {}),
    }));
  }

  private broadcast(code: string, m: ServerMsg, filter: (c: Conn) => boolean = () => true) {
    for (const c of this.conns(code)) if (filter(c)) this.send(c, m);
  }

  /** Who is in the room and online; narrators also get the access details, which change with presence. */
  private presence(code: string) {
    // a change of User ID can touch hundreds of rooms: nobody is listening in the empty ones (P2)
    if (!this.rooms.has(code)) return;
    this.broadcast(code, { t: 'presence', members: this.members(code) });
    this.access(code);
  }

  /** Join date, last online, open connections and revoked state of each player character. Narrators only (privacy). */
  private access(code: string) {
    const connections = new Map<string, number>();
    for (const c of this.conns(code))
      if (c.member) connections.set(c.member.id, (connections.get(c.member.id) ?? 0) + 1);
    const members: Record<string, AccessInfo> = {};
    for (const row of this.store.accessInfo(code)) {
      members[row.id] = {
        joinedAt: row.joinedAt,
        keyCreatedAt: row.keyCreatedAt,
        lastSeenAt: row.lastSeenAt,
        connections: connections.get(row.id) ?? 0,
        revoked: row.revoked,
      };
    }
    this.broadcast(code, { t: 'access', members }, (c) => c.member?.role === 'gm');
  }

  /** Sends `msg`, if there is one, to every connection of the member (but `except`), then disconnects them. */
  private dropMember(code: string, memberId: string, msg?: ServerMsg, except?: Conn) {
    for (const o of [...this.conns(code)]) {
      if (o === except || o.member?.id !== memberId) continue;
      if (msg) this.send(o, msg);
      this.detach(o);
      o.ws.close();
    }
  }

  /** The player character a narrator action targets, or undefined if the target is not one in the narrator's room. */
  private playerOfRoom(me: MemberRow, memberId: unknown): MemberRow | undefined {
    const target = this.store.getMember(String(memberId));
    if (!target || target.room_code !== me.room_code || target.role !== 'player') return undefined;
    return target;
  }

  private detach(c: Conn) {
    const m = c.member;
    if (!m || this.closing) return;
    const set = this.rooms.get(m.room_code);
    set?.delete(c);
    if (set && set.size === 0) this.rooms.delete(m.room_code);
    c.member = undefined;
    if (this.store.getMember(m.id)) this.store.seen(m.id);
    this.presence(m.room_code);
  }

  private onMessage(c: Conn, msg: unknown) {
    if (!isIncomingMsg(msg)) {
      this.err(c, 'bad_request');
      return;
    }
    if (msg.t === 'ping') {
      this.send(c, { t: 'pong' });
      return;
    }
    if (msg.t === 'join') {
      this.join(c, msg);
      return;
    }
    if (msg.t === 'identify') {
      this.identify(c, msg);
      return;
    }
    const me = c.member;
    if (!me) {
      if (c.promotedId && msg.t === 'sheet') {
        this.lateSheet(c.promotedId, msg.sheet);
        return;
      }
      this.err(c, 'not_joined');
      return;
    }
    if (!this.store.getMember(me.id)) {
      this.send(c, { t: 'kicked' });
      c.ws.close();
      return;
    }

    const isAccessChange =
      msg.t === 'changeId' ||
      msg.t === 'renewKey' ||
      msg.t === 'revokeKey' ||
      msg.t === 'restoreKey' ||
      msg.t === 'setRole';
    if (isAccessChange && !this.accessChanges.hit(me.id)) {
      this.err(c, 'rate_limited');
      return;
    }
    switch (msg.t) {
      case 'sheet': {
        if (me.role !== 'player') {
          this.err(c, 'forbidden');
          return;
        }
        const sheet = normalizeSheet(msg.sheet);
        this.store.saveSheet(me.id, sheet);
        // the narrators see every sheet; the player's other devices get it too
        this.broadcast(
          me.room_code,
          { t: 'sheet', memberId: me.id, sheet },
          (o) => o !== c && (o.member?.role === 'gm' || o.member?.id === me.id),
        );
        return;
      }
      case 'roll': {
        if (me.role !== 'player') {
          this.err(c, 'forbidden');
          return;
        }
        const attrs = rollAttrs(msg.attrs);
        if (!attrs) {
          this.err(c, 'bad_request');
          return;
        }
        // a player without a sheet has nothing to roll, whatever the device sends (ADR 05.01)
        const sheet = this.store.getSheet(me.id);
        if (!sheet) {
          this.err(c, 'forbidden');
          return;
        }
        const result =
          msg.faces === undefined
            ? rollTest(sheet, attrs[0], attrs[1], this.d6)
            : rollFromFaces(sheet, attrs[0], attrs[1], msg.faces);
        if (!result) {
          this.err(c, 'bad_request');
          return;
        }
        const roll = this.store.addRoll(me.room_code, me.id, me.name, result, config.rollHistory);
        this.broadcast(me.room_code, { t: 'roll', roll });
        return;
      }
      case 'rename': {
        const name = cleanName(msg.name);
        if (!name) {
          this.err(c, 'bad_request');
          return;
        }
        this.store.renameMember(me.id, name);
        me.name = name;
        for (const o of this.conns(me.room_code)) if (o.member?.id === me.id) o.member.name = name;
        this.presence(me.room_code);
        return;
      }
      case 'leave': {
        const code = me.room_code;
        // narrator entries are removed only by another narrator (kick), so the creator cannot drop their protection (S8)
        if (msg.deleteSheet && me.role === 'player') {
          this.store.removeMember(me.id);
          this.broadcast(code, { t: 'sheetRemoved', memberId: me.id }, (o) => o.member?.role === 'gm');
        }
        this.send(c, { t: 'left' });
        for (const o of [...this.conns(code)]) if (o.member?.id === me.id) this.detach(o);
        return;
      }
      case 'kick': {
        if (me.role !== 'gm') {
          this.err(c, 'forbidden');
          return;
        }
        const target = this.store.getMember(fieldText(msg.memberId));
        // a narrator may remove players and other narrators (so abandoned narrator entries can be cleared), never themselves
        if (!target || target.room_code !== me.room_code || target.id === me.id) {
          this.err(c, 'bad_request');
          return;
        }
        // the room's creator cannot be removed, so a hostile narrator cannot take the room over (ADR 04.02)
        if (target.role === 'gm' && target.id === this.store.creatorOf(me.room_code)) {
          this.err(c, 'forbidden');
          return;
        }
        this.store.removeMember(target.id);
        this.dropMember(me.room_code, target.id, { t: 'kicked' });
        if (target.role === 'player')
          this.broadcast(me.room_code, { t: 'sheetRemoved', memberId: target.id }, (o) => o.member?.role === 'gm');
        // a removed narrator must not come back with a narrator link made earlier; the new key goes to nobody
        if (target.role === 'gm') this.store.rotateGmKey(me.room_code);
        this.presence(me.room_code);
        return;
      }
      // renewKey comes from tabs of the previous build (ADR 02.08)
      case 'changeId':
      case 'renewKey': {
        this.changeId(c, me);
        return;
      }
      case 'issueKey': {
        // narrators no longer make User IDs for anyone (ADR 03.07); kept for tabs of the previous build
        this.err(c, 'forbidden');
        return;
      }
      case 'revokeKey':
      case 'restoreKey': {
        if (me.role !== 'gm') {
          this.err(c, 'forbidden');
          return;
        }
        const target = this.playerOfRoom(me, msg.memberId);
        if (!target) {
          this.err(c, 'bad_request');
          return;
        }
        if (msg.t === 'revokeKey') {
          this.store.revokeKey(target.id);
          this.dropMember(me.room_code, target.id, { t: 'error', code: 'access_revoked' });
        } else {
          this.store.restoreKey(target.id);
        }
        this.presence(me.room_code);
        return;
      }
      case 'setRole': {
        this.setRole(c, me, msg);
        return;
      }
      case 'gmInvite': {
        if (me.role !== 'gm') {
          this.err(c, 'forbidden');
          return;
        }
        this.send(c, { t: 'gmInvite', key: this.store.rotateGmKey(me.room_code) });
        return;
      }
      default: {
        this.err(c, 'bad_request');
        return;
      }
    }
  }

  /**
   * A narrator changes the role of another member (ADR 03.10). The member's connections are closed without a message:
   * they reconnect by themselves and are let in with the new role.
   */
  private setRole(c: Conn, me: MemberRow, msg: IncomingMsg) {
    if (me.role !== 'gm') {
      this.err(c, 'forbidden');
      return;
    }
    const code = me.room_code;
    const role = readRole(msg.role);
    const target = this.store.findMemberInRoom(code, fieldText(msg.memberId));
    // never their own role, so a room keeps a narrator
    if (!role || !target || target.id === me.id) {
      this.err(c, 'bad_request');
      return;
    }
    // the room's creator is protected (ADR 04.02), and a narrator without access could not be given it back
    if (target.id === this.store.creatorOf(code) || target.revoked) {
      this.err(c, 'forbidden');
      return;
    }
    // another narrator was faster
    if (target.role === role) return;
    if (this.store.countMembers(code, role) >= maxMembers(role)) {
      this.err(c, 'room_full');
      return;
    }

    this.store.setRole(target.id, role);
    if (role === 'gm') {
      for (const o of this.conns(code)) if (o.member?.id === target.id) o.promotedId = target.id;
    } else {
      // like a removed narrator: a narrator link made earlier must not work any more
      this.store.rotateGmKey(code);
    }
    this.dropMember(code, target.id);

    // the other narrators see the sheet of a player, and none of a narrator
    const sheet = role === 'player' ? this.store.getSheet(target.id) : undefined;
    if (sheet) this.broadcast(code, { t: 'sheet', memberId: target.id, sheet }, (o) => o.member?.role === 'gm');
    if (role === 'gm') this.broadcast(code, { t: 'sheetRemoved', memberId: target.id }, (o) => o.member?.role === 'gm');
    this.presence(code);
  }

  /**
   * A sheet edit that was already on its way when its player was made a narrator and the connection was closed. It is
   * kept for when they are a player again. The member may meanwhile have been removed, or be a player already.
   */
  private lateSheet(memberId: string, sheet: unknown) {
    if (this.store.getMember(memberId)?.role === 'gm') this.store.saveSheet(memberId, normalizeSheet(sheet));
  }

  /**
   * A new User ID for the member's owner, in every room that had the old one (ADR 03.07). Only the asking connection
   * learns it; every other connection of those memberships, in any room, is told and closed. The connection must have
   * joined with the key the member has now: an earlier key must never replace the owner's ID (P1).
   */
  private changeId(c: Conn, me: MemberRow) {
    if (!c.keyHash || !this.store.hasKey(me.id, c.keyHash)) {
      this.err(c, 'key_invalid');
      return;
    }
    if (!this.idChanges.hit(c.ip)) {
      this.err(c, 'rate_limited');
      return;
    }
    const { token, members } = this.store.changeId(me.id);
    c.keyHash = hashToken(token);
    this.send(c, { t: 'newKey', memberId: me.id, token, keyCreatedAt: this.store.keyCreatedAt(me.id) });
    const rooms = new Set<string>();
    for (const m of members) {
      this.dropMember(m.room_code, m.id, { t: 'error', code: 'id_changed' }, c);
      rooms.add(m.room_code);
    }
    for (const code of rooms) this.presence(code);
  }

  /**
   * A join is sorted by what it carries: the device's User ID (`userId`, current client), a saved per-room key
   * (`token`, which is also what tabs of the previous build send), or nothing (older clients, ADR 02.08).
   */
  private join(c: Conn, msg: IncomingMsg) {
    if (c.member) this.detach(c);
    const code = normalizeCode(fieldText(msg.code));
    const role = readRole(msg.role);
    const name = cleanName(msg.name);
    if (!isRoomCode(code) || !role || !name) {
      this.err(c, 'bad_request');
      return;
    }
    if (msg.userId !== undefined) {
      if (!isUserId(msg.userId)) {
        this.err(c, 'bad_request');
        return;
      }
      this.joinWithUserId(c, code, role, name, msg.userId, msg.gmKey);
      return;
    }
    if (msg.token !== undefined) {
      this.joinWithToken(c, code, msg.token, msg.adopt);
      return;
    }
    this.joinNew(c, code, role, name, msg.gmKey, randomUUID());
  }

  /**
   * The device's User ID: known is a return (outside the join limiters, in the role it already has), revoked is
   * refused, unknown makes a new membership like a keyless join (ADR 01.07).
   */
  private joinWithUserId(c: Conn, code: string, role: Role, name: string, userId: string, gmKey: unknown) {
    const found = this.store.findMember(code, userId);
    if (found?.revoked) {
      this.err(c, 'access_revoked');
      return;
    }
    if (found) {
      this.admit(c, found, userId, false);
      return;
    }
    this.joinNew(c, code, role, name, gmKey, userId);
  }

  /**
   * A saved per-room key never turns into a new member (ADR 02.08): unknown fails. With `adopt`, the membership moves
   * to the device's User ID, unless that ID already has a membership here; then the key simply keeps working (01.08).
   * Whoever else is connected with the old key is disconnected: it is no longer this member's key (P1).
   */
  private joinWithToken(c: Conn, code: string, key: unknown, adopt: unknown) {
    if (!isToken(key)) {
      this.tokenMiss(c, code);
      return;
    }
    const found = this.store.findMember(code, key);
    if (!found) {
      this.tokenMiss(c, code);
      return;
    }
    if (found.revoked) {
      this.err(c, 'access_revoked');
      return;
    }
    // the device stores what comes back in 'joined', so it must be the form the server hashed
    let token = canonicalKey(key);
    if (isUserId(adopt) && adopt !== token && !this.store.findMember(code, adopt)) {
      this.store.adoptId(found.id, adopt);
      this.dropMember(code, found.id, { t: 'error', code: 'key_invalid' });
      token = adopt;
    }
    this.admit(c, found, token, false);
  }

  /** A new membership with `token` as its key, after every check a join without a known key needs. */
  private joinNew(c: Conn, code: string, role: Role, name: string, gmKey: unknown, token: string) {
    if (!this.joins.hit(c.ip)) {
      this.err(c, 'rate_limited');
      return;
    }
    // without a known key, a blocked IP learns nothing, not even whether the room exists
    if (this.failedJoins.blocked(c.ip)) {
      this.err(c, 'rate_limited');
      return;
    }
    if (!this.store.roomExists(code)) {
      this.failedJoins.hit(c.ip);
      this.err(c, 'room_not_found');
      return;
    }
    // a new narrator needs the room's narrator key; existing narrators come back with their User ID
    if (role === 'gm' && !this.store.gmKeyValid(code, gmKey)) {
      this.failedJoins.hit(c.ip);
      this.err(c, 'narrator_key');
      return;
    }
    if (this.store.countMembers(code, role) >= maxMembers(role)) {
      this.err(c, 'room_full');
      return;
    }
    const member = this.store.addMember(code, name, role, token);
    if (!member) {
      // another tab of the same device made the membership a moment ago: join that one
      this.joinWithUserId(c, code, role, name, token, gmKey);
      return;
    }
    if (role === 'gm') this.store.claimCreator(code, member.id);
    this.admit(c, member, token, true);
  }

  /** Attaches the connection to the member and sends 'joined'. A return never renames: `rename` does that. */
  private admit(c: Conn, found: MemberRow, token: string, created: boolean) {
    const code = found.room_code;
    const member: MemberRow = { id: found.id, room_code: code, name: found.name, role: found.role };
    this.store.touchRoom(code);
    this.store.seen(member.id);
    c.member = member;
    c.keyHash = hashToken(token);
    let conns = this.rooms.get(code);
    if (!conns) {
      conns = new Set();
      this.rooms.set(code, conns);
    }
    conns.add(c);

    // a player gets only their own sheet, and none until they make it (ADR 05.01)
    let sheets: Record<string, Sheet> = {};
    if (member.role === 'gm') sheets = this.store.playerSheets(code);
    else {
      const own = this.store.getSheet(member.id);
      if (own) sheets = { [member.id]: own };
    }
    this.send(c, {
      t: 'joined',
      code,
      you: { id: member.id, name: member.name, role: member.role, online: true },
      token,
      created,
      keyCreatedAt: this.store.keyCreatedAt(member.id),
      members: this.members(code),
      sheets,
      rolls: this.store.recentRolls(code, 20),
    });
    this.presence(code);
  }

  /** Previous build only, remove next release (ADR 02.08): tells who a key belongs to, without joining. */
  private identify(c: Conn, msg: IncomingMsg) {
    const code = normalizeCode(fieldText(msg.code));
    if (!isRoomCode(code) || !isToken(msg.token)) {
      this.err(c, 'bad_request');
      return;
    }
    const member = this.store.findMember(code, msg.token);
    if (!member || member.revoked) {
      this.tokenMiss(c, code);
      return;
    }
    this.send(c, { t: 'identity', code, role: member.role, memberId: member.id, name: member.name });
  }

  /**
   * Answers a key that does not work. The failed-join block is checked only here, so a working key is never
   * refused because someone on the same network guessed (S4); a blocked IP is not told whether the room exists.
   * A missing room comes first: after a database reset the device should hear "room not found".
   */
  private tokenMiss(c: Conn, code: string) {
    if (this.failedJoins.blocked(c.ip)) {
      this.err(c, 'rate_limited');
      return;
    }
    this.failedJoins.hit(c.ip);
    this.err(c, this.store.roomExists(code) ? 'key_invalid' : 'room_not_found');
  }

  /** False once shutdown started. */
  get accepting() {
    return !this.closing;
  }

  close() {
    this.joins.stop();
    this.failedJoins.stop();
    this.accessChanges.stop();
    this.idChanges.stop();
    this.closing = true;
    for (const ws of this.wss.clients) ws.terminate();
    this.wss.close();
  }
}
