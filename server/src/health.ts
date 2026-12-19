import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Store } from './store.js';
import type { Hub } from './hub.js';

export interface Health {
  /** True only when every part below is up. */
  ok: boolean;
  /** HTTP + WebSocket server accepting connections. */
  server: boolean;
  /** SQLite answers a query. */
  db: boolean;
  /** The client can be served: the built files (production) or the dev server at CLIENT_URL (dev). */
  client: boolean;
}

export interface HealthDeps {
  store: Store;
  hub: Hub;
  staticDir: string;
  /** When set (dev), the client is the server at this URL instead of the built files. */
  clientUrl?: string;
}

async function clientUp(d: HealthDeps): Promise<boolean> {
  if (!d.clientUrl) return existsSync(join(resolve(d.staticDir), 'index.html'));
  try {
    const res = await fetch(d.clientUrl, { method: 'HEAD', signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Checks the parts the app needs to work. Reports only up/down per part, nothing about paths or errors. */
export async function checkHealth(d: HealthDeps): Promise<Health> {
  const server = d.hub.accepting;
  const db = d.store.ping();
  const client = await clientUp(d);
  return { ok: server && db && client, server, db, client };
}
