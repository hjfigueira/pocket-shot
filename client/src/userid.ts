// '.js' like the server: the unit tests type-check this file with Node's module rules, and Vite resolves it to the .ts file
import { isUserId, parseUserId } from '../../shared/protocol.js';

/**
 * A new User ID: a lowercase UUID v4 (ADR 01.06). Built from `crypto.getRandomValues` because `crypto.randomUUID`
 * only exists on secure pages, and the app also runs on plain http on a LAN.
 */
export function newUserId(random: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b)): string {
  const b = random(new Uint8Array(16));
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40; // version 4
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80; // RFC 4122 variant
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * What "Join" on the return step does with the User ID field (ADR 02.07):
 * - `device`: the device's own ID (an empty field, the value as it was shown, or the device's ID typed differently);
 * - `invalid`: cannot be a User ID, nothing is sent;
 * - `typed`: another person's User ID, kept by the device only once it finds a character (S2-1);
 * - `legacy`: an old per-room key (base64url, or whatever an old `#k=` link filled in), which moves its room (01.08).
 */
export type FieldPlan = { t: 'device' } | { t: 'invalid' } | { t: 'typed'; id: string } | { t: 'legacy'; key: string };

/**
 * `shown` is the value the field was filled with, `device` the device's ID now, `fromLink` whether `shown` came from
 * an old `#k=` link. A value left as shown means the device's ID even if another tab changed it meanwhile.
 */
export function readUserIdField(
  input: string,
  shown: string,
  device: string | undefined,
  fromLink: boolean,
): FieldPlan {
  const value = input.trim();
  if (!value) return { t: 'device' };
  const key = parseUserId(value);
  if (!key) return { t: 'invalid' };
  const untouched = value === shown.trim();
  if (untouched && fromLink) return { t: 'legacy', key };
  if (untouched || key === device) return { t: 'device' };
  return isUserId(key) ? { t: 'typed', id: key } : { t: 'legacy', key };
}

/** The User ID field: its value, what it was filled with, and whether that came from an old `#k=` link. */
export interface UserIdField {
  value: string;
  shown: string;
  fromLink: boolean;
}

/**
 * The field when it is drawn again: one the user left alone follows the device's ID, which another tab may have
 * changed. `value` and `shown` change together, or the old ID would read as another person's (ADR 02.07).
 */
export function refreshField(field: UserIdField, device: string | undefined): UserIdField {
  if (field.fromLink || field.value !== field.shown) return field;
  const id = device ?? '';
  return { value: id, shown: id, fromLink: false };
}

/** The keys a 'join' carries: the device's (or a typed) User ID, or a per-room key that moves to the device's ID. */
export type JoinKeys =
  { userId: string; token?: undefined; adopt?: undefined } | { token: string; adopt: string; userId?: undefined };

/** A saved Recent rooms entry, as far as joining is concerned. */
export interface SavedKey {
  token?: string;
  usesDeviceId?: true;
}

/**
 * Which keys a room sends when it joins. `deviceId` is called only when the device's ID is needed, so a typed ID
 * on a device that has none does not make one.
 */
export function joinRequest(o: {
  typedId?: string;
  legacyKey?: string;
  saved?: SavedKey;
  deviceId: () => string;
}): JoinKeys {
  if (o.typedId) return { userId: o.typedId };
  if (o.legacyKey) return { token: o.legacyKey, adopt: o.deviceId() };
  const device = o.deviceId();
  const token = o.saved?.token;
  // an entry from before User IDs were per device still holds its own key: send it so the room moves (01.08)
  if (token && !o.saved?.usesDeviceId && token !== device) return { token, adopt: device };
  return { userId: device };
}

/** Written by the tab that asks for a new User ID, so the device's other tabs wait for it instead of leaving. */
export interface IdChangeMarker {
  from: string;
  at: number;
}

/** How long another tab's own change counts as "on its way" in this device's storage. */
const MARKER_FRESH_MS = 30_000;

/**
 * What a tab does when the server says its User ID was changed:
 * - `rejoin`: another tab of this device already stored the new ID;
 * - `wait`: a tab of this device asked for the change and its reply has not been stored yet;
 * - `elsewhere`: the change came from another device.
 */
export function afterIdChanged(
  mine: string,
  stored: string | undefined,
  marker: IdChangeMarker | undefined,
  now: number,
): 'rejoin' | 'wait' | 'elsewhere' {
  if (stored && stored !== mine) return 'rejoin';
  if (stored === mine && marker?.from === mine && now - marker.at < MARKER_FRESH_MS) return 'wait';
  return 'elsewhere';
}
