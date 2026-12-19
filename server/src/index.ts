import { config } from './config.js';
import { openDb } from './db.js';
import { Store } from './store.js';
import { Hub } from './hub.js';
import { createHttpServer } from './http.js';
import { runCleanup } from './cleanup.js';

const db = openDb(config.dbPath);
const store = new Store(db);
const hub = new Hub(store);
const server = createHttpServer(store, hub, config.staticDir);

server.listen(config.port, config.host, () =>
  console.log(`pocket-shot listening on http://${config.host}:${config.port} (db ${config.dbPath})`),
);

if (config.cleanupIntervalHours > 0) {
  const tick = () => runCleanup(store, config.inactiveDays);
  setTimeout(tick, 60_000).unref();
  setInterval(tick, config.cleanupIntervalHours * 3_600_000).unref();
}

const shutdown = () => {
  console.log('shutting down');
  hub.close();
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5_000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
