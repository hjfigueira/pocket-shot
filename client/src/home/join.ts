import { isRoomCode, type Role } from '../../../shared/protocol';
import { t } from '../i18n';
import { narratorKeys, rooms } from '../store';
import { cleanName, saveName } from './form';
import { complainAboutId, readId, takeName } from './identity';
import type { HomeContext } from './index';
import { homeToast } from './parts';

/** Checks the name, the User ID and the room code, in the order they are on the screen, and enters the room. */
export function joinRoom(ctx: HomeContext, code: string, codeInput?: HTMLInputElement) {
  const L = t();
  const { form, nav } = ctx;
  const id = readId(form);
  const known = lastEntry(code);
  // a new character needs a name; one that comes back has its own in the room
  if (id.t === 'device' && !known && !takeName(form)) return;
  if (id.t === 'invalid') {
    complainAboutId(ctx, L.userIdInvalid);
    return;
  }
  if (!isRoomCode(code)) {
    homeToast(L.needCode);
    codeInput?.focus();
    return;
  }

  const typedName = cleanName(form.name);
  if (typedName) saveName(typedName);
  // the server needs a name; a character that is found keeps its own, which the device then takes (see room.ts)
  const name = typedName || L.player;
  const role = roleFor(code);
  if (id.t === 'typed') nav.enter(code, role, name, { typedId: id.id, expected: true });
  else if (id.t === 'legacy') nav.enter(code, role, name, { legacyKey: id.key, expected: true });
  else nav.enter(code, role, name, { expected: !!known });
}

/** This device's newest entry for a room, if it plays there. */
const lastEntry = (code: string) => rooms.list().find((r) => r.code === code);

/**
 * The role to ask for in a room: the one this device had there last, or narrator when it holds a narrator key from a
 * narrator link. The server still answers with the role the User ID already has there.
 */
const roleFor = (code: string): Role => lastEntry(code)?.role ?? (narratorKeys.get(code) ? 'gm' : 'player');
