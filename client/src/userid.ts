// '.js' like the server: the unit tests type-check this file with Node's module rules, and Vite resolves it to the .ts file
import { canonicalKey, parseUserId } from '../../shared/protocol.js';

/** The character this device holds a key for, in the room and role being joined. */
export interface HeldKey {
  token: string;
  name: string;
}

/**
 * What "Join" on the home screen does with the User ID field (ADR 02.05):
 * - `saved`: the ID this device holds, so an ordinary join with the saved key;
 * - `new`: an empty field, a new character; `ask` names the held character to ask about first;
 * - `invalid`: cannot be a User ID, nothing is sent;
 * - `recover`: another ID, in canonical form, recovered through `identify`.
 */
export type JoinPlan = { t: 'saved' } | { t: 'new'; ask?: string } | { t: 'invalid' } | { t: 'recover'; key: string };

export function joinPlan(input: string, held?: HeldKey): JoinPlan {
  if (!input.trim()) return held ? { t: 'new', ask: held.name } : { t: 'new' };
  const key = parseUserId(input);
  if (!key) return { t: 'invalid' };
  if (held && canonicalKey(held.token) === key) return { t: 'saved' };
  return { t: 'recover', key };
}
