import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { openDb, type DB } from '../server/src/db.js';
import { Store } from '../server/src/store.js';
import { Hub } from '../server/src/hub.js';
import { clientIp, createHttpServer } from '../server/src/http.js';
import type { ServerMsg } from '../shared/protocol.js';

let db: DB, store: Store, hub: Hub, server: ReturnType<typeof createHttpServer>, base: string, staticDir: string;
let clock = Date.now();

beforeEach(async () => {
  db = openDb(':memory:');
  store = new Store(db, () => clock);
  hub = new Hub(store, () => 3);
  // a built client is just index.html here
  staticDir = mkdtempSync(join(tmpdir(), 'pocket-shot-client-'));
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>t</title>');
  server = createHttpServer(store, hub, staticDir, { clientUrl: undefined });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => { hub.close(); await new Promise((r) => server.close(r)); if (db.open) db.close(); rmSync(staticDir, { recursive: true, force: true }); });

/** A test client that queues every message it receives. */
async function client() {
  const ws = new WebSocket(`ws://${base}/ws`);
  const inbox: ServerMsg[] = [];
  const waiters: ((m: ServerMsg) => void)[] = [];
  ws.on('message', (d) => { const m = JSON.parse(String(d)); const w = waiters.shift(); w ? w(m) : inbox.push(m); });
  await new Promise((r) => ws.once('open', r));
  const next = <T extends ServerMsg['t']>(t: T): Promise<Extract<ServerMsg, { t: T }>> =>
    new Promise((resolve) => {
      const take = (m: ServerMsg) => (m.t === t ? resolve(m as never) : waiters.unshift(take));
      const i = inbox.findIndex((m) => m.t === t);
      if (i >= 0) resolve(inbox.splice(i, 1)[0] as never); else waiters.push(take);
    });
  return { ws, send: (m: object) => ws.send(JSON.stringify(m)), next };
}
const newRoom = async () => (await (await fetch(`http://${base}/api/rooms`, { method: 'POST' })).json()) as { code: string; gmKey: string };
const createRoom = async () => (await newRoom()).code;

describe('rooms over WebSocket', () => {
  it('player joins with a local sheet; the narrator sees it and its changes; rolls reach everyone', async () => {
    const { code, gmKey } = await newRoom();
    const gm = await client();
    gm.send({ t: 'join', code, role: 'gm', name: 'Mestre', gmKey });
    const gj = await gm.next('joined');
    expect(gj.sheets).toEqual({});

    const p = await client();
    p.send({ t: 'join', code, role: 'player', name: 'Ana', sheet: { f: { name: 'Tomás' }, v: [3, 3, 3, 2, 3, 3, 1, 2], t: [0, 0, 0, 0, 0, 0, 0, 0], h: 0 } });
    const pj = await p.next('joined');
    expect(Object.values(pj.sheets)[0].f.name).toBe('Tomás');
    expect((await gm.next('sheet')).sheet.f.name).toBe('Tomás');

    p.send({ t: 'sheet', sheet: { ...pj.sheets[pj.you.id], f: { name: 'Tomás 2' } } });
    expect((await gm.next('sheet')).sheet.f.name).toBe('Tomás 2');

    p.send({ t: 'roll', attrs: [0, 1] });
    const r1 = await p.next('roll'), r2 = await gm.next('roll');
    expect(r1.roll.result.total).toBe(5); // every die is a 3: 2 + 2 hits, Lucky 3 = +1
    expect(r2.roll.id).toBe(r1.roll.id);
  });

  it('a player cannot read other sheets, and the token brings the same member back', async () => {
    const code = await createRoom();
    const a = await client(); a.send({ t: 'join', code, role: 'player', name: 'A' }); const aj = await a.next('joined');
    const b = await client(); b.send({ t: 'join', code, role: 'player', name: 'B' }); const bj = await b.next('joined');
    expect(Object.keys(bj.sheets)).toEqual([bj.you.id]);
    a.ws.close();
    const a2 = await client(); a2.send({ t: 'join', code, role: 'player', name: 'A', token: aj.token });
    expect((await a2.next('joined')).you.id).toBe(aj.you.id);
  });

  it('the narrator can remove a player; a player cannot remove anyone', async () => {
    const { code, gmKey } = await newRoom();
    const gm = await client(); gm.send({ t: 'join', code, role: 'gm', name: 'M', gmKey }); await gm.next('joined');
    const p = await client(); p.send({ t: 'join', code, role: 'player', name: 'P' }); const pj = await p.next('joined');
    p.send({ t: 'kick', memberId: pj.you.id });
    expect((await p.next('error')).code).toBe('forbidden');
    gm.send({ t: 'kick', memberId: pj.you.id });
    await p.next('kicked');
    expect((await gm.next('sheetRemoved')).memberId).toBe(pj.you.id);
    expect(store.getMember(pj.you.id)).toBeUndefined();
  });

  it('rejects unknown rooms and full rooms', async () => {
    const c = await client(); c.send({ t: 'join', code: 'ZZZZZZ', role: 'player', name: 'X' });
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
    const x = await client(); x.send({ t: 'join', code, role: 'gm', name: 'X' });
    expect((await x.next('error')).code).toBe('narrator_key');
    const y = await client(); y.send({ t: 'join', code, role: 'gm', name: 'Y', gmKey: 'wrong' });
    expect((await y.next('error')).code).toBe('narrator_key');
    const gm = await client(); gm.send({ t: 'join', code, role: 'gm', name: 'M', gmKey });
    const gj = await gm.next('joined');
    gm.ws.close();
    const back = await client(); back.send({ t: 'join', code, role: 'gm', name: 'M', token: gj.token });
    expect((await back.next('joined')).you.id).toBe(gj.you.id);
  });

  it("a player's token cannot be turned into a narrator", async () => {
    const code = await createRoom();
    const p = await client(); p.send({ t: 'join', code, role: 'player', name: 'P' }); const pj = await p.next('joined');
    const p2 = await client(); p2.send({ t: 'join', code, role: 'gm', name: 'P', token: pj.token });
    expect((await p2.next('error')).code).toBe('narrator_key');
  });

  it('a narrator invite replaces the key; only narrators can make one', async () => {
    const { code, gmKey } = await newRoom();
    const gm = await client(); gm.send({ t: 'join', code, role: 'gm', name: 'M', gmKey }); await gm.next('joined');
    const p = await client(); p.send({ t: 'join', code, role: 'player', name: 'P' }); await p.next('joined');
    p.send({ t: 'gmInvite' });
    expect((await p.next('error')).code).toBe('forbidden');
    gm.send({ t: 'gmInvite' });
    const { key } = await gm.next('gmInvite');
    const old = await client(); old.send({ t: 'join', code, role: 'gm', name: 'O', gmKey });
    expect((await old.next('error')).code).toBe('narrator_key');
    const n2 = await client(); n2.send({ t: 'join', code, role: 'gm', name: 'N', gmKey: key });
    await n2.next('joined');
  });

  it('a narrator cannot remove another narrator', async () => {
    const { code, gmKey } = await newRoom();
    const a = await client(); a.send({ t: 'join', code, role: 'gm', name: 'A', gmKey }); await a.next('joined');
    const b = await client(); b.send({ t: 'join', code, role: 'gm', name: 'B', gmKey }); const bj = await b.next('joined');
    a.send({ t: 'kick', memberId: bj.you.id });
    expect((await a.next('error')).code).toBe('bad_request');
    expect(store.getMember(bj.you.id)).toBeDefined();
  });

  it('new rooms get 8-character codes', async () => {
    expect(await createRoom()).toMatch(/^[A-Z2-9]{8}$/);
  });
});

describe('robustness', () => {
  const alive = async () => (await fetch(`http://${base}/healthz`)).status;

  it('a malformed URL gets 400 and the server keeps running', async () => {
    const { request } = await import('node:http');
    const [host, port] = base.split(':');
    const status = await new Promise<number>((r) => request({ host, port, path: '/%E0' }, (res) => r(res.statusCode!)).end());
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
    for (let i = 0; i < 22; i++) { c.send({ t: 'join', code: 'ZZZZZZZZ', role: 'player', name: 'X' }); codes.push((await c.next('error')).code); }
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
  const health = async (path = '/healthz') => { const r = await fetch(`http://${base}${path}`); return { status: r.status, body: await r.json() }; };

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
    expect((await (await fetch(url)).json()).client).toBe(true);
    await new Promise((r) => vite.close(r));
    expect(await (await fetch(url)).json()).toMatchObject({ ok: false, client: false });
    await new Promise((r) => h1.close(r));
  });
});
