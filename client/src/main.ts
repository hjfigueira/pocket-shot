import './content/flyer.css';
import './content/app-sheet.css';
import './style.css';
import dice from './content/dice.svg.html?raw';
import { renderHome } from './home';
import { setupPwa } from './pwa';
import { narratorKeys, profile } from './store';
import { openRoom, type Room } from './room';
import type { Role } from '../../shared/protocol';

document.body.insertAdjacentHTML('afterbegin', dice);
setupPwa();
const app = document.getElementById('app')!;
let room: Room | undefined;

export function goHome(notice?: string) {
  room?.destroy(); room = undefined;
  history.replaceState(null, '', '/');
  renderHome(app, enterRoom, notice);
}

export function enterRoom(code: string, role: Role, name: string) {
  history.replaceState(null, '', `/r/${code}`);
  room = openRoom(app, code, role, name, goHome);
}

// a shared link (/r/CODE) opens the home screen with the code filled in.
// A narrator link adds #gm=KEY: the key is kept on this device (the fragment never reaches the server)
// and removed from the address bar so it doesn't linger in history or get shared by accident.
const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{6}|[A-Za-z0-9]{8})$/);
const gmKey = new URLSearchParams(location.hash.slice(1)).get('gm');
if (m && gmKey) {
  narratorKeys.save(m[1].toUpperCase(), gmKey);
  profile.save({ ...profile.load(), role: 'gm' });
}
if (location.hash) history.replaceState(null, '', location.pathname);
renderHome(app, enterRoom, undefined, m?.[1].toUpperCase());
