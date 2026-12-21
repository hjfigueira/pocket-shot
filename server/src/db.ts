import Database from 'better-sqlite3';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname } from 'node:path';

export type DB = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS rooms (
  code            TEXT PRIMARY KEY,
  created_at      INTEGER NOT NULL,
  last_entered_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rooms_last_entered ON rooms(last_entered_at);

CREATE TABLE IF NOT EXISTS members (
  id           TEXT PRIMARY KEY,
  room_code    TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL,
  name         TEXT NOT NULL,
  role         TEXT NOT NULL CHECK (role IN ('player','gm')),
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS members_room ON members(room_code);
CREATE UNIQUE INDEX IF NOT EXISTS members_token ON members(room_code, token_hash);
-- one User ID is the same hash in every room (ADR 01.06); changing it finds all its rows at once
CREATE INDEX IF NOT EXISTS members_token_hash ON members(token_hash);

CREATE TABLE IF NOT EXISTS sheets (
  member_id  TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  data       TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rolls (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code  TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  member_id  TEXT NOT NULL,
  name       TEXT NOT NULL,
  data       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rolls_room ON rolls(room_code, id);
`;

export function openDb(path: string): DB {
  if (path !== ':memory:') {
    // A volume mounted at the file path (e.g. /data/pocket-shot.db) shows up as a directory, which SQLite cannot open.
    if (existsSync(path) && statSync(path).isDirectory()) {
      throw new Error(
        `DB_PATH ${path} is a directory, not a database file. Mount the volume at its folder (${dirname(path)}), not at the file itself.`,
      );
    }
    mkdirSync(dirname(path), { recursive: true });
  }
  let db: DB;
  try {
    db = new Database(path);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'SQLITE_CANTOPEN' || code === 'SQLITE_READONLY') {
      throw new Error(
        `Cannot open the database at ${path} (${code}). The folder ${dirname(path)} must exist and be writable by this process (uid ${process.getuid?.() ?? '?'}); for a Docker volume, mount it at ${dirname(path)}.`,
        { cause: e },
      );
    }
    throw e;
  }
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

/** Changes to databases created by older versions. Each step checks before it alters. */
function migrate(db: DB) {
  const roomCols = (db.prepare('PRAGMA table_info(rooms)').all() as { name: string }[]).map((c) => c.name);
  // hash of the narrator key; NULL for rooms made before narrator keys (only their existing narrators get in)
  if (!roomCols.includes('gm_key_hash')) db.exec('ALTER TABLE rooms ADD COLUMN gm_key_hash TEXT');
  // the room's first narrator, whom other narrators cannot remove (ADR 04.01); no foreign key: the id stays after
  // that member is gone, so the protection is never handed on. Existing rooms take their oldest narrator.
  if (!roomCols.includes('creator_member_id')) {
    db.exec('ALTER TABLE rooms ADD COLUMN creator_member_id TEXT');
    db.exec(`UPDATE rooms SET creator_member_id =
      (SELECT m.id FROM members m WHERE m.room_code = rooms.code AND m.role = 'gm' ORDER BY m.created_at, m.id LIMIT 1)`);
  }

  const memberCols = (db.prepare('PRAGMA table_info(members)').all() as { name: string }[]).map((c) => c.name);
  // when the member's current key was made; members from before recovery keys get the day they joined
  if (!memberCols.includes('key_created_at')) {
    db.exec('ALTER TABLE members ADD COLUMN key_created_at INTEGER');
    db.exec('UPDATE members SET key_created_at = created_at WHERE key_created_at IS NULL');
  }
  // set when a narrator revokes the key; NULL = the key works
  if (!memberCols.includes('revoked_at')) db.exec('ALTER TABLE members ADD COLUMN revoked_at INTEGER');
}
