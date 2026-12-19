import { WebSocket, WebSocketServer } from 'ws';
import type { IncomingMessage } from 'node:http';
import { Store, type MemberRow } from './store.js';
import { config } from './config.js';
import { normalizeSheet, emptySheet } from '../../shared/sheet.js';
import { RateLimiter } from './limiter.js';
import { rollTest, type D6, cryptoD6 } from '../../shared/dice.js';
import { isRoomCode, normalizeCode, type ClientMsg, type ErrorCode, type Member, type ServerMsg } from '../../shared/protocol.js';

interface Conn { ws: WebSocket; ip: string; member?: MemberRow; alive: boolean; budget: number }

/** Messages a connection may send per second before it is told to slow down… */
const BUDGET = 40;
/** …and how far past that it may go before it is disconnected. */
const OVERDRAFT = 40;
/** Bytes queued for a slow reader before the connection is dropped. */
const MAX_BUFFERED = 1 << 20;

const cleanName = (s: unknown) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, 40) : '');

/** Keeps track of who is connected to which room and relays sheet changes, presence and rolls. */
export class Hub {
  private rooms = new Map<string, Set<Conn>>();
  private closing = false;
  private perIp = new Map<string, number>();
  /** Join attempts per IP, and failed ones (unknown room, wrong narrator key), which guessing produces. */
  private joins = new RateLimiter(30, 60_000);
  private failedJoins = new RateLimiter(20, 10 * 60_000);
  readonly wss: WebSocketServer;

  constructor(private store: Store, private d6: D6 = cryptoD6) {
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
    this.wss.on('connection', (ws: WebSocket, _req: IncomingMessage, ip: string) => this.onConnection(ws, ip));
    const beat = setInterval(() => {
      for (const ws of this.wss.clients) {
        const c = (ws as WebSocket & { conn?: Conn }).conn;
        if (c && !c.alive) { ws.terminate(); continue; }
        if (c) c.alive = false;
        ws.ping();
      }
    }, 30_000);
    beat.unref();
    const refill = setInterval(() => {
      for (const ws of this.wss.clients) { const c = (ws as WebSocket & { conn?: Conn }).conn; if (c) c.budget = BUDGET; }
    }, 1_000);
    refill.unref();
  }

  handleUpgrade(req: IncomingMessage, socket: import('node:stream').Duplex, head: Buffer, ip = req.socket.remoteAddress ?? '?') {
    if ((this.perIp.get(ip) ?? 0) >= config.maxConnectionsPerIp) { socket.end('HTTP/1.1 429 Too Many Requests\r\n\r\n'); return; }
    this.wss.handleUpgrade(req, socket, head, (ws) => this.wss.emit('connection', ws, req, ip));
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
        if (c.budget < -OVERDRAFT) return ws.terminate();
        if (c.budget === -1) this.send(c, { t: 'error', code: 'rate_limited' });
        return;
      }
      let msg: ClientMsg;
      try { msg = JSON.parse(String(raw)); } catch { return this.send(c, { t: 'error', code: 'bad_request' }); }
      try { this.onMessage(c, msg); } catch (e) { console.error('message failed', e); this.send(c, { t: 'error', code: 'bad_request' }); }
    });
    ws.on('close', () => {
      this.detach(c);
      const n = (this.perIp.get(ip) ?? 1) - 1;
      if (n > 0) this.perIp.set(ip, n); else this.perIp.delete(ip);
    });
  }

  private send(c: Conn, m: ServerMsg) {
    if (c.ws.readyState !== WebSocket.OPEN) return;
    if (c.ws.bufferedAmount > MAX_BUFFERED) { c.ws.terminate(); return; } // a reader this slow would buffer without limit
    c.ws.send(JSON.stringify(m));
  }
  private err(c: Conn, code: ErrorCode) { this.send(c, { t: 'error', code }); }

  private conns(code: string) { return this.rooms.get(code) ?? new Set<Conn>(); }

  private members(code: string): Member[] {
    const online = new Set([...this.conns(code)].map((c) => c.member?.id));
    return this.store.listMembers(code).map((m) => ({ id: m.id, name: m.name, role: m.role, online: online.has(m.id) }));
  }

  private broadcast(code: string, m: ServerMsg, filter: (c: Conn) => boolean = () => true) {
    for (const c of this.conns(code)) if (filter(c)) this.send(c, m);
  }

  private presence(code: string) { this.broadcast(code, { t: 'presence', members: this.members(code) }); }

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

  private onMessage(c: Conn, msg: ClientMsg) {
    if (!msg || typeof msg !== 'object') return this.err(c, 'bad_request');
    if (msg.t === 'ping') return this.send(c, { t: 'pong' });
    if (msg.t === 'join') return this.join(c, msg);
    const me = c.member;
    if (!me) return this.err(c, 'not_joined');
    if (!this.store.getMember(me.id)) { this.send(c, { t: 'kicked' }); c.ws.close(); return; }

    switch (msg.t) {
      case 'sheet': {
        if (me.role !== 'player') return this.err(c, 'forbidden');
        const sheet = normalizeSheet(msg.sheet);
        this.store.saveSheet(me.id, sheet);
        // the narrators see every sheet; the player's other devices get it too
        this.broadcast(me.room_code, { t: 'sheet', memberId: me.id, sheet }, (o) => o !== c && (o.member?.role === 'gm' || o.member?.id === me.id));
        return;
      }
      case 'roll': {
        if (me.role !== 'player') return this.err(c, 'forbidden');
        const [a, b] = Array.isArray(msg.attrs) ? msg.attrs.map(Number) : [];
        if (![a, b].every((x) => Number.isInteger(x) && x >= 0 && x < 8) || a === b) return this.err(c, 'bad_request');
        const sheet = this.store.getSheet(me.id) ?? emptySheet();
        const roll = this.store.addRoll(me.room_code, me.id, me.name, rollTest(sheet, a, b, this.d6), config.rollHistory);
        this.broadcast(me.room_code, { t: 'roll', roll });
        return;
      }
      case 'rename': {
        const name = cleanName(msg.name);
        if (!name) return this.err(c, 'bad_request');
        this.store.renameMember(me.id, name);
        me.name = name;
        for (const o of this.conns(me.room_code)) if (o.member?.id === me.id) o.member.name = name;
        this.presence(me.room_code);
        return;
      }
      case 'leave': {
        const code = me.room_code;
        if (msg.deleteSheet) {
          this.store.removeMember(me.id);
          this.broadcast(code, { t: 'sheetRemoved', memberId: me.id }, (o) => o.member?.role === 'gm');
        }
        this.send(c, { t: 'left' });
        for (const o of [...this.conns(code)]) if (o.member?.id === me.id) this.detach(o);
        return;
      }
      case 'kick': {
        if (me.role !== 'gm') return this.err(c, 'forbidden');
        const target = this.store.getMember(String(msg.memberId));
        // narrators remove players only, never another narrator
        if (!target || target.room_code !== me.room_code || target.role !== 'player') return this.err(c, 'bad_request');
        this.store.removeMember(target.id);
        for (const o of [...this.conns(me.room_code)]) {
          if (o.member?.id === target.id) { this.send(o, { t: 'kicked' }); this.detach(o); o.ws.close(); }
        }
        this.broadcast(me.room_code, { t: 'sheetRemoved', memberId: target.id }, (o) => o.member?.role === 'gm');
        this.presence(me.room_code);
        return;
      }
      case 'gmInvite': {
        if (me.role !== 'gm') return this.err(c, 'forbidden');
        return this.send(c, { t: 'gmInvite', key: this.store.rotateGmKey(me.room_code) });
      }
      default:
        return this.err(c, 'bad_request');
    }
  }

  private join(c: Conn, msg: Extract<ClientMsg, { t: 'join' }>) {
    if (c.member) this.detach(c);
    const code = normalizeCode(String(msg.code ?? ''));
    const role = msg.role === 'gm' ? 'gm' : msg.role === 'player' ? 'player' : null;
    const name = cleanName(msg.name);
    if (!isRoomCode(code) || !role || !name) return this.err(c, 'bad_request');
    if (!this.joins.hit(c.ip) || this.failedJoins.blocked(c.ip)) return this.err(c, 'rate_limited');
    if (!this.store.roomExists(code)) { this.failedJoins.hit(c.ip); return this.err(c, 'room_not_found'); }

    let member = typeof msg.token === 'string' ? this.store.findMemberByToken(code, msg.token) : undefined;
    let token = msg.token as string;
    if (member && member.role !== role) member = undefined; // a token belongs to one role
    if (member) {
      if (member.name !== name) { this.store.renameMember(member.id, name); member.name = name; }
    } else {
      // a new narrator needs the room's narrator key; existing narrators come back with their token
      if (role === 'gm' && !this.store.gmKeyValid(code, msg.gmKey)) { this.failedJoins.hit(c.ip); return this.err(c, 'narrator_key'); }
      const max = role === 'player' ? config.maxPlayersPerRoom : config.maxNarratorsPerRoom;
      if (this.store.countMembers(code, role) >= max) return this.err(c, 'room_full');
      ({ member, token } = this.store.addMember(code, name, role));
    }
    this.store.touchRoom(code);
    this.store.seen(member.id);

    if (role === 'player' && !this.store.getSheet(member.id)) this.store.saveSheet(member.id, normalizeSheet(msg.sheet ?? emptySheet()));

    c.member = member;
    if (!this.rooms.has(code)) this.rooms.set(code, new Set());
    this.rooms.get(code)!.add(c);

    const sheets = role === 'gm' ? this.store.playerSheets(code) : { [member.id]: this.store.getSheet(member.id)! };
    const you = { id: member.id, name: member.name, role: member.role, online: true };
    this.send(c, { t: 'joined', code, you, token, members: this.members(code), sheets, rolls: this.store.recentRolls(code, 20) });
    this.presence(code);
    if (role === 'player') this.broadcast(code, { t: 'sheet', memberId: member.id, sheet: sheets[member.id] }, (o) => o.member?.role === 'gm');
  }

  /** False once shutdown started. */
  get accepting() { return !this.closing; }

  close() { this.joins.stop(); this.failedJoins.stop(); this.closing = true; for (const ws of this.wss.clients) ws.terminate(); this.wss.close(); }
}
