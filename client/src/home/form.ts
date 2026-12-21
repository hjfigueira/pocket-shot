import type { Role } from '../../../shared/protocol';
import { profile, userId } from '../store';
import { refreshField, type UserIdField } from '../userid';

/**
 * What the user typed and chose on the home screen. It lives in memory only, so it is kept between steps but never
 * written to an address or to history.state (ADR 06.01). Name and role are also saved on the device.
 */
export interface HomeForm {
  name: string;
  /** Chosen on the create step. */
  role: Role;
  code: string;
  uid: UserIdField;
  /** "I already have a User ID" is open on the join step. */
  uidOpen: boolean;
}

export const emptyUserIdField = (): UserIdField => ({ value: '', shown: '', fromLink: false });

/**
 * The form as a page load fills it: saved name and role, this device's User ID, no code. When no name is saved,
 * name and role come from `previous`: with blocked storage they exist only there.
 */
export function freshForm(previous?: HomeForm): HomeForm {
  const saved = profile.load();
  const { name, role } = previous && !cleanName(saved.name) ? previous : saved;
  return { name, role, code: '', uid: refreshField(emptyUserIdField(), userId.get()), uidOpen: false };
}

export const saveProfile = (form: HomeForm) => profile.save({ name: form.name, role: form.role });

export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim();
