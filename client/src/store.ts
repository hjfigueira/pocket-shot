import type { Role } from '../../shared/protocol';
import { normalizeSheet, emptySheet, type Sheet } from '../../shared/sheet';

/** Everything the client keeps in localStorage. */
const P = 'pocket-shot:';
const get = <T>(k: string, d: T): T => { try { const v = localStorage.getItem(P + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const set = (k: string, v: unknown) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch {} };
const del = (k: string) => { try { localStorage.removeItem(P + k); } catch {} };

export interface Profile { name: string; role: Role }
export interface RoomEntry { code: string; role: Role; name: string; token?: string; lastAt: number }

export const profile = { load: () => get<Profile>('profile', { name: '', role: 'player' }), save: (p: Profile) => set('profile', p) };

export const rooms = {
  list: () => Object.values(get<Record<string, RoomEntry>>('rooms', {})).sort((a, b) => b.lastAt - a.lastAt),
  /** One entry per room and role, so the same device can be player in one tab and narrator in another. */
  get: (code: string, role: Role) => get<Record<string, RoomEntry>>('rooms', {})[`${code}:${role}`],
  save: (e: RoomEntry) => { const all = get<Record<string, RoomEntry>>('rooms', {}); all[`${e.code}:${e.role}`] = e; set('rooms', all); },
  forget: (code: string, role: Role) => { const all = get<Record<string, RoomEntry>>('rooms', {}); delete all[`${code}:${role}`]; set('rooms', all); del(`sheet:${code}`); if (role === 'gm') narratorKeys.forget(code); },
};

/**
 * Narrator key per room: from creating the room or from a narrator link. Lets this device join as a new
 * narrator; after that the narrator token is enough. Like the room list, it never leaves this device.
 */
export const narratorKeys = {
  get: (code: string) => get<Record<string, string>>('gmkeys', {})[code],
  save: (code: string, key: string) => { const all = get<Record<string, string>>('gmkeys', {}); all[code] = key; set('gmkeys', all); },
  forget: (code: string) => { const all = get<Record<string, string>>('gmkeys', {}); delete all[code]; set('gmkeys', all); },
};

/** Local copy of the player's sheet for a room; `dirty` marks edits not yet sent. */
export const localSheet = {
  load: (code: string): { sheet: Sheet; dirty: boolean } | undefined => {
    const v = get<{ sheet: Sheet; dirty: boolean } | null>(`sheet:${code}`, null);
    return v ? { sheet: normalizeSheet(v.sheet), dirty: !!v.dirty } : undefined;
  },
  save: (code: string, sheet: Sheet, dirty: boolean) => set(`sheet:${code}`, { sheet, dirty }),
  empty: emptySheet,
};
