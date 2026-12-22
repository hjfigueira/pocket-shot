import { isUserId, type Role } from '../../shared/protocol';
import { normalizeSheet, emptySheet, type Sheet } from '../../shared/sheet';
import { omitKey } from './room/util';
import { newUserId, type IdChangeMarker } from './userid';

/** Everything the client keeps in localStorage. */
const P = 'pocket-shot:';
// storage can be full or blocked (private mode); the app then works without it, so failures are ignored
const get = <T>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(P + k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
const set = (k: string, v: unknown) => {
  try {
    localStorage.setItem(P + k, JSON.stringify(v));
  } catch {
    /* see above */
  }
};
const del = (k: string) => {
  try {
    localStorage.removeItem(P + k);
  } catch {
    /* see above */
  }
};
const delAll = (prefix: string) => {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(P + prefix)) localStorage.removeItem(k);
  } catch {
    /* see above */
  }
};

export interface Profile {
  name: string;
  /** Not used any more; kept so that the previous build still works after a rollback. */
  role: Role;
}
/** Client-side settings persisted in localStorage. */
export interface ClientSettings {
  /** When true, picking attributes shows a 3D dice overlay instead of the normal roll. */
  threeDdice: boolean;
}
/**
 * A room this device has joined. `usesDeviceId` marks an entry that joins with the device's User ID; then `token`
 * is a copy of that ID, kept for one release so the previous build still finds the room after a rollback (ADR 02.08).
 * Without the flag, `token` is a per-room key from before User IDs were per device (ADR 01.08).
 */
export interface RoomEntry {
  code: string;
  role: Role;
  name: string;
  token?: string;
  usesDeviceId?: true;
  lastAt: number;
  memberId?: string;
  keyCreatedAt?: number;
}

export const profile = {
  load: () => get<Profile>('profile', { name: '', role: 'player' }),
  save: (p: Profile) => set('profile', p),
};

/** Client-side settings persisted in localStorage. */
export const settings = {
  load: () => get<ClientSettings>('settings', { threeDdice: false }),
  save: (s: ClientSettings) => set('settings', s),
};

export const rooms = {
  list: () => Object.values(get<Record<string, RoomEntry>>('rooms', {})).sort((a, b) => b.lastAt - a.lastAt),
  /** One entry per room and role, so the same device can be player in one tab and narrator in another. */
  get: (code: string, role: Role) => get<Record<string, RoomEntry>>('rooms', {})[`${code}:${role}`],
  save: (e: RoomEntry) => {
    let all = get<Record<string, RoomEntry>>('rooms', {});
    adoptLegacySheet(all[`${e.code}:${e.role}`], e);
    // a narrator changed this member's role: the entry of the old role is the same member. The sheet copy stays,
    // for when they are a player again (ADR 03.10)
    const otherKey = `${e.code}:${e.role === 'gm' ? 'player' : 'gm'}`;
    const other = all[otherKey];
    if (other && (other.token === e.token || other.memberId === e.memberId)) all = omitKey(all, otherKey);
    all[`${e.code}:${e.role}`] = e;
    set('rooms', all);
  },
  /**
   * Saves the entry unless another tab meanwhile saved a different character for this room and role: `usedToken`
   * is the key the caller joined with, so a tab never overwrites the character this device plays now.
   */
  saveIfMine: (e: RoomEntry, usedToken: string | undefined) => {
    const saved = rooms.get(e.code, e.role);
    const someoneElse = saved?.token && saved.token !== usedToken && saved.memberId && saved.memberId !== e.memberId;
    if (!someoneElse) rooms.save(e);
  },
  /** Forgets the room for this role entirely: for players with every local sheet copy, for narrators with the narrator key. */
  forget: (code: string, role: Role) => {
    set('rooms', omitKey(get<Record<string, RoomEntry>>('rooms', {}), `${code}:${role}`));
    if (role === 'player') localSheet.clearAll(code);
    if (role === 'gm') narratorKeys.forget(code);
  },
  /**
   * Forgets a key that stopped working, but only if it is still the one saved: another tab may already have saved
   * a newer key or another character. Keeps the narrator key unless `narratorKey` asks to forget it too (the
   * narrator was removed), so this device can still join as a new narrator.
   */
  forgetKey: (code: string, role: Role, token: string | undefined, opts: { narratorKey?: boolean } = {}) => {
    const all = get<Record<string, RoomEntry>>('rooms', {});
    const entry = all[`${code}:${role}`];
    if (!token || entry?.token !== token) return;
    if (role === 'player' && entry.memberId) localSheet.clear(code, entry.memberId);
    set('rooms', omitKey(all, `${code}:${role}`));
    if (role === 'gm' && opts.narratorKey) narratorKeys.forget(code);
  },
};

/**
 * Narrator key per room: from creating the room or from a narrator link. Lets this device join as a new
 * narrator; after that the narrator token is enough. Like the room list, it never leaves this device.
 */
export const narratorKeys = {
  get: (code: string) => get<Record<string, string>>('gmkeys', {})[code],
  save: (code: string, key: string) => {
    const all = get<Record<string, string>>('gmkeys', {});
    all[code] = key;
    set('gmkeys', all);
  },
  forget: (code: string) => set('gmkeys', omitKey(get<Record<string, string>>('gmkeys', {}), code)),
};

interface StoredUserId {
  id: string;
  /** The key screen showed this ID (or the user typed it), so it does not open by itself again. */
  shown?: true;
  /** The key screen showed the text about rooms moving to one User ID (ADR 01.08). */
  movedShown?: true;
}

/** The ID stored by this or an earlier build; anything that is not a canonical User ID counts as none. */
const storedUserId = (): StoredUserId | undefined => {
  const v = get<Partial<StoredUserId> | null>('userid', null);
  return v && isUserId(v.id) ? { id: v.id, shown: v.shown, movedShown: v.movedShown } : undefined;
};

/** The device's ID when the browser stores nothing: it then lasts until the page closes. */
let unstoredId: string | undefined;

function storeUserId(v: StoredUserId) {
  set('userid', v);
  unstoredId = storedUserId()?.id === v.id ? undefined : v.id;
}

/** The device's one User ID, used in every room and both roles (ADR 01.06). It never leaves this device but in joins. */
export const userId = {
  /** The stored ID; undefined when there is none, or when the browser stores nothing. */
  get: () => storedUserId()?.id,
  /** The device's ID, made now if it has none. */
  ensure: (): string => {
    const id = storedUserId()?.id ?? unstoredId;
    if (id) return id;
    const made = newUserId();
    storeUserId({ id: made });
    return made;
  },
  /**
   * Makes `id` the device's ID (a typed ID that found its character, or the reply to "Change my User ID"). Every
   * entry that joins with the device's ID gets the new value as its `token` copy (see RoomEntry).
   */
  save: (id: string) => {
    storeUserId({ ...storedUserId(), id, shown: true });
    const all = get<Record<string, RoomEntry>>('rooms', {});
    for (const e of Object.values(all)) if (e.usesDeviceId) e.token = id;
    set('rooms', all);
  },
  /** Forgets the device's ID, but only if it is still `id`: another tab may already have stored a newer one. */
  clearIf: (id: string) => {
    if (storedUserId()?.id === id) del('userid');
    if (unstoredId === id) unstoredId = undefined;
  },
  /** False for an ID that was made but never used in a room. */
  shown: () => !!storedUserId()?.shown,
  markShown: () => {
    const v = storedUserId();
    if (v) set('userid', { ...v, shown: true });
  },
  movedShown: () => !!storedUserId()?.movedShown,
  markMovedShown: () => {
    const v = storedUserId();
    if (v) set('userid', { ...v, shown: true, movedShown: true });
  },
};

/** The marker of a change of User ID this device asked for and is waiting to hear back about (see afterIdChanged). */
export const idChange = {
  begin: (from: string) => set('idchange', { from, at: Date.now() } satisfies IdChangeMarker),
  end: () => del('idchange'),
  read: (): IdChangeMarker | undefined => {
    const v = get<Partial<IdChangeMarker> | null>('idchange', null);
    return v && typeof v.from === 'string' && typeof v.at === 'number' ? { from: v.from, at: v.at } : undefined;
  },
};

/**
 * "Forget this User ID" (ADR 02.09): removes the device's ID and everything it holds of its rooms, narrator keys and
 * sheet copies included. Name, role, language and settings stay; the server is not told.
 */
export function forgetDeviceId() {
  set('forgets', forgetCount() + 1);
  unstoredId = undefined;
  del('userid');
  del('idchange');
  del('rooms');
  del('gmkeys');
  delAll('sheet:');
}

/**
 * How often this device was made to forget its ID. A new ID is made right away, so a room open in another tab can only
 * tell by this count that the stored ID is no longer about its character.
 */
export const forgetCount = () => get<number>('forgets', 0);

/** The storage key of the device's User ID, for tabs that listen for another tab changing it. */
export const USER_ID_STORAGE_KEY = `${P}userid`;

interface SheetCopy {
  sheet: Sheet;
  dirty: boolean;
}

/**
 * An earlier build kept one sheet copy per room (`sheet:CODE`), and its saved entries had no member id. When such an
 * entry first learns its member id with the same key, that copy is that member's and moves to their own key.
 */
function adoptLegacySheet(before: RoomEntry | undefined, after: RoomEntry) {
  if (after.role !== 'player' || !before || before.memberId || !after.memberId || before.token !== after.token) return;
  const copy = get<SheetCopy | null>(`sheet:${after.code}`, null);
  if (copy) set(`sheet:${after.code}:${after.memberId}`, copy);
  del(`sheet:${after.code}`);
}

/**
 * Local copy of a player character's sheet, one per room and character (`sheet:CODE:MEMBERID`), so unsent edits
 * (`dirty`) only ever go to their own character. Copies of characters this device no longer plays are kept.
 */
export const localSheet = {
  load: (code: string, memberId: string | undefined): SheetCopy | undefined => {
    // saved by this or an earlier build, so every field is checked
    const v = memberId ? get<Partial<SheetCopy> | null>(`sheet:${code}:${memberId}`, null) : null;
    return v ? { sheet: normalizeSheet(v.sheet), dirty: !!v.dirty } : undefined;
  },
  save: (code: string, memberId: string, sheet: Sheet, dirty: boolean) =>
    set(`sheet:${code}:${memberId}`, { sheet, dirty }),
  clear: (code: string, memberId: string) => del(`sheet:${code}:${memberId}`),
  /** Removes every copy of the room, including one left by an earlier build. */
  clearAll: (code: string) => {
    del(`sheet:${code}`);
    delAll(`sheet:${code}:`);
  },
  empty: emptySheet,
};
