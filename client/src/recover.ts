import { errorText, t } from './i18n';
import { identifyKey, type IdentifyReply } from './net';
import { confirmDialog } from './dialog';
import { profile, rooms } from './store';
import type { HomeNotice } from './home';
import type { EnterOpts } from './main';
import type { Role } from '../../shared/protocol';

type Enter = (code: string, role: Role, name: string, opts?: EnterOpts) => void;
type Home = (notice?: HomeNotice) => void;

/**
 * Recovers with a User ID typed on the home screen (ADR 02.05): asks the server who the key belongs to, asks before
 * replacing another character of the same role on this device, saves the key and opens the room as that member.
 * The ID decides the role, so the profile takes it too. `key` is in canonical form (see `parseUserId`).
 * It works once (ADR 02.04): unless this device already holds exactly that key, the room's join asks the server for a
 * new key, which moves the character to this device.
 */
export async function recover(code: string, key: string, enter: Enter, home: Home) {
  const L = t();
  let reply: IdentifyReply;
  try {
    reply = await identifyKey(code, key);
  } catch {
    home(L.keyOffline);
    return;
  }
  if (reply.t === 'error') {
    if (reply.code === 'key_invalid') {
      home({ text: L.errors.key_invalid, joinNew: { code } });
      return;
    }
    home(errorText(reply.code));
    return;
  }

  const { role, memberId, name } = reply;
  profile.save({ ...profile.load(), role });
  const current = rooms.get(code, role);
  // the same character with an older key is not "someone else": no question then
  if (current?.token && current.token !== key && current.memberId !== memberId) {
    const switchTo = await confirmDialog(L.switchAsk(current.name, name), L.switch, L.cancel);
    if (!switchTo) {
      enter(code, role, current.name);
      return;
    }
  }
  rooms.save({ code, role, name, token: key, memberId, lastAt: Date.now() });
  enter(code, role, name, { recover: current?.token !== key });
}
