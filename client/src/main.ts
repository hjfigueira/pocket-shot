import './content/flyer.css';
import './content/app-sheet.css';
import './style.css';
import dice from './content/dice.svg.html?raw';
import { renderHome, type HomeNotice } from './home';
import { setupPwa } from './pwa';
import { narratorKeys, profile } from './store';
import { openRoom, type Room } from './room';
import type { Role } from '../../shared/protocol';
import { findElement } from './room/util';

document.body.insertAdjacentHTML('afterbegin', dice);
setupPwa();
const app = findElement(document, '#app', HTMLElement);
let room: Room | undefined;

export function goHome(notice?: HomeNotice) {
  room?.destroy();
  room = undefined;
  history.replaceState(null, '', '/');
  renderHome(app, enterRoom, notice);
}

/**
 * How a room is entered (ADR 02.07): `typedId`, another person's User ID typed on the home screen; `legacyKey`, an old
 * per-room key typed or from an old `#k=` link; `expected`, the device expects its own character there (Q15).
 */
export interface EnterOpts {
  typedId?: string;
  legacyKey?: string;
  expected?: boolean;
}

export function enterRoom(code: string, role: Role, name: string, opts: EnterOpts = {}) {
  room?.destroy();
  history.replaceState(null, '', `/r/${code}`);
  // the User ID may already have the other role in this room: the room then opens again in that role (Q14)
  room = openRoom(app, code, role, name, goHome, opts, (other, again) => enterRoom(code, other, name, again));
}

// a shared link (/r/CODE) opens the home screen with the code filled in.
// A narrator link adds #gm=KEY: the key is kept on this device (the fragment never reaches the server)
// and removed from the address bar so it doesn't linger in history or get shared by accident.
// An old recovery link (#k=KEY, from before User IDs) no longer joins by itself: it fills the User ID field, and
// "Join" moves that room to this device's User ID (ADR 01.05, 01.08).
const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{6}|[A-Za-z0-9]{8})$/);
const code = m?.[1]?.toUpperCase();
const hash = new URLSearchParams(location.hash.slice(1));
const gmKey = hash.get('gm'),
  oldRecoveryKey = hash.get('k');
if (code && gmKey) {
  narratorKeys.save(code, gmKey);
  profile.save({ ...profile.load(), role: 'gm' });
}
if (location.hash) history.replaceState(null, '', location.pathname);
renderHome(app, enterRoom, undefined, { code, linkKey: (code && oldRecoveryKey) || undefined });
