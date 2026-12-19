import './content/flyer.css';
import './content/app-sheet.css';
import './style.css';
import dice from './content/dice.svg.html?raw';
import { renderHome, type HomeNotice } from './home';
import { recover } from './recover';
import { t } from './i18n';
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

/** `recover`: the room was opened from a recovery link whose key this device did not hold yet (ADR 02.02). */
export interface EnterOpts {
  recover?: boolean;
}

export function enterRoom(code: string, role: Role, name: string, opts?: EnterOpts) {
  history.replaceState(null, '', `/r/${code}`);
  room = openRoom(app, code, role, name, goHome, opts);
}

// a shared link (/r/CODE) opens the home screen with the code filled in.
// A narrator link adds #gm=KEY: the key is kept on this device (the fragment never reaches the server)
// and removed from the address bar so it doesn't linger in history or get shared by accident.
// A recovery key link adds #k=KEY and opens the room as the member the key belongs to.
const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{6}|[A-Za-z0-9]{8})$/);
const code = m?.[1]?.toUpperCase();
const hash = new URLSearchParams(location.hash.slice(1));
const gmKey = hash.get('gm'),
  recoveryKey = hash.get('k');
if (code && gmKey) {
  narratorKeys.save(code, gmKey);
  profile.save({ ...profile.load(), role: 'gm' });
}
if (location.hash) history.replaceState(null, '', location.pathname);
if (code && recoveryKey) {
  document.body.className = 'home';
  app.innerHTML = `<p class="loading" role="status">${t().connecting}</p>`;
  void recover(code, recoveryKey, enterRoom, goHome);
} else {
  renderHome(app, enterRoom, undefined, code);
}
