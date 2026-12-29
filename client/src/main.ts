import './content/flyer.css';
import './content/app-sheet.css';
import './style.css';
import dice from './content/dice.svg.html?raw';
import { cleanPath, HOME_PATH, readAddress, roomPath } from './address';
import { closeHome, renderHome, type HomeNotice } from './home';
import { freshForm } from './home/form';
import { suggestLang } from './i18n';
import { setupPwa } from './pwa';
import { narratorKeys } from './store';
import { openRoom, type Room } from './room';
import type { JoinKeys } from './userid';
import type { Role } from '../../shared/protocol';
import { findElement } from './room/util';

/**
 * How a room is entered (ADR 02.07): `typedId`, another person's User ID typed on the home screen; `legacyKey`, an old
 * per-room key typed or from an old `#k=` link; `expected`, the device expects its own character there (Q15).
 */
export interface EnterOpts {
  typedId?: string;
  legacyKey?: string;
  expected?: boolean;
  /** The room refused this device's narrator key, so it joins as a player and says so. */
  linkRefused?: boolean;
  /** The keys of a room that was open when the device forgot its ID: it keeps playing with them (ADR 02.09). */
  forgottenKeys?: JoinKeys;
  /** The member this tab already played when a narrator changed their role (ADR 03.10). */
  memberId?: string;
}

document.body.insertAdjacentHTML('afterbegin', dice);
setupPwa();
const app = findElement(document, '#app', HTMLElement);

/*
 * This file alone moves between the home screen and the room, and writes every address (ADR 06.03).
 * A room is entered from the home entry at `/`, which always lies right below the room's own history entry. A room
 * entry is marked `{ room: true }`; an entry without the mark is the home screen or a link.
 */
let form = freshForm();
let room: Room | undefined;
/** What the home screen says once the browser is back on it. */
let notice: HomeNotice | undefined;

const isRoomEntry = () => !!(history.state as { room?: boolean } | null)?.room;

// ---------- home screen ----------
/**
 * Shows what the address bar stands for: on a page load, after Back or Forward, and when a link is pasted into this
 * tab. An address never enters a room by itself. Only this function reads a fragment, and it removes it before using
 * the key, so no history entry of the app keeps a key (ADR 01.05).
 */
function openAddress(firstLoad = false) {
  const address = readAddress(location.pathname, location.hash);
  history.replaceState(isRoomEntry() ? { room: true } : null, '', cleanPath(address));
  room?.sendPending();
  closeRoom();
  form = freshForm(form);
  // an old recovery link does not join by itself: "Join" moves that room to this device's User ID (ADR 01.08)
  if (address.oldKey) {
    form.uid = { value: address.oldKey, shown: address.oldKey, fromLink: true };
    form.idOpen = true;
  }
  if (address.create) form.openBox = 'create';
  if (address.lang) suggestLang(address.lang);
  // with a saved narrator key, "Join" asks to be a narrator
  if (address.code && address.gmKey) narratorKeys.save(address.code, address.gmKey);
  renderHome(app, form, { enter: enterRoom, goHome }, { notice, linkCode: address.code, firstLoad });
  notice = undefined;
}

/** To the home screen. From a room's entry that is one step back, so no second home entry is made. */
function goHome() {
  if (isRoomEntry()) {
    history.back(); // popstate shows the screen
    return;
  }
  history.replaceState(null, '', HOME_PATH);
  openAddress();
}

// ---------- room ----------
function enterRoom(code: string, role: Role, name: string, opts: EnterOpts = {}) {
  closeHome();
  // after a reload in a room, its entry is already there
  if (!isRoomEntry()) {
    history.replaceState(null, '', HOME_PATH);
    history.pushState({ room: true }, '', roomPath(code));
  }
  openRoomHere(code, role, name, opts);
}

/** Opens the room without touching the history. */
function openRoomHere(code: string, role: Role, name: string, opts: EnterOpts) {
  room?.destroy();
  // the User ID may already have the other role in this room (Q14), or the narrator key was refused
  const reopen = (other: Role, again: EnterOpts) => openRoomHere(code, other, name, again);
  room = openRoom(app, code, role, name, exitRoom, opts, reopen);
}

/** The room screen ended: "Leave room", or the server ended the access. */
function exitRoom(why?: HomeNotice) {
  // a second tap on "Leave room" must not go back twice
  if (!room) return;
  closeRoom();
  notice = why;
  goHome();
}

function closeRoom() {
  room?.destroy();
  room = undefined;
}

// the home screen opens at its top; by itself the browser would scroll to where an entry was left
history.scrollRestoration = 'manual';
addEventListener('popstate', () => openAddress());
addEventListener('hashchange', () => {
  // popstate usually comes first for a pasted link, and has then removed the fragment
  if (location.hash) openAddress();
});
addEventListener('pageshow', (e) => {
  // the browser brought this page back from its cache, perhaps at another entry
  if (e.persisted) openAddress();
});
openAddress(true);
