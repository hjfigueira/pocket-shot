import type { Role } from '../../../shared/protocol';
import { profile, userId } from '../store';
import { refreshField, type UserIdField } from '../userid';

/** The two boxes of the home screen. */
export type HomeBox = 'create' | 'join';

/**
 * What the user typed and opened on the home screen. It lives in memory only and is never written to an address or to
 * history.state (ADR 06.03). The name is also saved on the device, once it is used.
 */
export interface HomeForm {
  name: string;
  uid: UserIdField;
  /** The User ID line is open. */
  idOpen: boolean;
  /** The open box; none at first. */
  openBox?: HomeBox;
  /** The role chosen under "Create a room". */
  role: Role;
  /** The room code under "Join a room". */
  code: string;
}

/** The User ID field with this device's ID, which is made now if there is none. */
export const deviceIdField = (): UserIdField =>
  refreshField({ value: '', shown: '', fromLink: false }, userId.ensure());

/**
 * The form as a page load fills it: saved name, this device's User ID, both boxes closed. When no name is saved, it
 * comes from `previous`: with blocked storage it exists only there.
 */
export function freshForm(previous?: HomeForm): HomeForm {
  return {
    name: cleanName(profile.load().name) || previous?.name || '',
    uid: deviceIdField(),
    idOpen: false,
    role: 'gm',
    code: '',
  };
}

export const saveName = (name: string) => profile.save({ ...profile.load(), name: cleanName(name) });

export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim();
