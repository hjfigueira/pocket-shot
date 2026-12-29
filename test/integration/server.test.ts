import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import Database from 'better-sqlite3';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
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
  // one trusted proxy, so a test client can come from another address (X-Forwarded-For)
  server = createHttpServer(store, hub, staticDir, { clientUrl: undefined, trustProxy: 1 });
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

/** A test client that queues every message it receives; `ip` makes it come from another address. */
async function client(ip?: string) {
  const ws = new WebSocket(`ws://${base}/ws`, { headers: ip ? { 'x-forwarded-for': ip } : {} });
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

type TestClient = Awaited<ReturnType<typeof client>>;
type Role = 'player' | 'gm';
const filled = { f: { name: 'Tomás' }, v: [3, 3, 3, 2, 3, 3, 1, 2], t: [0, 0, 0, 0, 0, 0, 0, 0], h: 0 };
/** A User ID as a device makes it. */
const newId = () => randomUUID();

/** Joins and waits for 'joined'. `extra` carries the keys: `userId`, `token`, `adopt`, `gmKey`. */
async function joinAs(code: string, role: Role, name: string, extra: object = {}, ip?: string) {
  const c = await client(ip);
  c.send({ t: 'join', code, role, name, ...extra });
  return { c, joined: await c.next('joined') };
}
/** What a join answers: 'joined', or the error code. */
async function outcome(code: string, role: Role, keys: object) {
  const c = await client();
  c.send({ t: 'join', code, role, name: 'X', ...keys });
  const m = await Promise.race([c.next('error'), c.next('joined')]);
  return m.t === 'error' ? m.code : 'joined';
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
/** A member added straight to the store. */
function added(code: string, name: string, role: Role) {
  const member = store.addMember(code, name, role, newId());
  if (!member) throw new Error('not added');
  return member;
}
/** How many memberships, in any room, hold this User ID. */
const rowsWith = (token: string) =>
  (db.prepare('SELECT COUNT(*) n FROM members WHERE token_hash = ?').get(hashToken(token)) as { n: number }).n;

describe('rooms over WebSocket', () => {
  it('a player makes their sheet; the narrator sees it and its changes; rolls reach everyone', async () => {
    const { code, gmKey } = await newRoom();
    const gm = await joinAs(code, 'gm', 'Mestre', { userId: newId(), gmKey });
    expect(gm.joined.sheets).toEqual({});

    const p = await joinAs(code, 'player', 'Ana', { userId: newId() });
    expect(p.joined.sheets).toEqual({});
    p.c.send({ t: 'sheet', sheet: filled });
    expect((await gm.c.next('sheet')).sheet.f.name).toBe('Tomás');

    p.c.send({ t: 'sheet', sheet: { ...filled, f: { name: 'Tomás 2' } } });
    expect((await gm.c.next('sheet')).sheet.f.name).toBe('Tomás 2');

    p.c.send({ t: 'roll', attrs: [0, 1] });
    const r1 = await p.c.next('roll'),
      r2 = await gm.c.next('roll');
    expect(r1.roll.result.total).toBe(5); // every die is a 3: 2 + 2 hits, Lucky 3 = +1
    expect(r2.roll.id).toBe(r1.roll.id);
  });

  it('a player cannot read other sheets, and the User ID brings the same member back', async () => {
    const code = await createRoom();
    const aId = newId();
    const a = await joinAs(code, 'player', 'A', { userId: aId });
    a.c.send({ t: 'sheet', sheet: filled });
    const b = await joinAs(code, 'player', 'B', { userId: newId() });
    expect(b.joined.sheets).toEqual({});
    b.c.send({ t: 'sheet', sheet: filled });
    await drain(b.c);
    a.c.ws.close();
    const back = await joinAs(code, 'player', 'A', { userId: aId });
    expect(back.joined.you.id).toBe(a.joined.you.id);
    expect(Object.keys(back.joined.sheets)).toEqual([a.joined.you.id]);
  });

  it('the narrator can remove a player; a player cannot remove anyone', async () => {
    const { code, gmKey } = await newRoom();
    const gm = await joinAs(code, 'gm', 'M', { gmKey });
    const p = await joinAs(code, 'player', 'P');
    p.c.send({ t: 'kick', memberId: p.joined.you.id });
    expect((await p.c.next('error')).code).toBe('forbidden');
    gm.c.send({ t: 'kick', memberId: p.joined.you.id });
    await p.c.next('kicked');
    expect((await gm.c.next('sheetRemoved')).memberId).toBe(p.joined.you.id);
    expect(store.getMember(p.joined.you.id)).toBeUndefined();
  });

  it('rejects unknown rooms', async () => {
    expect(await outcome('ZZZZZZ', 'player', {})).toBe('room_not_found');
    expect(await outcome('ZZZZZZZZ', 'player', { userId: newId() })).toBe('room_not_found');
  });
});

describe('cleanup', () => {
  it('deletes rooms nobody entered for a year, with members and sheets', () => {
    const old = store.createRoom().code;
    const member = added(old, 'A', 'player');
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
  it('a new narrator needs the room key; the User ID brings a narrator back without it', async () => {
    const { code, gmKey } = await newRoom();
    expect(await outcome(code, 'gm', { userId: newId() })).toBe('narrator_key');
    expect(await outcome(code, 'gm', { userId: newId(), gmKey: 'wrong' })).toBe('narrator_key');
    const ruiId = newId();
    const gm = await joinAs(code, 'gm', 'M', { userId: ruiId, gmKey });
    gm.c.ws.close();
    const back = await joinAs(code, 'gm', 'M', { userId: ruiId });
    expect(back.joined.you.id).toBe(gm.joined.you.id);
    expect(back.joined.created).toBe(false);
    expect(store.countMembers(code, 'gm')).toBe(1);
  });

  it('a narrator invite replaces the key; only narrators can make one', async () => {
    const { code, gmKey } = await newRoom();
    const gm = await joinAs(code, 'gm', 'M', { gmKey });
    const p = await joinAs(code, 'player', 'P');
    p.c.send({ t: 'gmInvite' });
    expect((await p.c.next('error')).code).toBe('forbidden');
    gm.c.send({ t: 'gmInvite' });
    const { key } = await gm.c.next('gmInvite');
    expect(await outcome(code, 'gm', { gmKey })).toBe('narrator_key');
    expect(await outcome(code, 'gm', { gmKey: key })).toBe('joined');
  });

  it('a narrator can remove another narrator, never themselves; an earlier narrator link then fails', async () => {
    const { code, gmKey } = await newRoom();
    const a = await joinAs(code, 'gm', 'A', { gmKey });
    const biaId = newId();
    const b = await joinAs(code, 'gm', 'B', { userId: biaId, gmKey });
    b.c.send({ t: 'gmInvite' });
    const kept = (await b.c.next('gmInvite')).key;
    a.c.send({ t: 'kick', memberId: a.joined.you.id });
    expect((await a.c.next('error')).code).toBe('bad_request');
    expect(store.getMember(a.joined.you.id)).toBeDefined();
    a.c.send({ t: 'kick', memberId: b.joined.you.id });
    await b.c.next('kicked');
    await b.c.closed();
    expect(store.getMember(b.joined.you.id)).toBeUndefined();
    expect(await outcome(code, 'gm', { userId: biaId })).toBe('narrator_key');
    expect(await outcome(code, 'gm', { userId: biaId, gmKey: kept })).toBe('narrator_key');
    expect(store.countMembers(code, 'gm')).toBe(1);
  });

  it('new rooms get 8-character codes', async () => {
    expect(await createRoom()).toMatch(/^[A-Z2-9]{8}$/);
  });
});

describe('one User ID in every room (ADR 01.06, 01.07)', () => {
  const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('an unknown User ID joins as new without a sheet; the same ID again is an ordinary return, never a rename', async () => {
    const code = await createRoom();
    const id = newId();
    const first = await joinAs(code, 'player', 'Ana', { userId: id });
    expect(first.joined).toMatchObject({ created: true, token: id, sheets: {} });
    expect(store.getSheet(first.joined.you.id)).toBeUndefined();
    expect(rowsWith(id)).toBe(1);
    const again = await joinAs(code, 'player', 'Aninha', { userId: id });
    expect(again.joined).toMatchObject({ created: false, token: id });
    expect(again.joined.you).toMatchObject({ id: first.joined.you.id, name: 'Ana' });
    expect(store.countMembers(code, 'player')).toBe(1);
  });

  it('the same User ID is a player in one room and a narrator in another', async () => {
    const id = newId();
    const one = await createRoom();
    const two = await newRoom();
    const player = await joinAs(one, 'player', 'Ana', { userId: id });
    const narrator = await joinAs(two.code, 'gm', 'Ana', { userId: id, gmKey: two.gmKey });
    expect(player.joined.you.role).toBe('player');
    expect(narrator.joined.you.role).toBe('gm');
    expect(rowsWith(id)).toBe(2);
    expect((await joinAs(one, 'player', 'Ana', { userId: id })).joined.you.id).toBe(player.joined.you.id);
  });

  it('the role the User ID already has in the room wins over the one asked for (Q14)', async () => {
    const { code, gmKey } = await newRoom();
    const ruiId = newId(),
      anaId = newId();
    const rui = await joinAs(code, 'gm', 'Rui', { userId: ruiId, gmKey });
    const ana = await joinAs(code, 'player', 'Ana', { userId: anaId });
    const asPlayer = await joinAs(code, 'player', 'Rui', { userId: ruiId });
    expect(asPlayer.joined.you).toMatchObject({ id: rui.joined.you.id, role: 'gm' });
    const asNarrator = await joinAs(code, 'gm', 'Ana', { userId: anaId, gmKey });
    expect(asNarrator.joined.you).toMatchObject({ id: ana.joined.you.id, role: 'player' });
    expect(asNarrator.joined.sheets).toEqual({});
    // an old-style key also enters the role it has (step 4)
    const byToken = await joinAs(code, 'gm', 'Ana', { token: anaId });
    expect(byToken.joined.you.role).toBe('player');
    expect(store.countMembers(code, 'gm')).toBe(1);
    expect(store.countMembers(code, 'player')).toBe(1);
  });

  it('a join without any key (an older client) still gets a server-made User ID', async () => {
    const code = await createRoom();
    const old = await joinAs(code, 'player', 'Ana');
    expect(old.joined.token).toMatch(UUID_V4);
    expect(old.joined.created).toBe(true);
    expect((await joinAs(code, 'player', 'Ana', { token: old.joined.token })).joined.you.id).toBe(old.joined.you.id);
  });

  it('only a lowercase hyphenated UUID is taken as a User ID; a malformed adopt is ignored', async () => {
    const code = await createRoom();
    const id = newId();
    for (const userId of [
      id.toUpperCase(),
      id.replace(/-/g, ''),
      'aB3_dE6-gH9iJ2kL5mN8oP1qR4sT7uVw',
      'x'.repeat(90),
      7,
    ])
      expect(await outcome(code, 'player', { userId })).toBe('bad_request');
    expect(store.countMembers(code, 'player')).toBe(0);
    const ana = await joinAs(code, 'player', 'Ana');
    const tab = await joinAs(code, 'player', 'Ana', { token: ana.joined.token, adopt: id.toUpperCase() });
    expect(tab.joined.token).toBe(ana.joined.token);
    expect(rowsWith(id)).toBe(0);
  });

  it('an unknown bare key (UUID or older key) fails, counts as a failed join and creates nothing (02.08)', async () => {
    const code = await createRoom();
    for (const token of [newId(), 'aB3_dE6-gH9iJ2kL5mN8oP1qR4sT7uVw', 'made-up-key'])
      expect(await outcome(code, 'player', { token })).toBe('key_invalid');
    expect(store.countMembers(code, 'player')).toBe(0);
  });

  it('a User ID in capital letters is found by a bare-key join, and joined carries the standard form', async () => {
    const { code, gmKey } = await newRoom();
    const id = newId();
    await joinAs(code, 'gm', 'Rui', { userId: id, gmKey });
    expect((await joinAs(code, 'gm', 'Rui', { token: id.toUpperCase() })).joined.token).toBe(id);
  });

  it('an older key still works and stays case-sensitive', async () => {
    const code = await createRoom();
    const ana = await joinAs(code, 'player', 'Ana');
    const oldKey = 'aB3_dE6-gH9iJ2kL5mN8oP1qR4sT7uVw';
    db.prepare('UPDATE members SET token_hash = ? WHERE id = ?').run(hashToken(oldKey), ana.joined.you.id);
    const back = await joinAs(code, 'player', 'Ana', { token: oldKey });
    expect(back.joined.you.id).toBe(ana.joined.you.id);
    expect(back.joined.token).toBe(oldKey);
    expect(await outcome(code, 'player', { token: oldKey.toLowerCase() })).toBe('key_invalid');
  });

  it('two tabs of one device opening a new room at the same moment make one member', async () => {
    const code = await createRoom();
    const id = newId();
    const a = await client(),
      b = await client();
    a.send({ t: 'join', code, role: 'player', name: 'Ana', userId: id });
    b.send({ t: 'join', code, role: 'player', name: 'Ana', userId: id });
    const [ja, jb] = await Promise.all([a.next('joined'), b.next('joined')]);
    expect(ja.you.id).toBe(jb.you.id);
    expect(store.countMembers(code, 'player')).toBe(1);
  });

  it('recovering uses the name stored in the room and works when the room is full', async () => {
    await withLimits(1, 1, async () => {
      const { code, gmKey } = await newRoom();
      const ruiId = newId(),
        anaId = newId();
      const rui = await joinAs(code, 'gm', 'Rui', { userId: ruiId, gmKey });
      const ana = await joinAs(code, 'player', 'Ana', { userId: anaId });
      ana.c.send({ t: 'sheet', sheet: filled });
      await drain(ana.c);
      ana.c.ws.close();
      rui.c.ws.close();

      const back = await joinAs(code, 'player', 'Aninha', { userId: anaId });
      expect(back.joined.you).toMatchObject({ id: ana.joined.you.id, name: 'Ana' });
      expect(back.joined.sheets[ana.joined.you.id]?.f.name).toBe('Tomás');
      expect(await outcome(code, 'gm', { userId: ruiId })).toBe('joined');
      expect(await outcome(code, 'player', { userId: newId() })).toBe('room_full');
    });
  });

  it('recovering never uses the User ID up: every device that holds it stays', async () => {
    const code = await createRoom();
    const id = newId();
    const phone = await joinAs(code, 'player', 'Ana', { userId: id });
    const tablet = await joinAs(code, 'player', 'Ana', { userId: id });
    expect(tablet.joined.token).toBe(id);
    expect(await drain(phone.c)).not.toContain('error');
  });
});

describe('sheets made by the player (ADR 05.01)', () => {
  it('a sheet sent with the join is ignored, and a roll without a sheet is refused', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const ana = await joinAs(code, 'player', 'Ana', { userId: newId(), sheet: filled });
    expect(ana.joined.sheets).toEqual({});
    expect(store.getSheet(ana.joined.you.id)).toBeUndefined();
    ana.c.send({ t: 'roll', attrs: [0, 1] });
    expect((await ana.c.next('error')).code).toBe('forbidden');
    expect(store.recentRolls(code, 20)).toEqual([]);
    expect(await drain(rui.c)).not.toContain('roll');

    ana.c.send({ t: 'sheet', sheet: { ...filled, f: { name: 'Ana' } } });
    expect((await rui.c.next('sheet')).sheet.f.name).toBe('Ana');
    ana.c.send({ t: 'roll', attrs: [0, 1] });
    await ana.c.next('roll');
  });

  it('a deleted character joins again without a sheet', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const id = newId();
    const ana = await joinAs(code, 'player', 'Ana', { userId: id });
    ana.c.send({ t: 'sheet', sheet: filled });
    await rui.c.next('sheet');
    rui.c.send({ t: 'kick', memberId: ana.joined.you.id });
    await ana.c.next('kicked');
    const again = await joinAs(code, 'player', 'Ana', { userId: id });
    expect(again.joined).toMatchObject({ created: true, sheets: {} });
    expect(again.joined.you.id).not.toBe(ana.joined.you.id);
  });
});

describe('rolls with 3D dice (ADR 07.01)', () => {
  /** A narrator and a player with a sheet, both in the room. */
  async function playing() {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const ana = await joinAs(code, 'player', 'Ana', { userId: newId() });
    ana.c.send({ t: 'sheet', sheet: filled });
    await rui.c.next('sheet');
    return { code, rui: rui.c, ana: ana.c };
  }

  it('the faces from the device are the roll, for the room and in its history', async () => {
    const { code, rui, ana } = await playing();
    ana.send({
      t: 'roll',
      attrs: [0, 1],
      faces: {
        attrs: [
          [1, 6],
          [5, 2],
        ],
        lucky: [1, 4],
      },
    });
    const { roll } = await rui.next('roll');
    expect(roll.result.attrs.map((a) => a.dice)).toEqual([
      [1, 6],
      [5, 2],
    ]);
    expect(roll.result).toMatchObject({ lucky: { dice: [1, 4], hits: 2 }, total: 4 });
    expect((await ana.next('roll')).roll).toEqual(roll);
    expect(store.recentRolls(code, 20)).toEqual([roll]);
  });

  it.each([
    [
      'a wrong number of dice',
      {
        attrs: [
          [1, 6, 1],
          [5, 2],
        ],
        lucky: [4],
      },
    ],
    [
      'a value outside 1 to 6',
      {
        attrs: [
          [1, 7],
          [5, 2],
        ],
        lucky: [4],
      },
    ],
    [
      'a luck die not thrown again after a 1',
      {
        attrs: [
          [1, 6],
          [5, 2],
        ],
        lucky: [1],
      },
    ],
    ['null', null],
  ])('refuses %s: nothing is stored and nobody is told', async (_, faces) => {
    const { code, rui, ana } = await playing();
    ana.send({ t: 'roll', attrs: [0, 1], faces });
    expect((await ana.next('error')).code).toBe('bad_request');
    expect(store.recentRolls(code, 20)).toEqual([]);
    expect(await drain(rui)).not.toContain('roll');
    expect(await drain(ana)).not.toContain('roll');
  });
});

describe('moving per-room keys to the device User ID (ADR 01.08)', () => {
  it('a saved key with adopt moves the membership; the old key then fails', async () => {
    const code = await createRoom();
    const ana = await joinAs(code, 'player', 'Ana');
    ana.c.send({ t: 'sheet', sheet: filled });
    await drain(ana.c);
    const device = newId();
    const moved = await joinAs(code, 'player', 'Ana', { token: ana.joined.token, adopt: device });
    expect(moved.joined).toMatchObject({ token: device, created: false });
    expect(moved.joined.you.id).toBe(ana.joined.you.id);
    expect(moved.joined.sheets[ana.joined.you.id]?.f.name).toBe('Tomás');
    expect(await outcome(code, 'player', { token: ana.joined.token })).toBe('key_invalid');
    expect((await joinAs(code, 'player', 'Ana', { userId: device })).joined.you.id).toBe(ana.joined.you.id);
  });

  it('a device User ID already in the room moves nothing and the saved key keeps working (S2-6)', async () => {
    const { code, gmKey } = await newRoom();
    const device = newId();
    const lia = await joinAs(code, 'gm', 'Lia', { userId: device, gmKey });
    const ana = await joinAs(code, 'player', 'Ana');
    const back = await joinAs(code, 'player', 'Ana', { token: ana.joined.token, adopt: device });
    expect(back.joined.token).toBe(ana.joined.token);
    expect(back.joined.you.id).toBe(ana.joined.you.id);
    expect(await outcome(code, 'player', { token: ana.joined.token })).toBe('joined');
    expect((await joinAs(code, 'gm', 'Lia', { userId: device })).joined.you.id).toBe(lia.joined.you.id);
  });

  it('moving a room closes every connection on the old key, which can no longer change the User ID (P1)', async () => {
    // Mallory sends Ana a link with Mallory's own key and stays connected with it
    const code = await createRoom();
    const mallory = await joinAs(code, 'player', 'Mallory');
    const key = mallory.joined.token;
    const anaId = newId();
    const home = await createRoom();
    const ana = await joinAs(home, 'player', 'Ana', { userId: anaId });
    const moved = await joinAs(code, 'player', 'Ana', { token: key, adopt: anaId });
    expect(moved.joined.token).toBe(anaId);

    mallory.c.send({ t: 'changeId' });
    expect((await mallory.c.next('error')).code).toBe('key_invalid');
    await mallory.c.closed();
    expect(mallory.c.inbox.map((m) => m.t)).not.toContain('newKey');
    expect(rowsWith(anaId)).toBe(2);
    expect(await drain(ana.c)).not.toContain('error');
    expect(await drain(moved.c)).not.toContain('error');

    // the old key does not get back in, so it cannot change the ID that way either
    const again = await client();
    again.send({ t: 'join', code, role: 'player', name: 'Mallory', token: key });
    expect((await again.next('error')).code).toBe('key_invalid');
    again.send({ t: 'changeId' });
    expect((await again.next('error')).code).toBe('not_joined');
    expect(rowsWith(anaId)).toBe(2);
  });

  it('a connection whose key is no longer the member key cannot change the User ID, not even if left open (P1)', async () => {
    const code = await createRoom();
    const tab = await joinAs(code, 'player', 'Ana');
    const device = newId();
    // moved behind the hub's back, so the connection stays open and only the check in changeId is left
    store.adoptId(tab.joined.you.id, device);
    for (const t of ['changeId', 'renewKey']) {
      tab.c.send({ t });
      expect((await tab.c.next('error')).code).toBe('key_invalid');
    }
    expect(rowsWith(device)).toBe(1);
  });

  it('an unknown saved key with adopt fails like any unknown key and moves nothing', async () => {
    const code = await createRoom();
    const device = newId();
    expect(await outcome(code, 'player', { token: newId(), adopt: device })).toBe('key_invalid');
    expect(rowsWith(device)).toBe(0);
  });
});

describe('revoke and restore access (ADR 03.08)', () => {
  it('revoking keeps the character and the hash: that ID is refused here only, nothing is created', async () => {
    await withLimits(2, 4, async () => {
      const { code, gmKey } = await newRoom();
      const other = await createRoom();
      const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
      const id = newId();
      const ana = await joinAs(code, 'player', 'Ana', { userId: id });
      ana.c.send({ t: 'sheet', sheet: filled });
      await rui.c.next('sheet');
      const anaTablet = await joinAs(code, 'player', 'Ana', { userId: id });
      await joinAs(other, 'player', 'Ana', { userId: id });
      const memberId = ana.joined.you.id;

      rui.c.send({ t: 'revokeKey', memberId });
      for (const c of [ana.c, anaTablet.c]) {
        expect((await c.next('error')).code).toBe('access_revoked');
        await c.closed();
      }
      expect(store.getSheet(memberId)?.f.name).toBe('Tomás');
      expect(store.findMember(code, id)?.revoked).toBe(true);
      await nextWhere(
        rui.c,
        'access',
        (m) => m.members[memberId]?.revoked === true && m.members[memberId].connections === 0,
      );
      expect(await outcome(code, 'player', { userId: id })).toBe('access_revoked');
      expect(await outcome(code, 'player', { token: id })).toBe('access_revoked');
      expect(store.countMembers(code, 'player')).toBe(1);
      expect(await outcome(other, 'player', { userId: id })).toBe('joined');

      // a character without access still takes a player place
      await joinAs(code, 'player', 'Bruno', { userId: newId() });
      expect(await outcome(code, 'player', { userId: newId() })).toBe('room_full');

      rui.c.send({ t: 'restoreKey', memberId });
      await nextWhere(rui.c, 'access', (m) => m.members[memberId]?.revoked === false);
      const back = await joinAs(code, 'player', 'Ana', { userId: id });
      expect(back.joined).toMatchObject({ created: false, token: id });
      expect(back.joined.sheets[memberId]?.f.name).toBe('Tomás');
    });
  });

  it('players cannot manage access; narrators cannot manage other narrators or other rooms; New key is refused', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const bia = await joinAs(code, 'gm', 'Bia', { userId: newId(), gmKey });
    const anaId = newId();
    const ana = await joinAs(code, 'player', 'Ana', { userId: anaId });
    const bruno = await joinAs(code, 'player', 'Bruno');
    const other = await joinAs(await createRoom(), 'player', 'Zé');

    for (const t of ['issueKey', 'revokeKey', 'restoreKey', 'kick']) {
      bruno.c.send({ t, memberId: ana.joined.you.id });
      expect((await bruno.c.next('error')).code).toBe('forbidden');
    }
    for (const t of ['revokeKey', 'restoreKey']) {
      rui.c.send({ t, memberId: bia.joined.you.id });
      expect((await rui.c.next('error')).code).toBe('bad_request');
      rui.c.send({ t, memberId: other.joined.you.id });
      expect((await rui.c.next('error')).code).toBe('bad_request');
    }
    rui.c.send({ t: 'issueKey', memberId: ana.joined.you.id });
    expect((await rui.c.next('error')).code).toBe('forbidden');
    rui.c.send({ t: 'kick', memberId: other.joined.you.id });
    expect((await rui.c.next('error')).code).toBe('bad_request');
    expect(await drain(ana.c)).not.toContain('error');
    expect(await outcome(code, 'player', { userId: anaId })).toBe('joined');
  });

  it("a narrator's access changes count against the narrator, not the player (S5)", async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const anaId = newId();
    const ana = await joinAs(code, 'player', 'Ana', { userId: anaId });
    for (let i = 0; i < 5; i++) {
      rui.c.send({ t: 'revokeKey', memberId: ana.joined.you.id });
      rui.c.send({ t: 'restoreKey', memberId: ana.joined.you.id });
    }
    await drain(rui.c);
    rui.c.send({ t: 'revokeKey', memberId: ana.joined.you.id });
    expect((await rui.c.next('error')).code).toBe('rate_limited');
    const back = await joinAs(code, 'player', 'Ana', { userId: anaId });
    back.c.send({ t: 'changeId' });
    await back.c.next('newKey');
  });

  it('access details reach narrators only, list players only, carry the join date and follow the connections', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const bruno = await joinAs(code, 'player', 'Bruno');
    const anaId = newId();
    const ana = await joinAs(code, 'player', 'Ana', { userId: anaId });
    const anaTablet = await joinAs(code, 'player', 'Ana', { userId: anaId });
    const id = ana.joined.you.id;

    const two = await nextWhere(rui.c, 'access', (m) => m.members[id]?.connections === 2);
    expect(Object.keys(two.members).sort()).toEqual([bruno.joined.you.id, id].sort());
    expect(two.members[id]?.joinedAt).toBe(clock);
    anaTablet.c.ws.close();
    await nextWhere(rui.c, 'access', (m) => m.members[id]?.connections === 1);
    expect(await drain(bruno.c)).not.toContain('access');
  });

  it('deleting a character removes it and its sheet and keeps its rolls', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const anaId = newId();
    const ana = await joinAs(code, 'player', 'Ana', { userId: anaId });
    ana.c.send({ t: 'sheet', sheet: filled });
    ana.c.send({ t: 'roll', attrs: [0, 1] });
    await ana.c.next('roll');
    const id = ana.joined.you.id;

    rui.c.send({ t: 'kick', memberId: id });
    await ana.c.next('kicked');
    await ana.c.closed();
    expect(store.getMember(id)).toBeUndefined();
    expect(store.getSheet(id)).toBeUndefined();
    expect(store.recentRolls(code, 20).map((r) => r.name)).toEqual(['Ana']);
    expect(await outcome(code, 'player', { token: anaId })).toBe('key_invalid');
  });
});

describe('Change my User ID (ADR 03.07)', () => {
  it('changes it in every room at once; only the asker learns it; every other connection is told and closed', async () => {
    const one = await newRoom();
    const two = await newRoom();
    const rui = await joinAs(one.code, 'gm', 'Rui', { gmKey: one.gmKey });
    const bia = await joinAs(two.code, 'gm', 'Bia', { gmKey: two.gmKey });
    const id = newId();
    const joinedAt = clock;
    const phone = await joinAs(one.code, 'player', 'Ana', { userId: id });
    const tablet = await joinAs(one.code, 'player', 'Ana', { userId: id });
    const elsewhere = await joinAs(two.code, 'player', 'Ana', { userId: id });
    bia.c.send({ t: 'revokeKey', memberId: elsewhere.joined.you.id });
    expect((await elsewhere.c.next('error')).code).toBe('access_revoked');
    const third = await createRoom();
    const thirdTab = await joinAs(third, 'player', 'Ana', { userId: id });
    clock += 60_000;

    phone.c.send({ t: 'changeId' });
    const nk = await phone.c.next('newKey');
    expect(nk.memberId).toBe(phone.joined.you.id);
    expect(nk.token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    for (const c of [tablet.c, thirdTab.c]) {
      expect((await c.next('error')).code).toBe('id_changed');
      await c.closed();
    }
    expect(await drain(phone.c)).not.toContain('error');
    expect(await drain(rui.c)).not.toContain('newKey');
    expect(rowsWith(id)).toBe(0);
    expect(rowsWith(nk.token)).toBe(3);

    // the new ID returns everywhere; the revoked room stays revoked; the old ID only makes a new character
    expect((await joinAs(third, 'player', 'Ana', { userId: nk.token })).joined.created).toBe(false);
    expect(await outcome(two.code, 'player', { userId: nk.token })).toBe('access_revoked');
    expect((await joinAs(one.code, 'player', 'Ana', { userId: id })).joined.created).toBe(true);

    // narrators see the same join date, nothing about the change
    const seen = await nextWhere(rui.c, 'access', (m) => m.members[phone.joined.you.id]?.connections === 1);
    expect(seen.members[phone.joined.you.id]?.joinedAt).toBe(joinedAt);
  });

  it('a narrator changes their own User ID', async () => {
    const { code, gmKey } = await newRoom();
    const id = newId();
    const rui = await joinAs(code, 'gm', 'Rui', { userId: id, gmKey });
    rui.c.send({ t: 'changeId' });
    const nk = await rui.c.next('newKey');
    expect(nk.memberId).toBe(rui.joined.you.id);
    expect(await outcome(code, 'gm', { userId: id })).toBe('narrator_key');
    expect(await outcome(code, 'gm', { userId: nk.token })).toBe('joined');
  });

  it('"New key" in a tab of the previous build changes the User ID everywhere (02.08)', async () => {
    const id = newId();
    const one = await createRoom(),
      two = await createRoom();
    await joinAs(one, 'player', 'Ana', { userId: id });
    await joinAs(two, 'player', 'Ana', { userId: id });
    const oldTab = await joinAs(one, 'player', 'Ana', { token: id });
    oldTab.c.send({ t: 'renewKey' });
    const nk = await oldTab.c.next('newKey');
    expect(rowsWith(nk.token)).toBe(2);
    expect(rowsWith(id)).toBe(0);
  });

  it('is limited to 10 a minute per member, shared by its devices (S5)', async () => {
    const code = await createRoom();
    const ana = await joinAs(code, 'player', 'Ana', { userId: newId() });
    let last = ana.joined.token;
    for (let i = 0; i < 10; i++) {
      ana.c.send({ t: 'changeId' });
      last = (await ana.c.next('newKey')).token;
    }
    ana.c.send({ t: 'changeId' });
    expect((await ana.c.next('error')).code).toBe('rate_limited');
    expect(await outcome(code, 'player', { userId: last })).toBe('joined');
    const tablet = (await joinAs(code, 'player', 'Ana', { userId: last }, '10.0.0.2')).c;
    tablet.send({ t: 'renewKey' });
    expect((await tablet.next('error')).code).toBe('rate_limited');
  });

  it('is limited to 10 a minute per IP too, whichever rooms the changes come from (P2)', async () => {
    let id: string = newId();
    for (let i = 0; i < 10; i++) {
      const { c } = await joinAs(store.createRoom().code, 'player', 'Ana', { userId: id });
      c.send({ t: 'changeId' });
      id = (await c.next('newKey')).token;
    }
    const code = store.createRoom().code;
    const same = await joinAs(code, 'player', 'Ana', { userId: id });
    same.c.send({ t: 'changeId' });
    expect((await same.c.next('error')).code).toBe('rate_limited');
    expect(rowsWith(id)).toBe(11);
    const elsewhere = await joinAs(code, 'player', 'Bruno', { userId: newId() }, '10.0.0.2');
    elsewhere.c.send({ t: 'changeId' });
    await elsewhere.c.next('newKey');
  });

  it('changes every room but does presence work only where someone is connected (P2)', async () => {
    const id = newId();
    const rooms = [await createRoom(), await createRoom(), await createRoom()];
    for (const code of rooms) store.addMember(code, 'Ana', 'player', id);
    const [open = ''] = rooms;
    const ana = await joinAs(open, 'player', 'Ana', { userId: id });
    const listMembers = vi.spyOn(store, 'listMembers');
    ana.c.send({ t: 'changeId' });
    const nk = await ana.c.next('newKey');
    await drain(ana.c);
    expect(rowsWith(nk.token)).toBe(3);
    expect(new Set(listMembers.mock.calls.map(([code]) => code))).toEqual(new Set([open]));
  });
});

describe('previous-build messages (ADR 02.08)', () => {
  it('identify still answers; unknown, revoked and missing rooms fail', async () => {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { gmKey });
    const anaId = newId();
    const ana = await joinAs(code, 'player', 'Ana', { userId: anaId });
    await drain(rui.c);

    const x = await client();
    x.send({ t: 'identify', code, token: anaId });
    expect(await x.next('identity')).toEqual({
      t: 'identity',
      code,
      role: 'player',
      memberId: ana.joined.you.id,
      name: 'Ana',
    });
    expect(await drain(rui.c)).not.toContain('presence');
    x.send({ t: 'identify', code, token: 'made-up-key' });
    expect((await x.next('error')).code).toBe('key_invalid');
    x.send({ t: 'identify', code: 'ZZZZZZZZ', token: anaId });
    expect((await x.next('error')).code).toBe('room_not_found');
    rui.c.send({ t: 'revokeKey', memberId: ana.joined.you.id });
    await ana.c.next('error');
    x.send({ t: 'identify', code, token: anaId });
    expect((await x.next('error')).code).toBe('key_invalid');
  });

  it('members from before recovery keys keep their token; the database gets the User ID index', async () => {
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
    const indexes = (db.prepare('PRAGMA index_list(members)').all() as { name: string }[]).map((i) => i.name);
    expect(indexes).toContain('members_token_hash');
    expect(store.keyCreatedAt('bruno')).toBe(joinedAt);
    const back = await joinAs('ABCD2345', 'player', 'Bruno', { token: 'old-token' });
    expect(back.joined.you.id).toBe('bruno');
    expect(back.joined.keyCreatedAt).toBe(joinedAt);
    // opening the same database again changes nothing
    await stop();
    await start(file);
    expect(store.findMember('ABCD2345', 'old-token')?.id).toBe('bruno');
  });
});

describe('a known User ID from a blocked network (S4, S6)', () => {
  /** 20 made-up keys from this machine's IP: the failed-join limit is reached. */
  async function blockThisIp(code: string) {
    const g = await client();
    for (let i = 0; i < 20; i++) {
      g.send({ t: 'identify', code, token: `guess-${i}` });
      expect((await g.next('error')).code).toBe('key_invalid');
    }
  }

  it('wrong keys count as failed joins, so guessing is blocked; a known ID still gets in', async () => {
    const code = await createRoom();
    const anaId = newId();
    const ana = await joinAs(code, 'player', 'Ana', { userId: anaId });
    const x = await client();
    for (let i = 0; i < 20; i++) {
      x.send({ t: 'join', code, role: 'player', name: 'X', token: `guess-j${i}` });
      expect((await x.next('error')).code).toBe('key_invalid');
    }
    x.send({ t: 'join', code, role: 'player', name: 'X', token: 'guess-more' });
    expect((await x.next('error')).code).toBe('rate_limited');
    x.send({ t: 'join', code, role: 'player', name: 'Ana', userId: anaId });
    expect((await x.next('joined')).you.id).toBe(ana.joined.you.id);
  });

  it('known User IDs and saved keys (player and narrator) get in; an unknown ID makes nothing', async () => {
    const { code, gmKey } = await newRoom();
    const ruiId = newId(),
      anaId = newId();
    await joinAs(code, 'gm', 'Rui', { userId: ruiId, gmKey });
    await joinAs(code, 'player', 'Ana', { userId: anaId });
    const bruno = await joinAs(code, 'player', 'Bruno');
    await blockThisIp(code);
    expect(await outcome(code, 'player', { userId: anaId })).toBe('joined');
    expect(await outcome(code, 'gm', { userId: ruiId })).toBe('joined');
    expect(await outcome(code, 'player', { token: bruno.joined.token })).toBe('joined');
    expect(await outcome(code, 'player', { userId: newId() })).toBe('rate_limited');
    expect(await outcome(code, 'player', {})).toBe('rate_limited');
    expect(store.countMembers(code, 'player')).toBe(2);
  });

  it('a known User ID is never refused by the join rate limit; unknown IDs and keyless joins are (S6)', async () => {
    await withLimits(1, 4, async () => {
      const { code, gmKey } = await newRoom();
      const ruiId = newId(),
        anaId = newId();
      await joinAs(code, 'gm', 'Rui', { userId: ruiId, gmKey });
      await joinAs(code, 'player', 'Ana', { userId: anaId });
      // the room is full, so these joins are not failed joins, only join attempts
      const x = await client();
      let last = '';
      for (let i = 0; i < 31; i++) {
        x.send({ t: 'join', code, role: 'player', name: `X${i}`, userId: newId() });
        last = (await x.next('error')).code;
      }
      expect(last).toBe('rate_limited');
      for (let i = 0; i < 10; i++) expect(await outcome(code, 'player', { userId: anaId })).toBe('joined');
      expect(await outcome(code, 'gm', { userId: ruiId })).toBe('joined');
      expect(await outcome(code, 'player', {})).toBe('rate_limited');
    });
  });

  it('at the connection cap, the oldest connection that has not joined makes room; joined ones stay (S6)', async () => {
    const before = config.maxConnectionsPerIp;
    config.maxConnectionsPerIp = 3;
    try {
      const code = await createRoom();
      const anaId = newId();
      const ana = await joinAs(code, 'player', 'Ana', { userId: anaId });
      const idle1 = await client(),
        idle2 = await client();
      const back = await joinAs(code, 'player', 'Ana', { userId: anaId });
      await idle1.closed();
      expect(idle2.ws.readyState).toBe(WebSocket.OPEN);
      expect(await drain(ana.c)).not.toContain('error');
      expect(back.joined.you.id).toBe(ana.joined.you.id);
      // every connection of the IP has joined: nothing can make room, so the cap still refuses
      idle2.send({ t: 'join', code, role: 'player', name: 'Ana', userId: anaId });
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

  it('a join that would make a member gets rate_limited and creates none, whether or not the room exists', async () => {
    const code = await createRoom();
    await blockThisIp(code);
    const x = await client();
    for (const room of [code, 'ZZZZZZZZ']) {
      x.send({ t: 'join', code: room, role: 'player', name: 'Caio' });
      expect((await x.next('error')).code).toBe('rate_limited');
      x.send({ t: 'join', code: room, role: 'player', name: 'Caio', userId: newId() });
      expect((await x.next('error')).code).toBe('rate_limited');
    }
    expect(store.countMembers(code, 'player')).toBe(0);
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
    expect(await outcome(code, 'gm', { gmKey })).toBe('narrator_key');
    rui.c.send({ t: 'gmInvite' });
    const { key } = await rui.c.next('gmInvite');
    const caio = await joinAs(code, 'gm', 'Caio', { gmKey: key });
    expect(caio.joined.you.role).toBe('gm');
  });

  it("the creator's User ID on a new device, or with a narrator link, is the same creator; the other device stays", async () => {
    const { code, gmKey } = await newRoom();
    const ruiId = newId();
    const rui = await joinAs(code, 'gm', 'Rui', { userId: ruiId, gmKey });
    const bia = await joinAs(code, 'gm', 'Bia', { gmKey });
    bia.c.send({ t: 'gmInvite' });
    const link = (await bia.c.next('gmInvite')).key;
    const newPhone = await joinAs(code, 'gm', 'Rui', { userId: ruiId });
    const viaLink = await joinAs(code, 'gm', 'Rui', { userId: ruiId, gmKey: link });
    for (const j of [newPhone.joined, viaLink.joined]) {
      expect(j.you.id).toBe(rui.joined.you.id);
      expect(creatorIds(j.members)).toEqual([rui.joined.you.id]);
    }
    expect(store.countMembers(code, 'gm')).toBe(2);
    expect(await drain(rui.c)).not.toContain('error');
    bia.c.send({ t: 'kick', memberId: rui.joined.you.id });
    expect((await bia.c.next('error')).code).toBe('forbidden');
  });

  it('the creator cuts off a copied User ID by changing it', async () => {
    const { code, gmKey } = await newRoom();
    const ruiId = newId();
    const rui = await joinAs(code, 'gm', 'Rui', { userId: ruiId, gmKey });
    const copy = await joinAs(code, 'gm', 'Rui', { userId: ruiId });
    rui.c.send({ t: 'changeId' });
    const fresh = await rui.c.next('newKey');
    expect((await copy.c.next('error')).code).toBe('id_changed');
    await copy.c.closed();
    expect(await drain(rui.c)).not.toContain('error');
    expect(await outcome(code, 'gm', { userId: ruiId })).toBe('narrator_key');
    expect(await outcome(code, 'gm', { userId: fresh.token })).toBe('joined');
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

describe('changing a role (ADR 03.10)', () => {
  /** A room with its creator Rui and player Ana, who has a sheet. */
  async function ruiAndAna() {
    const { code, gmKey } = await newRoom();
    const rui = await joinAs(code, 'gm', 'Rui', { userId: newId(), gmKey });
    const anaId = newId();
    const ana = await joinAs(code, 'player', 'Ana', { userId: anaId });
    ana.c.send({ t: 'sheet', sheet: filled });
    await rui.c.next('sheet');
    return { code, gmKey, rui, ana, anaId, memberId: ana.joined.you.id };
  }
  const roleOf = (memberId: string) => store.getMember(memberId)?.role;
  /** Sends setRole and returns the error it gets. */
  async function refusal(c: TestClient, memberId: unknown, role: unknown) {
    c.send({ t: 'setRole', memberId, role });
    return (await c.next('error')).code;
  }

  it('closes every connection of the member, who comes back in the new role; the others see it', async () => {
    const { code, rui, ana, anaId, memberId } = await ruiAndAna();
    const tablet = await joinAs(code, 'player', 'Ana', { userId: anaId });
    const bruno = await joinAs(code, 'player', 'Bruno', { userId: newId() });

    rui.c.send({ t: 'setRole', memberId, role: 'gm' });
    await Promise.all([ana.c.closed(), tablet.c.closed()]);
    expect([...ana.c.inbox, ...tablet.c.inbox].map((m) => m.t)).not.toContain('error');
    await nextWhere(bruno.c, 'presence', (m) => m.members.some((x) => x.id === memberId && x.role === 'gm'));

    // the device still asks for its old role
    for (const back of [
      await joinAs(code, 'player', 'Ana', { userId: anaId }),
      await joinAs(code, 'player', 'Ana', { userId: anaId }),
    ])
      expect(back.joined).toMatchObject({ created: false, you: { id: memberId, role: 'gm' } });
  });

  it('keeps the sheet out of sight while the player is a narrator, and gives it back', async () => {
    const { code, rui, ana, anaId, memberId } = await ruiAndAna();
    rui.c.send({ t: 'setRole', memberId, role: 'gm' });
    expect((await rui.c.next('sheetRemoved')).memberId).toBe(memberId);
    await ana.c.closed();
    const narrating = await joinAs(code, 'player', 'Ana', { userId: anaId });
    expect(narrating.joined.sheets).toEqual({});
    // a narrator has no sheet to change and cannot roll
    for (const m of [
      { t: 'sheet', sheet: { ...filled, f: { name: 'No' } } },
      { t: 'roll', attrs: [0, 1] },
    ]) {
      narrating.c.send(m);
      expect((await narrating.c.next('error')).code).toBe('forbidden');
    }

    await drain(rui.c);
    rui.c.send({ t: 'setRole', memberId, role: 'player' });
    expect(await rui.c.next('sheet')).toMatchObject({ memberId, sheet: { f: { name: 'Tomás' } } });
    await narrating.c.closed();
    const again = await joinAs(code, 'gm', 'Ana', { userId: anaId });
    expect(again.joined.you).toMatchObject({ id: memberId, role: 'player' });
    expect(again.joined.sheets[memberId]?.f.name).toBe('Tomás');
  });

  it('keeps a sheet edit that was on its way when the player was made a narrator', async () => {
    const { rui, ana, memberId } = await ruiAndAna();
    // the player's device reads nothing for a moment, so it sends before it hears that the connection is closing
    ana.c.ws.pause();
    rui.c.send({ t: 'setRole', memberId, role: 'gm' });
    await rui.c.next('sheetRemoved');
    ana.c.send({ t: 'sheet', sheet: { ...filled, f: { name: 'Late' } } });
    // anything else on that connection is refused, and the narrators are not shown the edit
    ana.c.send({ t: 'setRole', memberId: rui.joined.you.id, role: 'player' });
    await vi.waitFor(() => expect(store.getSheet(memberId)?.f.name).toBe('Late'));
    ana.c.ws.resume();
    await ana.c.closed();
    expect(roleOf(rui.joined.you.id)).toBe('gm');
    expect(await drain(rui.c)).not.toContain('sheet');
  });

  it('works for a member who is offline', async () => {
    const { code, rui, ana, anaId, memberId } = await ruiAndAna();
    ana.c.ws.close();
    await nextWhere(rui.c, 'presence', (m) => m.members.some((x) => x.id === memberId && !x.online));
    rui.c.send({ t: 'setRole', memberId, role: 'gm' });
    await nextWhere(rui.c, 'presence', (m) => m.members.some((x) => x.id === memberId && x.role === 'gm'));
    expect((await joinAs(code, 'player', 'Ana', { userId: anaId })).joined.you.role).toBe('gm');
  });

  it('a narrator made a player loses the power and every earlier narrator link', async () => {
    const { code, gmKey, rui, ana, memberId } = await ruiAndAna();
    const biaId = newId();
    const bia = await joinAs(code, 'gm', 'Bia', { userId: biaId, gmKey });
    bia.c.send({ t: 'gmInvite' });
    const { key } = await bia.c.next('gmInvite');

    rui.c.send({ t: 'setRole', memberId: bia.joined.you.id, role: 'player' });
    await bia.c.closed();
    for (const old of [gmKey, key])
      expect(await outcome(code, 'gm', { userId: newId(), gmKey: old })).toBe('narrator_key');

    // the link does not make Bia a narrator again either
    const back = await joinAs(code, 'gm', 'Bia', { userId: biaId, gmKey: key });
    expect(back.joined.you.role).toBe('player');
    expect(back.joined.sheets).toEqual({});
    expect(await refusal(back.c, memberId, 'gm')).toBe('forbidden');
    back.c.send({ t: 'kick', memberId });
    expect((await back.c.next('error')).code).toBe('forbidden');
    expect(await drain(ana.c)).not.toContain('kicked');
    expect(store.countMembers(code, 'gm')).toBe(1);
  });

  it('refuses a player, whoever the target is', async () => {
    const { code, rui, ana, memberId } = await ruiAndAna();
    const bruno = await joinAs(code, 'player', 'Bruno', { userId: newId() });
    for (const [target, role] of [
      [memberId, 'gm'],
      [bruno.joined.you.id, 'gm'],
      [rui.joined.you.id, 'player'],
    ] as const)
      expect(await refusal(ana.c, target, role)).toBe('forbidden');
    expect([memberId, bruno.joined.you.id, rui.joined.you.id].map(roleOf)).toEqual(['player', 'player', 'gm']);
  });

  it("refuses a narrator's own role and the role of the creator", async () => {
    const { code, gmKey, rui } = await ruiAndAna();
    const bia = await joinAs(code, 'gm', 'Bia', { userId: newId(), gmKey });
    expect(await refusal(bia.c, bia.joined.you.id, 'player')).toBe('bad_request');
    expect(await refusal(rui.c, rui.joined.you.id, 'player')).toBe('bad_request');
    expect(await refusal(bia.c, rui.joined.you.id, 'player')).toBe('forbidden');
    expect(store.countMembers(code, 'gm')).toBe(2);
    // a refusal does not replace the narrator key
    expect(await outcome(code, 'gm', { userId: newId(), gmKey })).toBe('joined');
  });

  it('refuses a member of another room, an unknown member and a role that does not exist', async () => {
    const { rui, memberId } = await ruiAndAna();
    const other = await joinAs(await createRoom(), 'player', 'Zé', { userId: newId() });
    expect(await refusal(rui.c, other.joined.you.id, 'gm')).toBe('bad_request');
    for (const unknown of [newId(), '', undefined, null, { id: memberId }, [memberId]])
      expect(await refusal(rui.c, unknown, 'gm')).toBe('bad_request');
    expect(roleOf(other.joined.you.id)).toBe('player');
    expect(await drain(other.c)).not.toContain('error');
  });

  it('refuses a bad role value and a member without access', async () => {
    const { code, rui, anaId, memberId } = await ruiAndAna();
    for (const role of ['admin', 'GM', '', undefined, null, ['gm'], 1])
      expect(await refusal(rui.c, memberId, role)).toBe('bad_request');
    rui.c.send({ t: 'revokeKey', memberId });
    expect(await refusal(rui.c, memberId, 'gm')).toBe('forbidden');
    expect(roleOf(memberId)).toBe('player');
    expect(await outcome(code, 'player', { userId: anaId })).toBe('access_revoked');
  });

  it('refuses a role that has no place left, both ways', async () => {
    await withLimits(1, 2, async () => {
      const { code, gmKey, rui, ana, memberId } = await ruiAndAna();
      const bia = await joinAs(code, 'gm', 'Bia', { userId: newId(), gmKey });
      expect(await refusal(rui.c, memberId, 'gm')).toBe('room_full');
      expect(await refusal(rui.c, bia.joined.you.id, 'player')).toBe('room_full');
      expect([roleOf(memberId), roleOf(bia.joined.you.id)]).toEqual(['player', 'gm']);
      expect(await outcome(code, 'gm', { userId: newId(), gmKey })).toBe('room_full'); // the key was not replaced
      expect(await drain(ana.c)).not.toContain('error');
    });
  });

  it('a role the member already has changes nothing: no one is disconnected and the narrator key stays', async () => {
    const { code, gmKey, rui, ana, memberId } = await ruiAndAna();
    rui.c.send({ t: 'setRole', memberId, role: 'player' });
    expect(await drain(rui.c)).not.toContain('error');
    expect(await drain(ana.c)).not.toContain('error');
    expect(await outcome(code, 'gm', { userId: newId(), gmKey })).toBe('joined');
  });

  it('counts with the other access changes: 10 a minute per narrator', async () => {
    const { rui, memberId } = await ruiAndAna();
    for (let i = 0; i < 10; i++) rui.c.send({ t: 'setRole', memberId, role: i % 2 ? 'player' : 'gm' });
    expect(await drain(rui.c)).not.toContain('error');
    expect(await refusal(rui.c, memberId, 'gm')).toBe('rate_limited');
    expect(roleOf(memberId)).toBe('player');
  });

  it('a room created by a player: the narrator who joins by its key is the creator', async () => {
    const { code, gmKey } = await newRoom();
    const bia = await joinAs(code, 'player', 'Bia', { userId: newId() });
    expect(await refusal(bia.c, bia.joined.you.id, 'gm')).toBe('forbidden');
    const rui = await joinAs(code, 'gm', 'Rui', { userId: newId(), gmKey });
    expect(rui.joined.members.find((m) => m.creator)?.id).toBe(rui.joined.you.id);
    rui.c.send({ t: 'setRole', memberId: bia.joined.you.id, role: 'gm' });
    await bia.c.closed();
    const back = await joinAs(code, 'player', 'Bia', { token: bia.joined.token });
    expect(await refusal(back.c, rui.joined.you.id, 'player')).toBe('forbidden');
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

describe('app addresses', () => {
  it.each(['/start', '/join', '/new', '/r/ABCD2345'])('%s answers with the app', async (path) => {
    const r = await fetch(`http://${base}${path}`);
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('<title>t</title>');
  });
});

describe('search engines and link previews', () => {
  const SITE = 'https://example.com';
  let site: ReturnType<typeof createHttpServer>;

  /** The page or file at `path`, from a server with this public address. */
  async function get(path: string, publicUrl?: string) {
    site = createHttpServer(store, hub, staticDir, { publicUrl });
    await new Promise<void>((r) => site.listen(0, '127.0.0.1', r));
    const res = await fetch(`http://127.0.0.1:${(site.address() as AddressInfo).port}${path}`);
    return { status: res.status, robots: res.headers.get('x-robots-tag'), body: await res.text() };
  }
  beforeEach(() => writeFileSync(join(staticDir, 'index.html'), '<head><title>t</title></head>'));
  afterEach(() => new Promise((r) => site.close(r)));

  it('gives the home screen its full address and lets it be indexed', async () => {
    const page = await get('/?from=ad', SITE);
    expect(page.robots).toBeNull();
    expect(page.body).toContain(`<link rel="canonical" href="${SITE}/" />`);
    expect(page.body).toContain(`${SITE}/og-image.png`);
  });

  it('keeps room links out of search results, with a preview that does not point home', async () => {
    const page = await get('/r/ABCD2345', SITE);
    expect(page.robots).toBe('noindex');
    expect(page.body).toContain(`${SITE}/og-image.png`);
    expect(page.body).not.toContain('canonical');
    expect(page.body).not.toContain('og:url');
  });

  it.each([
    ['/regras', 'regras.html'],
    ['/rules', 'rules.html'],
  ])('serves %s as a page of its own that names both languages', async (path, file) => {
    writeFileSync(join(staticDir, file), `<head><title>${file}</title></head>`);
    const page = await get(`${path}?from=ad`, SITE);
    expect(page.robots).toBeNull();
    expect(page.body).toContain(`<title>${file}</title>`);
    expect(page.body).toContain(`<link rel="canonical" href="${SITE}${path}" />`);
    expect(page.body).toContain(`<link rel="alternate" hreflang="pt" href="${SITE}/regras" />`);
    expect(page.body).toContain(`<link rel="alternate" hreflang="en" href="${SITE}/rules" />`);
  });

  it.each(['/rules.html', '/rules/', '/unknown'])('answers %s with the app, not indexed', async (path) => {
    writeFileSync(join(staticDir, 'rules.html'), '<head><title>rules</title></head>');
    const page = await get(path, SITE);
    expect(page.robots).toBe('noindex');
    expect(page.body).toContain('<title>t</title>');
    expect(page.body).not.toContain('canonical');
  });

  it('serves robots.txt and the sitemap with the full address', async () => {
    expect((await get('/robots.txt', SITE)).body).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    site.close();
    const sitemap = (await get('/sitemap.xml', SITE)).body;
    for (const path of ['/', '/regras', '/rules']) expect(sitemap).toContain(`<loc>${SITE}${path}</loc>`);
  });

  it('leaves out what needs the address when it is not set', async () => {
    expect((await get('/')).body).toBe('<head><title>t</title></head>');
    site.close();
    expect((await get('/robots.txt')).body).not.toContain('Sitemap');
    site.close();
    expect((await get('/sitemap.xml')).status).toBe(404);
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
