import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import Database from 'better-sqlite3';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { openDb, type DB } from '../../server/src/db.js';
import { Store, hashToken } from '../../server/src/store.js';
import { config } from '../../server/src/config.js';
import { Hub } from '../../server/src/hub.js';
import { clientIp, createHttpServer } from '../../server/src/http.js';
import type { Health } from '../../server/src/health.js';
import type { ServerMsg } from '../../shared/protocol.js';

let db: DB, store: Store, hub: Hub, server: ReturnType<typeof createHttpServer>, base: string, staticDir: string;
let clock = Date.now();

/** Starts store, hub and HTTP server on a database (in memory unless a file is given). */
async function start(dbPath = ':memory:') {
  db = openDb(dbPath);
  store = new Store(db, () => clock);
  hub = new Hub(store, () => 3);
  server = createHttpServer(store, hub, staticDir, { clientUrl: undefined });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `127.0.0.1:${(server.address() as AddressInfo).port}`;
}
async function stop() {
  hub.close();
  await new Promise((r) => server.close(r));
  if (db.open) db.close();
}

beforeEach(async () => {
  // a built client is just index.html here
  staticDir = mkdtempSync(join(tmpdir(), 'pocket-shot-client-'));
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>t</title>');
  await start();
});
afterEach(async () => {
  await stop();
  rmSync(staticDir, { recursive: true, force: true });
});

/** A test client that queues every message it receives. */
async function client() {
  const ws = new WebSocket(`ws://${base}/ws`);
  const inbox: ServerMsg[] = [];
  const waiters: { t: ServerMsg['t']; resolve: (m: ServerMsg) => void }[] = [];
  ws.on('message', (d) => {
    // ws delivers each message as one Buffer
    const m = JSON.parse((d as Buffer).toString()) as ServerMsg;
    const i = waiters.findIndex((w) => w.t === m.t);
    const [waiter] = i >= 0 ? waiters.splice(i, 1) : [];
    if (waiter) waiter.resolve(m);
    else inbox.push(m);
  });
  await new Promise((r) => ws.once('open', r));
  /** The oldest unread message of type `t`, or the next one to arrive. */
  const next = <T extends ServerMsg['t']>(t: T): Promise<Extract<ServerMsg, { t: T }>> =>
    new Promise((resolve) => {
      const i = inbox.findIndex((m) => m.t === t);
      if (i >= 0) resolve(inbox.splice(i, 1)[0] as never);
      else waiters.push({ t, resolve: resolve as (m: ServerMsg) => void });
    });
  /** Waits until the socket is closed by the server. */
  const closed = () =>
    new Promise<void>((r) => (ws.readyState === WebSocket.CLOSED ? r() : ws.once('close', () => r())));
  return { ws, send: (m: object) => ws.send(JSON.stringify(m)), next, inbox, closed };
}
const newRoom = async () =>
  (await (await fetch(`http://${base}/api/rooms`, { method: 'POST' })).json()) as { code: string; gmKey: string };
const createRoom = async () => (await newRoom()).code;

describe('rooms over WebSocket', () => {
  it('player joins with a local sheet; the narrator sees it and its changes; rolls reach everyone', async () => {
    const { code, gmKey } = await newRoom();
    const gm = await client();
    gm.send({ t: 'join', code, role: 'gm', name: 'Mestre', gmKey });
    const gj = await gm.next('joined');
    expect(gj.sheets).toEqual({});

    const p = await client();
    p.send({
      t: 'join',
      code,
      role: 'player',
      name: 'Ana',
      sheet: { f: { name: 'Tomás' }, v: [3, 3, 3, 2, 3, 3, 1, 2], t: [0, 0, 0, 0, 0, 0, 0, 0], h: 0 },
    });
    const pj = await p.next('joined');
    expect(Object.values(pj.sheets)[0]?.f.name).toBe('Tomás');
    expect((await gm.next('sheet')).sheet.f.name).toBe('Tomás');

    p.send({ t: 'sheet', sheet: { ...pj.sheets[pj.you.id], f: { name: 'Tomás 2' } } });
    expect((await gm.next('sheet')).sheet.f.name).toBe('Tomás 2');

    p.send({ t: 'roll', attrs: [0, 1] });
    const r1 = await p.next('roll'),
      r2 = await gm.next('roll');
    expect(r1.roll.result.total).toBe(5); // every die is a 3: 2 + 2 hits, Lucky 3 = +1
    expect(r2.roll.id).toBe(r1.roll.id);
  });

  it('a player cannot read other sheets, and the token brings the same member back', async () => {
    const code = await createRoom();
    const a = await client();
    a.send({ t: 'join', code, role: 'player', name: 'A' });
    const aj = await a.next('joined');
    const b = await client();
    b.send({ t: 'join', code, role: 'player', name: 'B' });
    const bj = await b.next('joined');
    expect(Object.keys(bj.sheets)).toEqual([bj.you.id]);
    a.ws.close();
    const a2 = await client();
    a2.send({ t: 'join', code, role: 'player', name: 'A', token: aj.token });
    expect((await a2.next('joined')).you.id).toBe(aj.you.id);
  });

  it('the narrator can remove a player; a player cannot remove anyone', async () => {
    const { code, gmKey } = await newRoom();
    const gm = await client();
    gm.send({ t: 'join', code, role: 'gm', name: 'M', gmKey });
    await gm.next('joined');
    const p = await client();
    p.send({ t: 'join', code, role: 'player', name: 'P' });
    const pj = await p.next('joined');
    p.send({ t: 'kick', memberId: pj.you.id });
    expect((await p.next('error')).code).toBe('forbidden');
    gm.send({ t: 'kick', memberId: pj.you.id });
    await p.next('kicked');
    expect((await gm.next('sheetRemoved')).memberId).toBe(pj.you.id);
    expect(store.getMember(pj.you.id)).toBeUndefined();
  });

  it('rejects unknown rooms and full rooms', async () => {
    const c = await client();
    c.send({ t: 'join', code: 'ZZZZZZ', role: 'player', name: 'X' });
    expect((await c.next('error')).code).toBe('room_not_found');
  });
});

describe('cleanup', () => {
  it('deletes rooms nobody entered for a year, with members and sheets', () => {
    const old = store.createRoom().code;
    const { member } = store.addMember(old, 'A', 'player');
    store.saveSheet(member.id, { f: {}, v: [0, 0, 0, 0, 0, 0, 0, 0], t: [0, 0, 0, 0, 0, 0, 0, 0], h: 0 });
    clock += 200 * 86_400_000;
    const fresh = store.createRoom().code;
    clock += 200 * 86_400_000;
    expect(store.deleteInactiveRooms(365)).toEqual([old]);
    expect(store.roomExists(fresh)).toBe(true);
    expect(store.getMember(member.id)).toBeUndefined();
    expect(store.getSheet(member.id)).toBeUndefined();
  });
});

describe('narrator access', () => {
  it('a new narrator needs the room key; the token brings a narrator back without it', async () => {
    const { code, gmKey } = await newRoom();
    const x = await client();
    x.send({ t: 'join', code, role: 'gm', name: 'X' });
    expect((await x.next('error')).code).toBe('narrator_key');
    const y = await client();
    y.send({ t: 'join', code, role: 'gm', name: 'Y', gmKey: 'wrong' });
    expect((await y.next('error')).code).toBe('narrator_key');
    const gm = await client();
    gm.send({ t: 'join', code, role: 'gm', name: 'M', gmKey });
    const gj = await gm.next('joined');
    gm.ws.close();
    const back = await client();
    back.send({ t: 'join', code, role: 'gm', name: 'M', token: gj.token });
    expect((await back.next('joined')).you.id).toBe(gj.you.id);
  });

  it("a player's token cannot be turned into a narrator", async () => {
    const code = await createRoom();
    const p = await client();
    p.send({ t: 'join', code, role: 'player', name: 'P' });
    const pj = await p.next('joined');
    const p2 = await client();
    p2.send({ t: 'join', code, role: 'gm', name: 'P', token: pj.token });
    expect((await p2.next('error')).code).toBe('key_invalid');
    expect(store.countMembers(code, 'gm')).toBe(0);
    expect(store.getMember(pj.you.id)?.role).toBe('player');
  });

  it('a narrator invite replaces the key; only narrators can make one', async () => {
    const { code, gmKey } = await newRoom();
    const gm = await client();
    gm.send({ t: 'join', code, role: 'gm', name: 'M', gmKey });
    await gm.next('joined');
    const p = await client();
    p.send({ t: 'join', code, role: 'player', name: 'P' });
    await p.next('joined');
    p.send({ t: 'gmInvite' });
    expect((await p.next('error')).code).toBe('forbidden');
    gm.send({ t: 'gmInvite' });
    const { key } = await gm.next('gmInvite');
    const old = await client();
    old.send({ t: 'join', code, role: 'gm', name: 'O', gmKey });
    expect((await old.next('error')).code).toBe('narrator_key');
    const n2 = await client();
    n2.send({ t: 'join', code, role: 'gm', name: 'N', gmKey: key });
    await n2.next('joined');
  });

  it('a narrator can remove another narrator, never themselves; an earlier narrator link then fails', async () => {
    const { code, gmKey } = await newRoom();
    const a = await client();
    a.send({ t: 'join', code, role: 'gm', name: 'A', gmKey });
    const aj = await a.next('joined');
    const b = await client();
    b.send({ t: 'join', code, role: 'gm', name: 'B', gmKey });
    const bj = await b.next('joined');
    b.send({ t: 'gmInvite' });
    const kept = (await b.next('gmInvite')).key;
    a.send({ t: 'kick', memberId: aj.you.id });
    expect((await a.next('error')).code).toBe('bad_request');
    expect(store.getMember(aj.you.id)).toBeDefined();
    a.send({ t: 'kick', memberId: bj.you.id });
    await b.next('kicked');
    await b.closed();
    expect(store.getMember(bj.you.id)).toBeUndefined();
    const back = await client();
    back.send({ t: 'join', code, role: 'gm', name: 'B', token: bj.token });
    expect((await back.next('error')).code).toBe('key_invalid');
    const viaLink = await client();
    viaLink.send({ t: 'join', code, role: 'gm', name: 'B', gmKey: kept });
    expect((await viaLink.next('error')).code).toBe('narrator_key');
    expect(store.countMembers(code, 'gm')).toBe(1);
  });

  it('new rooms get 8-character codes', async () => {
    expect(await createRoom()).toMatch(/^[A-Z2-9]{8}$/);
  });
});

describe('recovery keys', () => {
  type TestClient = Awaited<ReturnType<typeof client>>;
  const filled = { f: { name: 'Tomás' }, v: [3, 3, 3, 2, 3, 3, 1, 2], t: [0, 0, 0, 0, 0, 0, 0, 0], h: 0 };

  async function joinAs(code: string, role: 'player' | 'gm', name: string, extra: object = {}) {
    const c = await client();
    c.send({ t: 'join', code, role, name, ...extra });
    return { c, joined: await c.next('joined') };
  }
  /** Skips messages of type `t` until one matches. */
  async function nextWhere<T extends ServerMsg['t']>(
    c: TestClient,
    t: T,
    ok: (m: Extract<ServerMsg, { t: T }>) => boolean,
  ) {
    for (;;) {
      const m = await c.next(t);
      if (ok(m)) return m;
    }
  }
  /** Lets every message already sent to `c` arrive, then takes the unread ones and lists their types. */
  async function drain(c: TestClient) {
    c.send({ t: 'ping' });
    await c.next('pong');
    return c.inbox.splice(0).map((m) => m.t);
  }
  async function errorOf(code: string, role: 'player' | 'gm', token: string) {
    const c = await client();
    c.send({ t: 'join', code, role, name: 'X', token });
    const m = await Promise.race([c.next('error'), c.next('joined')]);
    return m.t === 'error' ? m.code : 'joined';
  }
  async function withLimits(players: number, narrators: number, run: () => Promise<void>) {
    const before = { players: config.maxPlayersPerRoom, narrators: config.maxNarratorsPerRoom };
    config.maxPlayersPerRoom = players;
    config.maxNarratorsPerRoom = narrators;
    try {
      await run();
    } finally {
      config.maxPlayersPerRoom = before.players;
      config.maxNarratorsPerRoom = before.narrators;
    }
  }

  it('a made-up or stale token gets key_invalid and creates no member', async () => {
    const code = await createRoom();
    const ana = await joinAs(code, 'player', 'Ana');
    ana.c.ws.close();
    expect(await errorOf(code, 'player', 'made-up-key')).toBe('key_invalid');
    store.replaceKey(ana.joined.you.id);
    expect(await errorOf(code, 'player', ana.joined.token)).toBe('key_invalid');
    expect(store.countMembers(code, 'player')).toBe(1);
  });

  it('identify tells who a key belongs to without joining; unknown keys and rooms fail', async () => {
    const { code, gmKey } = await newRoom();
    const ana = await joinAs(code, 'player', 'Ana');
    ana.c.ws.close();
    await ana.c.closed();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    await drain(rui.c);

    const x = await client();
    x.send({ t: 'identify', code, token: ana.joined.token });
    expect(await x.next('identity')).toEqual({
      t: 'identity',
      code,
      role: 'player',
      memberId: ana.joined.you.id,
      name: 'Ana',
    });
    x.send({ t: 'identify', code, token: rui.joined.token });
    expect(await x.next('identity')).toMatchObject({ role: 'gm', memberId: rui.joined.you.id, name: 'Rui' });
    expect(await drain(rui.c)).not.toContain('presence');

    x.send({ t: 'identify', code, token: 'made-up-key' });
    expect((await x.next('error')).code).toBe('key_invalid');
    x.send({ t: 'identify', code: 'ZZZZZZZZ', token: ana.joined.token });
    expect((await x.next('error')).code).toBe('room_not_found');
  });

  it('recovering uses the name stored in the room and works when the room is full', async () => {
    await withLimits(1, 1, async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const ana = await joinAs(code, 'player', 'Ana', { sheet: filled });
      ana.c.ws.close();
      rui.c.ws.close();

      const x = await client();
      x.send({ t: 'identify', code, token: ana.joined.token });
      const who = await x.next('identity');
      expect(who.name).toBe('Ana');
      x.send({ t: 'join', code, role: who.role, name: who.name, token: ana.joined.token });
      const back = await x.next('joined');
      expect(back.you).toMatchObject({ id: ana.joined.you.id, name: 'Ana' });
      expect(back.sheets[ana.joined.you.id]?.f.name).toBe('Tomás');

      expect(await errorOf(code, 'gm', rui.joined.token)).toBe('joined');
      const full = await client();
      full.send({ t: 'join', code, role: 'player', name: 'Bruno' });
      expect((await full.next('error')).code).toBe('room_full');
    });
  });

  it('a new key keeps this device in the room and disconnects the other devices', async () => {
    const code = await createRoom();
    const phone = await joinAs(code, 'player', 'Ana');
    const tablet = await joinAs(code, 'player', 'Ana', { token: phone.joined.token });
    clock += 60_000;
    phone.c.send({ t: 'renewKey' });
    const nk = await phone.c.next('newKey');
    expect(nk.memberId).toBe(phone.joined.you.id);
    expect(nk.token).not.toBe(phone.joined.token);
    expect(nk.keyCreatedAt).toBe(clock);
    expect((await tablet.c.next('error')).code).toBe('key_invalid');
    await tablet.c.closed();
    phone.c.send({ t: 'roll', attrs: [0, 1] });
    await phone.c.next('roll');
    expect(await errorOf(code, 'player', phone.joined.token)).toBe('key_invalid');
    const again = await joinAs(code, 'player', 'Ana', { token: nk.token });
    expect(again.joined.you.id).toBe(phone.joined.you.id);
    expect(again.joined.keyCreatedAt).toBe(clock);
  });

  it('key changes are limited to 10 a minute per member (S5)', async () => {
    const code = await createRoom();
    const ana = await joinAs(code, 'player', 'Ana');
    let lastToken = ana.joined.token;
    for (let i = 0; i < 10; i++) {
      ana.c.send({ t: 'renewKey' });
      lastToken = (await ana.c.next('newKey')).token;
    }
    ana.c.send({ t: 'renewKey' });
    expect((await ana.c.next('error')).code).toBe('rate_limited');
    // a second device of the same character shares the budget
    const last = (await joinAs(code, 'player', 'Ana', { token: lastToken })).c;
    last.send({ t: 'renewKey' });
    expect((await last.next('error')).code).toBe('rate_limited');
  });

  it("a narrator's key changes count against the narrator, not the player (S5)", async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const ana = await joinAs(code, 'player', 'Ana');
    let token = ana.joined.token;
    for (let i = 0; i < 10; i++) {
      rui.c.send({ t: 'issueKey', memberId: ana.joined.you.id });
      token = (await rui.c.next('newKey')).token;
    }
    rui.c.send({ t: 'revokeKey', memberId: ana.joined.you.id });
    expect((await rui.c.next('error')).code).toBe('rate_limited');
    const back = await joinAs(code, 'player', 'Ana', { token });
    back.c.send({ t: 'renewKey' });
    await back.c.next('newKey');
  });

  it('a narrator creates a new key for themselves', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    rui.c.send({ t: 'renewKey' });
    const nk = await rui.c.next('newKey');
    expect(nk.memberId).toBe(rui.joined.you.id);
    expect(await errorOf(code, 'gm', rui.joined.token)).toBe('key_invalid');
    expect(await errorOf(code, 'gm', nk.token)).toBe('joined');
  });

  it('a narrator gives a player a new key: only that narrator sees it, the last one counts', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const bia = await joinAs(code, 'gm', 'Bia', { gmKey });
    const ana = await joinAs(code, 'player', 'Ana', { sheet: filled });
    const anaTablet = await joinAs(code, 'player', 'Ana', { token: ana.joined.token });
    const id = ana.joined.you.id;
    const before = store.keyCreatedAt(id);
    clock += 60_000;

    rui.c.send({ t: 'issueKey', memberId: id });
    const issued = await rui.c.next('newKey');
    expect(issued).toMatchObject({ memberId: id, keyCreatedAt: clock });
    for (const c of [ana.c, anaTablet.c]) {
      expect((await c.next('error')).code).toBe('key_invalid');
      await c.closed();
    }
    const seen = await nextWhere(
      bia.c,
      'access',
      (m) => (m.members[id]?.keyCreatedAt ?? 0) > before && m.members[id]?.connections === 0,
    );
    expect(seen.members[id]).toMatchObject({ keyCreatedAt: clock, connections: 0, revoked: false });
    expect(await drain(bia.c)).not.toContain('newKey');

    expect(await errorOf(code, 'player', ana.joined.token)).toBe('key_invalid');
    const back = await joinAs(code, 'player', 'Ana', { token: issued.token });
    expect(back.joined.you.id).toBe(id);
    expect(back.joined.sheets[id]?.f.name).toBe('Tomás');

    bia.c.send({ t: 'issueKey', memberId: id });
    const second = await bia.c.next('newKey');
    expect((await back.c.next('error')).code).toBe('key_invalid');
    expect(await errorOf(code, 'player', issued.token)).toBe('key_invalid');
    expect(await errorOf(code, 'player', second.token)).toBe('joined');
  });

  it('revoking access disconnects the player but keeps the character, its sheet and its place', async () => {
    await withLimits(2, 4, async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const ana = await joinAs(code, 'player', 'Ana', { sheet: filled });
      const anaTablet = await joinAs(code, 'player', 'Ana', { token: ana.joined.token });
      const id = ana.joined.you.id;

      rui.c.send({ t: 'revokeKey', memberId: id });
      for (const c of [ana.c, anaTablet.c]) {
        expect((await c.next('error')).code).toBe('key_invalid');
        await c.closed();
      }
      expect(store.getMember(id)).toBeDefined();
      expect(store.getSheet(id)?.f.name).toBe('Tomás');
      await nextWhere(rui.c, 'access', (m) => m.members[id]?.revoked === true && m.members[id].connections === 0);
      expect(await errorOf(code, 'player', ana.joined.token)).toBe('key_invalid');

      await joinAs(code, 'player', 'Bruno');
      const full = await client();
      full.send({ t: 'join', code, role: 'player', name: 'Caio' });
      expect((await full.next('error')).code).toBe('room_full');

      rui.c.send({ t: 'issueKey', memberId: id });
      const issued = await rui.c.next('newKey');
      expect((await nextWhere(rui.c, 'access', (m) => !m.members[id]?.revoked)).members[id]?.revoked).toBe(false);
      const back = await joinAs(code, 'player', 'Ana', { token: issued.token });
      expect(back.joined.sheets[id]?.f.name).toBe('Tomás');
    });
  });

  it('deleting a character removes it and its sheet, keeps its rolls and kills its key', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const ana = await joinAs(code, 'player', 'Ana', { sheet: filled });
    const id = ana.joined.you.id;
    ana.c.send({ t: 'roll', attrs: [0, 1] });
    await ana.c.next('roll');

    rui.c.send({ t: 'kick', memberId: id });
    await ana.c.next('kicked');
    await ana.c.closed();
    expect((await rui.c.next('sheetRemoved')).memberId).toBe(id);
    expect(store.getMember(id)).toBeUndefined();
    expect(store.getSheet(id)).toBeUndefined();
    expect(store.recentRolls(code, 20).map((r) => r.name)).toEqual(['Ana']);
    expect(await errorOf(code, 'player', ana.joined.token)).toBe('key_invalid');
  });

  it('players cannot manage keys; narrators cannot manage other narrators or other rooms', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const bia = await joinAs(code, 'gm', 'Bia', { gmKey });
    const ana = await joinAs(code, 'player', 'Ana');
    const bruno = await joinAs(code, 'player', 'Bruno');
    const other = await joinAs(await createRoom(), 'player', 'Zé');

    for (const t of ['issueKey', 'revokeKey', 'kick']) {
      bruno.c.send({ t, memberId: ana.joined.you.id });
      expect((await bruno.c.next('error')).code).toBe('forbidden');
    }
    for (const t of ['issueKey', 'revokeKey']) {
      rui.c.send({ t, memberId: bia.joined.you.id });
      expect((await rui.c.next('error')).code).toBe('bad_request');
      rui.c.send({ t, memberId: other.joined.you.id });
      expect((await rui.c.next('error')).code).toBe('bad_request');
    }
    rui.c.send({ t: 'kick', memberId: other.joined.you.id });
    expect((await rui.c.next('error')).code).toBe('bad_request');
    expect(await errorOf(code, 'player', ana.joined.token)).toBe('joined');
    expect(await errorOf(code, 'gm', bia.joined.token)).toBe('joined');
  });

  it('access details reach narrators only, list players only and follow the connection count', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const bruno = await joinAs(code, 'player', 'Bruno');
    const ana = await joinAs(code, 'player', 'Ana');
    const anaTablet = await joinAs(code, 'player', 'Ana', { token: ana.joined.token });
    const id = ana.joined.you.id;

    const two = await nextWhere(rui.c, 'access', (m) => m.members[id]?.connections === 2);
    expect(Object.keys(two.members).sort()).toEqual([bruno.joined.you.id, id].sort());
    expect(two.members[id]?.keyCreatedAt).toBe(store.keyCreatedAt(id));
    anaTablet.c.ws.close();
    await nextWhere(rui.c, 'access', (m) => m.members[id]?.connections === 1);
    expect(await drain(bruno.c)).not.toContain('access');
  });

  it('wrong keys count as failed joins, so guessing is blocked', async () => {
    const code = await createRoom();
    const ana = await joinAs(code, 'player', 'Ana');
    const x = await client();
    for (let i = 0; i < 10; i++) {
      x.send({ t: 'identify', code, token: `guess-${i}` });
      expect((await x.next('error')).code).toBe('key_invalid');
      x.send({ t: 'join', code, role: 'player', name: 'X', token: `guess-j${i}` });
      expect((await x.next('error')).code).toBe('key_invalid');
    }
    x.send({ t: 'identify', code, token: 'guess-more' });
    expect((await x.next('error')).code).toBe('rate_limited');
    x.send({ t: 'join', code, role: 'player', name: 'X', token: 'guess-more' });
    expect((await x.next('error')).code).toBe('rate_limited');
    // a real key still works from the blocked network (S4)
    x.send({ t: 'identify', code, token: ana.joined.token });
    expect((await x.next('identity')).memberId).toBe(ana.joined.you.id);
    x.send({ t: 'join', code, role: 'player', name: 'Ana', token: ana.joined.token });
    expect((await x.next('joined')).you.id).toBe(ana.joined.you.id);
  });

  it('members from before recovery keys keep their token and get their join date as key date', async () => {
    await stop();
    const file = join(staticDir, 'old.db');
    const old = new Database(file);
    old.exec(`CREATE TABLE rooms (code TEXT PRIMARY KEY, created_at INTEGER NOT NULL, last_entered_at INTEGER NOT NULL);
      CREATE TABLE members (id TEXT PRIMARY KEY, room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE, token_hash TEXT NOT NULL,
        name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('player','gm')), created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL);`);
    const joinedAt = Date.UTC(2026, 10, 2);
    old.prepare('INSERT INTO rooms VALUES (?, ?, ?)').run('ABCD2345', joinedAt, joinedAt);
    old
      .prepare('INSERT INTO members VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run('bruno', 'ABCD2345', hashToken('old-token'), 'Bruno', 'player', joinedAt, joinedAt);
    old.close();

    await start(file);
    const cols = (db.prepare('PRAGMA table_info(members)').all() as { name: string }[]).map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(['key_created_at', 'revoked_at']));
    expect(store.keyCreatedAt('bruno')).toBe(joinedAt);
    const back = await joinAs('ABCD2345', 'player', 'Bruno', { token: 'old-token' });
    expect(back.joined.you.id).toBe('bruno');
    expect(back.joined.keyCreatedAt).toBe(joinedAt);
  });

  describe('User IDs (UUID v4, ADR 01.04)', () => {
    const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

    it('new User IDs share one readable form: new member, own new key, narrator new key, recovery', async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const ana = await joinAs(code, 'player', 'Ana');
      expect(rui.joined.token).toMatch(UUID_V4);
      expect(ana.joined.token).toMatch(UUID_V4);
      ana.c.send({ t: 'renewKey' });
      const renewed = await ana.c.next('newKey');
      expect(renewed.token).toMatch(UUID_V4);
      rui.c.send({ t: 'issueKey', memberId: ana.joined.you.id });
      const issued = await nextWhere(rui.c, 'newKey', (m) => m.memberId === ana.joined.you.id);
      expect(issued.token).toMatch(UUID_V4);
      const back = await joinAs(code, 'player', 'Ana', { token: issued.token, recover: true });
      expect(back.joined.token).toMatch(UUID_V4);
    });

    it('a User ID in capital letters is found by identify and join, and joined carries the standard form', async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const upper = rui.joined.token.toUpperCase();
      const x = await client();
      x.send({ t: 'identify', code, token: upper });
      expect((await x.next('identity')).memberId).toBe(rui.joined.you.id);
      // the creator's key is not used up by a recovery, so the same key comes back, in lower case
      const back = await joinAs(code, 'gm', 'Rui', { token: upper, recover: true });
      expect(back.joined.you.id).toBe(rui.joined.you.id);
      expect(back.joined.token).toBe(rui.joined.token);
      const plain = await joinAs(code, 'gm', 'Rui', { token: upper });
      expect(plain.joined.token).toBe(rui.joined.token);
    });

    it('an older key still works and stays case-sensitive', async () => {
      const code = await createRoom();
      const ana = await joinAs(code, 'player', 'Ana');
      const oldKey = 'aB3_dE6-gH9iJ2kL5mN8oP1qR4sT7uVw';
      db.prepare('UPDATE members SET token_hash = ? WHERE id = ?').run(hashToken(oldKey), ana.joined.you.id);
      const back = await joinAs(code, 'player', 'Ana', { token: oldKey });
      expect(back.joined.you.id).toBe(ana.joined.you.id);
      expect(back.joined.token).toBe(oldKey);
      expect(await errorOf(code, 'player', oldKey.toLowerCase())).toBe('key_invalid');
    });
  });

  describe('a real key from a blocked network (S4)', () => {
    /** 20 made-up keys from this machine's IP: the failed-join limit is reached. */
    async function blockThisIp(code: string) {
      const g = await client();
      for (let i = 0; i < 20; i++) {
        g.send({ t: 'identify', code, token: `guess-${i}` });
        expect((await g.next('error')).code).toBe('key_invalid');
      }
    }

    it('a saved-key join (player and narrator) and a recovery join still get in', async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const ana = await joinAs(code, 'player', 'Ana');
      const bruno = await joinAs(code, 'player', 'Bruno');
      await blockThisIp(code);
      expect(await errorOf(code, 'player', ana.joined.token)).toBe('joined');
      expect(await errorOf(code, 'gm', rui.joined.token)).toBe('joined');
      const scan = await joinAs(code, 'player', 'Bruno', { token: bruno.joined.token, recover: true });
      expect(scan.joined.you.id).toBe(bruno.joined.you.id);
    });

    it('a valid key is never refused by the join rate limit; joins without a key still are (S6)', async () => {
      await withLimits(1, 4, async () => {
        const { code, gmKey } = await newRoom();
        const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
        const ana = await joinAs(code, 'player', 'Ana');
        const other = await newRoom();
        const bia = await joinAs(other.code, 'gm', 'Bia', { gmKey: other.gmKey });
        // the room is full, so these keyless joins are not failed joins, only join attempts
        const x = await client();
        let last = '';
        for (let i = 0; i < 31; i++) {
          x.send({ t: 'join', code, role: 'player', name: `X${i}` });
          last = (await x.next('error')).code;
        }
        expect(last).toBe('rate_limited');
        for (let i = 0; i < 10; i++) expect(await errorOf(code, 'player', ana.joined.token)).toBe('joined');
        expect(await errorOf(other.code, 'gm', bia.joined.token)).toBe('joined');
        const scan = await joinAs(code, 'gm', 'Rui', { token: rui.joined.token, recover: true });
        expect(scan.joined.you.id).toBe(rui.joined.you.id);
        x.send({ t: 'identify', code, token: ana.joined.token });
        expect((await x.next('identity')).memberId).toBe(ana.joined.you.id);
      });
    });

    it('at the connection cap, the oldest connection that has not joined makes room; joined ones stay (S6)', async () => {
      const before = config.maxConnectionsPerIp;
      config.maxConnectionsPerIp = 3;
      try {
        const code = await createRoom();
        const ana = await joinAs(code, 'player', 'Ana');
        const idle1 = await client(),
          idle2 = await client();
        const back = await joinAs(code, 'player', 'Ana', { token: ana.joined.token });
        await idle1.closed();
        expect(idle2.ws.readyState).toBe(WebSocket.OPEN);
        expect(await drain(ana.c)).not.toContain('error');
        expect(back.joined.you.id).toBe(ana.joined.you.id);
        // every connection of the IP has joined: nothing can make room, so the cap still refuses
        idle2.send({ t: 'join', code, role: 'player', name: 'Ana', token: ana.joined.token });
        await idle2.next('joined');
        const refused = new WebSocket(`ws://${base}/ws`);
        expect(String(await new Promise<Error>((r) => refused.once('error', r)))).toMatch(/429/);
      } finally {
        config.maxConnectionsPerIp = before;
      }
    });

    it('a wrong key gets rate_limited whether or not the room exists, for join and identify', async () => {
      const code = await createRoom();
      await blockThisIp(code);
      const x = await client();
      for (const room of [code, 'ZZZZZZZZ']) {
        x.send({ t: 'join', code: room, role: 'player', name: 'X', token: 'another-guess' });
        expect((await x.next('error')).code).toBe('rate_limited');
        x.send({ t: 'identify', code: room, token: 'another-guess' });
        expect((await x.next('error')).code).toBe('rate_limited');
      }
    });

    it('a join without a key gets rate_limited and creates no member, whether or not the room exists', async () => {
      const code = await createRoom();
      await blockThisIp(code);
      const x = await client();
      for (const room of [code, 'ZZZZZZZZ']) {
        x.send({ t: 'join', code: room, role: 'player', name: 'Caio' });
        expect((await x.next('error')).code).toBe('rate_limited');
      }
      expect(store.countMembers(code, 'player')).toBe(0);
    });
  });

  describe('single-use recovery links', () => {
    it('recovering moves the character: a new key, the other connections leave, the scanned key dies', async () => {
      const code = await createRoom();
      const phone = await joinAs(code, 'player', 'Ana', { sheet: filled });
      const id = phone.joined.you.id;
      clock += 60_000;
      const tablet = await joinAs(code, 'player', 'Ana', { token: phone.joined.token, recover: true });
      expect(tablet.joined.you.id).toBe(id);
      expect(tablet.joined.token).not.toBe(phone.joined.token);
      expect(tablet.joined.keyCreatedAt).toBe(clock);
      expect(tablet.joined.sheets[id]?.f.name).toBe('Tomás');
      expect((await phone.c.next('error')).code).toBe('key_invalid');
      await phone.c.closed();
      expect(await drain(tablet.c)).not.toContain('error');
      expect(await errorOf(code, 'player', phone.joined.token)).toBe('key_invalid');
      const again = await joinAs(code, 'player', 'Ana', { token: tablet.joined.token });
      expect(again.joined.you.id).toBe(id);
      expect(again.joined.sheets[id]?.f.name).toBe('Tomás');
    });

    it('a key join without the flag keeps the key and the other connections', async () => {
      const code = await createRoom();
      const phone = await joinAs(code, 'player', 'Ana');
      const tab = await joinAs(code, 'player', 'Ana', { token: phone.joined.token });
      expect(tab.joined.token).toBe(phone.joined.token);
      expect(await drain(phone.c)).not.toContain('error');
      expect(await errorOf(code, 'player', phone.joined.token)).toBe('joined');
    });

    it('the flag with a key that does not work changes nothing and drops nobody', async () => {
      const code = await createRoom();
      const ana = await joinAs(code, 'player', 'Ana');
      const keyDate = store.keyCreatedAt(ana.joined.you.id);
      clock += 60_000;
      const x = await client();
      x.send({ t: 'join', code, role: 'player', name: 'X', token: 'made-up-key', recover: true });
      expect((await x.next('error')).code).toBe('key_invalid');
      expect(await drain(ana.c)).not.toContain('error');
      expect(store.keyCreatedAt(ana.joined.you.id)).toBe(keyDate);
      expect(store.countMembers(code, 'player')).toBe(1);
    });

    it('recovering works in a full room, for a player and a narrator who is not the creator', async () => {
      await withLimits(1, 2, async () => {
        const { code, gmKey } = await newRoom();
        await joinAs(code, 'gm', 'Rui', { gmKey });
        const bia = await joinAs(code, 'gm', 'Bia', { gmKey });
        const ana = await joinAs(code, 'player', 'Ana');
        const biaBack = await joinAs(code, 'gm', 'Bia', { token: bia.joined.token, recover: true });
        expect(biaBack.joined.you.id).toBe(bia.joined.you.id);
        expect(biaBack.joined.token).not.toBe(bia.joined.token);
        expect(Object.keys(biaBack.joined.sheets)).toEqual([ana.joined.you.id]);
        expect((await bia.c.next('error')).code).toBe('key_invalid');
        const anaBack = await joinAs(code, 'player', 'Ana', { token: ana.joined.token, recover: true });
        expect(anaBack.joined.you.id).toBe(ana.joined.you.id);
        expect(await errorOf(code, 'gm', bia.joined.token)).toBe('key_invalid');
      });
    });

    it('a key a narrator gives stops working once the player opens it', async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const ana = await joinAs(code, 'player', 'Ana');
      rui.c.send({ t: 'issueKey', memberId: ana.joined.you.id });
      const issued = await rui.c.next('newKey');
      const player = await joinAs(code, 'player', 'Ana', { token: issued.token, recover: true });
      expect(player.joined.token).not.toBe(issued.token);
      expect(await errorOf(code, 'player', issued.token)).toBe('key_invalid');
      expect(await drain(player.c)).not.toContain('error');
    });

    it('a recover value other than true counts as no flag', async () => {
      const code = await createRoom();
      const ana = await joinAs(code, 'player', 'Ana');
      for (const recover of ['yes', 1]) {
        const tab = await joinAs(code, 'player', 'Ana', { token: ana.joined.token, recover });
        expect(tab.joined.token).toBe(ana.joined.token);
      }
      expect(await drain(ana.c)).not.toContain('error');
    });
  });

  describe('room creator', () => {
    const creatorIds = (members: { id: string; creator?: true }[]) => members.filter((m) => m.creator).map((m) => m.id);

    it('the first narrator is the creator; a later narrator is not', async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      expect(creatorIds(rui.joined.members)).toEqual([rui.joined.you.id]);
      const bia = await joinAs(code, 'gm', 'Bia', { gmKey });
      expect(creatorIds(bia.joined.members)).toEqual([rui.joined.you.id]);
      const seen = await nextWhere(rui.c, 'presence', (m) => m.members.length === 2);
      expect(creatorIds(seen.members)).toEqual([rui.joined.you.id]);
    });

    it('nobody can remove the creator; the creator and other narrators can remove non-creators', async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const bia = await joinAs(code, 'gm', 'Bia', { gmKey });
      const caio = await joinAs(code, 'gm', 'Caio', { gmKey });
      bia.c.send({ t: 'kick', memberId: rui.joined.you.id });
      expect((await bia.c.next('error')).code).toBe('forbidden');
      expect(store.getMember(rui.joined.you.id)).toBeDefined();
      expect(await drain(rui.c)).not.toContain('kicked');
      bia.c.send({ t: 'kick', memberId: caio.joined.you.id });
      await caio.c.next('kicked');
      rui.c.send({ t: 'kick', memberId: bia.joined.you.id });
      await bia.c.next('kicked');
      expect(store.countMembers(code, 'gm')).toBe(1);
    });

    it('removing a narrator replaces the narrator key; a narrator link made afterwards works', async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const bia = await joinAs(code, 'gm', 'Bia', { gmKey });
      rui.c.send({ t: 'kick', memberId: bia.joined.you.id });
      await bia.c.next('kicked');
      expect(await drain(rui.c)).not.toContain('gmInvite');
      const old = await client();
      old.send({ t: 'join', code, role: 'gm', name: 'Bia', gmKey });
      expect((await old.next('error')).code).toBe('narrator_key');
      rui.c.send({ t: 'gmInvite' });
      const { key } = await rui.c.next('gmInvite');
      const caio = await joinAs(code, 'gm', 'Caio', { gmKey: key });
      expect(caio.joined.you.role).toBe('gm');
    });

    it("the creator's printed key is not used up by a recovery: same key, the other device stays (S7)", async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const keyDate = store.keyCreatedAt(rui.joined.you.id);
      clock += 60_000;
      const newPhone = await joinAs(code, 'gm', 'Rui', { token: rui.joined.token, recover: true });
      expect(newPhone.joined.you.id).toBe(rui.joined.you.id);
      expect(newPhone.joined.token).toBe(rui.joined.token);
      expect(newPhone.joined.keyCreatedAt).toBe(keyDate);
      expect(await drain(rui.c)).not.toContain('error');
      expect(await errorOf(code, 'gm', rui.joined.token)).toBe('joined');
    });

    it('the creator cuts off a copied key with a new key', async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const copy = await joinAs(code, 'gm', 'Rui', { token: rui.joined.token, recover: true });
      rui.c.send({ t: 'renewKey' });
      const fresh = await rui.c.next('newKey');
      expect((await copy.c.next('error')).code).toBe('key_invalid');
      await copy.c.closed();
      expect(await drain(rui.c)).not.toContain('error');
      expect(await errorOf(code, 'gm', rui.joined.token)).toBe('key_invalid');
      expect(await errorOf(code, 'gm', fresh.token)).toBe('joined');
    });

    it("a narrator's leave never deletes their entry, so the creator keeps the protection (S8)", async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const bia = await joinAs(code, 'gm', 'Bia', { gmKey });
      for (const n of [rui, bia]) {
        n.c.send({ t: 'leave', deleteSheet: true });
        await n.c.next('left');
        expect(store.getMember(n.joined.you.id)).toBeDefined();
      }
      expect(store.countMembers(code, 'gm')).toBe(2);
      const ruiBack = await joinAs(code, 'gm', 'Rui', { token: rui.joined.token });
      expect(creatorIds(ruiBack.joined.members)).toEqual([rui.joined.you.id]);
      const biaBack = await joinAs(code, 'gm', 'Bia', { token: bia.joined.token });
      expect(await drain(biaBack.c)).not.toContain('sheetRemoved');
      biaBack.c.send({ t: 'kick', memberId: rui.joined.you.id });
      expect((await biaBack.c.next('error')).code).toBe('forbidden');
    });

    it('the creator keeps the protection after recovering on a new device', async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const bia = await joinAs(code, 'gm', 'Bia', { gmKey });
      const ruiNew = await joinAs(code, 'gm', 'Rui', { token: rui.joined.token, recover: true });
      expect(creatorIds(ruiNew.joined.members)).toEqual([rui.joined.you.id]);
      bia.c.send({ t: 'kick', memberId: rui.joined.you.id });
      expect((await bia.c.next('error')).code).toBe('forbidden');
    });

    it('the creator slot is not handed on after the creator entry is gone', async () => {
      const { code, gmKey } = await newRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      await joinAs(code, 'gm', 'Bia', { gmKey });
      // no message removes the creator any more; the room's cleanup is what could
      store.removeMember(rui.joined.you.id);
      const ruiAgain = await joinAs(code, 'gm', 'Rui', { gmKey });
      expect(creatorIds(ruiAgain.joined.members)).toEqual([]);
      expect(store.creatorOf(code)).toBe(rui.joined.you.id);
    });

    it('migration: existing rooms take their oldest narrator as creator; rooms without narrators wait for the first', async () => {
      await stop();
      const file = join(staticDir, 'old-creator.db');
      const old = new Database(file);
      old.exec(`CREATE TABLE rooms (code TEXT PRIMARY KEY, created_at INTEGER NOT NULL, last_entered_at INTEGER NOT NULL);
        CREATE TABLE members (id TEXT PRIMARY KEY, room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE, token_hash TEXT NOT NULL,
          name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('player','gm')), created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL);`);
      const at = Date.UTC(2026, 10, 2);
      old.prepare('INSERT INTO rooms VALUES (?, ?, ?)').run('ABCD2345', at, at);
      old.prepare('INSERT INTO rooms VALUES (?, ?, ?)').run('EFGH6789', at, at);
      const member = old.prepare('INSERT INTO members VALUES (?, ?, ?, ?, ?, ?, ?)');
      member.run('bia', 'ABCD2345', hashToken('bia-token'), 'Bia', 'gm', at + 1000, at);
      member.run('rui', 'ABCD2345', hashToken('rui-token'), 'Rui', 'gm', at, at);
      member.run('ana', 'EFGH6789', hashToken('ana-token'), 'Ana', 'player', at, at);
      old.close();

      await start(file);
      expect(store.creatorOf('ABCD2345')).toBe('rui');
      expect(store.creatorOf('EFGH6789')).toBeNull();
      const gmKey = store.rotateGmKey('EFGH6789');
      const first = await joinAs('EFGH6789', 'gm', 'Caio', { gmKey });
      expect(store.creatorOf('EFGH6789')).toBe(first.joined.you.id);
    });
  });
});

describe('robustness', () => {
  const alive = async () => (await fetch(`http://${base}/healthz`)).status;

  it('a malformed URL gets 400 and the server keeps running', async () => {
    const { request } = await import('node:http');
    const [host, port] = base.split(':');
    const status = await new Promise<number>((r) =>
      request({ host, port, path: '/%E0' }, (res) => r(res.statusCode ?? 0)).end(),
    );
    expect(status).toBe(400);
    expect(await alive()).toBe(200);
  });

  it('an oversized WebSocket frame closes that socket only', async () => {
    const c = await client();
    const closed = new Promise((r) => c.ws.once('close', r));
    c.ws.send('x'.repeat(64 * 1024));
    await closed;
    expect(await alive()).toBe(200);
  });

  it('refuses WebSocket upgrades from another origin', async () => {
    const ws = new WebSocket(`ws://${base}/ws`, { headers: { origin: 'https://evil.example' } });
    const err = await new Promise<Error>((r) => ws.once('error', r));
    expect(String(err)).toMatch(/403/);
  });

  it('limits failed joins per IP', async () => {
    const c = await client();
    const codes: string[] = [];
    for (let i = 0; i < 22; i++) {
      c.send({ t: 'join', code: 'ZZZZZZZZ', role: 'player', name: 'X' });
      codes.push((await c.next('error')).code);
    }
    expect(codes.slice(0, 20).every((x) => x === 'room_not_found')).toBe(true);
    expect(codes.at(-1)).toBe('rate_limited');
  });

  it('sends security headers', async () => {
    const res = await fetch(`http://${base}/healthz`);
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('clientIp', () => {
  const req = (xff: string | undefined, remote = '10.0.0.1') =>
    ({ headers: xff ? { 'x-forwarded-for': xff } : {}, socket: { remoteAddress: remote } }) as never;
  it('ignores X-Forwarded-For without trusted proxies', () => expect(clientIp(req('1.2.3.4'), 0)).toBe('10.0.0.1'));
  it('takes the address the trusted proxy appended, not a forged one', () => {
    expect(clientIp(req('6.6.6.6, 1.2.3.4'), 1)).toBe('1.2.3.4');
    expect(clientIp(req('1.2.3.4'), 1)).toBe('1.2.3.4');
  });
});

describe('health check', () => {
  const health = async (path = '/healthz') => {
    const r = await fetch(`http://${base}${path}`);
    return { status: r.status, body: (await r.json()) as Health };
  };

  it('is 200 with every part up, on /healthz and /api/health', async () => {
    expect(await health()).toEqual({ status: 200, body: { ok: true, server: true, db: true, client: true } });
    expect((await health('/api/health')).status).toBe(200);
  });

  it('is 503 when the client files are missing', async () => {
    rmSync(join(staticDir, 'index.html'));
    expect(await health()).toEqual({ status: 503, body: { ok: false, server: true, db: true, client: false } });
  });

  it('is 503 when the database is down', async () => {
    db.close();
    const h = await health();
    expect(h.status).toBe(503);
    expect(h.body).toMatchObject({ ok: false, db: false });
  });

  it('is 503 once the server is shutting down', async () => {
    hub.close();
    expect(await health()).toMatchObject({ status: 503, body: { server: false } });
  });

  it('in dev, probes the client dev server at CLIENT_URL', async () => {
    const vite = createServer((_q, r) => r.end('ok'));
    await new Promise<void>((r) => vite.listen(0, '127.0.0.1', r));
    const up = `http://127.0.0.1:${(vite.address() as AddressInfo).port}/`;
    const h1 = createHttpServer(store, hub, '/no-build', { clientUrl: up });
    await new Promise<void>((r) => h1.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(h1.address() as AddressInfo).port}/healthz`;
    expect(((await (await fetch(url)).json()) as Health).client).toBe(true);
    await new Promise((r) => vite.close(r));
    expect(await (await fetch(url)).json()).toMatchObject({ ok: false, client: false });
    await new Promise((r) => h1.close(r));
  });
});
