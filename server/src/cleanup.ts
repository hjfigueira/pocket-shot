import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { openDb } from './db.js';
import { Store } from './store.js';

/** Deletes rooms (and everything tied to them) that nobody entered for `days` days. */
export function runCleanup(store: Store, days: number) {
  const removed = store.deleteInactiveRooms(days);
  console.log(
    `[cleanup] removed ${removed.length} room(s) inactive for more than ${days} day(s)${removed.length ? ': ' + removed.join(', ') : ''}`,
  );
  return removed;
}

// `npm run cleanup [-- --days N] [-- --dry-run]`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--days');
  const days = i >= 0 ? Number(args[i + 1]) : config.inactiveDays;
  if (!Number.isFinite(days) || days < 1) {
    console.error('--days must be a number >= 1');
    process.exit(1);
  }
  const db = openDb(config.dbPath);
  if (args.includes('--dry-run')) {
    const cutoff = Date.now() - days * 86_400_000;
    const rows = db.prepare('SELECT code, last_entered_at FROM rooms WHERE last_entered_at < ?').all(cutoff) as {
      code: string;
      last_entered_at: number;
    }[];
    console.log(
      `[cleanup] dry run: ${rows.length} room(s) would be removed`,
      rows.map((r) => `${r.code} (${new Date(r.last_entered_at).toISOString().slice(0, 10)})`).join(', '),
    );
  } else runCleanup(new Store(db), days);
  db.close();
}
