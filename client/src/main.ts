import './content/flyer.css';
import './content/app-sheet.css';
import './style.css';
import dice from './content/dice.svg.html?raw';
import { cleanPath, readAddress, roomPath, stepBefore, stepPath, type Address, type Step } from './address';
import { closeHome, dropAnswer, renderHome, type HomeNotice, type HomeView } from './home';
import { cleanName, freshForm } from './home/form';
import { setupPwa } from './pwa';
import { narratorKeys } from './store';
import { openRoom, type Room } from './room';
import type { Role } from '../../shared/protocol';
import { findElement } from './room/util';

/**
 * How a room is entered (ADR 02.07): `typedId`, another person's User ID typed on the join step; `legacyKey`, an old
 * per-room key typed or from an old `#k=` link; `expected`, the device expects its own character there (Q15).
 */
export interface EnterOpts {
  typedId?: string;
  legacyKey?: string;
  expected?: boolean;
  /** The room refused this device's narrator key, so it joins as a player and says so. */
  linkRefused?: boolean;
}

document.body.insertAdjacentHTML('afterbegin', dice);
setupPwa();
const app = findElement(document, '#app', HTMLElement);

/*
 * This file alone moves between the home steps and the room, and writes every address (ADR 06.01).
 * A history entry holds only its position, `{ n }`: comparing it with the position on screen tells Back from Forward,
 * and an entry without one was made by a link pasted into this tab.
 */
let form = freshForm();
let room: Room | undefined;
let shown: Step | 'room' = 'name';
/** The position of the history entry on screen. */
let shownAt = 0;
/** The position of the entry that asked the name before its own step, so Back to it shows the name step again. */
let nameAskedAt: number | undefined;
/** Where the on-screen "Back" is going, until the browser has gone back. */
let wanted: Step | undefined;

// ---------- history entries ----------
const entryNumber = () => (history.state as { n?: number } | null)?.n;

function writeEntry(path: string) {
  if (nameAskedAt === shownAt) nameAskedAt = undefined;
  history.replaceState({ n: shownAt }, '', path);
}

function addEntry(path: string) {
  shownAt += 1;
  if (nameAskedAt === shownAt) nameAskedAt = undefined;
  history.pushState({ n: shownAt }, '', path);
}

/**
 * Opens the address in the address bar: on a page load, and when a link is pasted into this tab. Only this function
 * reads a fragment, and it removes it before using the key, so no history entry of the app keeps a key (ADR 01.05).
 */
function openAddress(position: number, firstLoad = false) {
  const address = readAddress(location.pathname, location.hash);
  shownAt = position;
  writeEntry(cleanPath(address));
  leaveRoom();
  form = freshForm(form);
  form.code = address.code ?? '';
  // an old recovery link does not join by itself: "Join" moves that room to this device's User ID (ADR 01.08)
  if (address.oldKey) {
    form.uid = { value: address.oldKey, shown: address.oldKey, fromLink: true };
    form.uidOpen = true;
  }
  // with a saved narrator key, "Join" asks to be a narrator
  if (address.code && address.gmKey) narratorKeys.save(address.code, address.gmKey);
  showStep(stepToShow(address), { firstLoad });
}

/** The browser moved to another entry (Back, Forward) or to a pasted link. */
function arrive() {
  const n = entryNumber();
  if (n === undefined || location.hash) {
    openAddress(shownAt + 1);
    return;
  }
  // popstate and hashchange both come for a pasted link; the first one did the work
  if (n === shownAt) return;
  const back = n < shownAt;
  shownAt = n;
  if (room) {
    leaveRoom();
    if (back) {
      writeEntry(stepPath('join'));
      showStep('join');
      return;
    }
  }
  const address = readAddress(location.pathname);
  const here = stepToShow(address);
  // leaving a room, a reload in one or a pasted link leave two entries for one step: Back must not seem to do nothing
  const second = back && here === shown;
  if (second && (n > 0 || here === 'name')) {
    history.back();
    return;
  }
  const step = wanted ?? (second ? stepBefore(here) : here);
  if (step !== here) writeEntry(stepPath(step));
  if (!form.code) form.code = address.code ?? '';
  showStep(step);
}

// ---------- steps ----------
/** The step of an address, or the name step when the name is missing or was asked at this entry. */
function stepToShow(address: Address): Step {
  if (address.step !== 'name' && !cleanName(form.name)) nameAskedAt = shownAt;
  return nameAskedAt === shownAt ? 'name' : address.step;
}

function showStep(step: Step, view?: HomeView) {
  wanted = undefined;
  shown = step;
  renderHome(app, step, form, { goTo, continueFromName, goBack, enter: enterRoom }, view);
}

function goTo(step: Step) {
  addEntry(stepPath(step));
  showStep(step);
}

/** After the name: the step this address stands for, or the choice step from the name step's own address. */
function continueFromName() {
  const address = readAddress(location.pathname);
  if (address.step === 'name') {
    goTo('choice');
    return;
  }
  addEntry(cleanPath(address));
  showStep(address.step);
}

/** The on-screen "Back". */
function goBack() {
  if (wanted || shown === 'room') return;
  dropAnswer();
  const before = stepBefore(shown);
  if (shownAt === 0) {
    writeEntry(stepPath(before));
    showStep(before);
    return;
  }
  wanted = before;
  history.back(); // arrive() shows the step
}

// ---------- room ----------
function enterRoom(code: string, role: Role, name: string, opts: EnterOpts = {}) {
  closeHome();
  if (readAddress(location.pathname).code) {
    writeEntry(roomPath(code));
  } else {
    // Back from the room shows the join step, also when the room was just created. The name step keeps its own entry,
    // so Back can still reach it.
    if (shown === 'name') addEntry(stepPath('join'));
    else writeEntry(stepPath('join'));
    addEntry(roomPath(code));
  }
  openRoomHere(code, role, name, opts);
}

/** Opens the room without touching the history. */
function openRoomHere(code: string, role: Role, name: string, opts: EnterOpts) {
  room?.destroy();
  shown = 'room';
  // the User ID may already have the other role in this room (Q14), or the narrator key was refused
  const reopen = (other: Role, again: EnterOpts) => openRoomHere(code, other, name, again);
  room = openRoom(app, code, role, name, exitRoom, opts, reopen);
}

/** The user moves away from the room, if one is open: an edit still waiting is sent first. */
function leaveRoom() {
  room?.sendPending();
  closeRoom();
}

/** The room screen ended: "Leave room", or the server ended the access. */
function exitRoom(notice?: HomeNotice) {
  closeRoom();
  writeEntry(stepPath('join'));
  showStep('join', { notice });
}

function closeRoom() {
  if (!room) return;
  room.destroy();
  room = undefined;
  form = freshForm(form);
}

// every step opens at its top; by itself the browser would scroll to where an entry was left
history.scrollRestoration = 'manual';
addEventListener('popstate', arrive);
addEventListener('hashchange', arrive);
addEventListener('pageshow', (e) => {
  // the browser brought this page back from its cache, perhaps at another entry
  if (!e.persisted) return;
  wanted = undefined;
  arrive();
});
openAddress(entryNumber() ?? 0, true);
