import { createSheet, type SheetView, setSheetSettings } from '../sheet';
import { t } from '../i18n';
import { rooms, localSheet, narratorKeys, settings } from '../store';
import { current, emptySheet, type Sheet } from '../../../shared/sheet';
import { attrDiceCount, rollFromFaces, type RollFaces } from '../../../shared/dice';
import type { Member, ServerMsg } from '../../../shared/protocol';
import type { RoleView, RoomContext, Slide, Action } from './view';
import { esc } from './util';
import { narratorUrl } from './qr';
import { Dice3DOverlay } from './dice3d';
import { rollHtml } from './rolls';

/**
 * Player: edits their own sheet (saved locally first, synced to the server) and picks attributes to roll.
 * The local copy is kept per character, so unsent edits are only ever sent as that character's sheet.
 * A character without a sheet gets one on joining. Only where the room did not find the character this device
 * expected, the player sees "Create my character sheet" instead, and cannot roll until then (ADR 05.02).
 */
export class PlayerView implements RoleView {
  readonly rollsDice = true;
  private sheet?: SheetView;
  private sendTimer?: number;
  private diceOverlay = new Dice3DOverlay();

  constructor(private ctx: RoomContext) {}

  /** The character the next join is for: the one this device plays now (the room joins with its saved key). */
  private joiningAs() {
    return rooms.get(this.ctx.code, 'player')?.memberId ?? this.ctx.state.me?.id;
  }

  onJoined(m: Extract<ServerMsg, { t: 'joined' }>) {
    const { code, state } = this.ctx;
    const local = localSheet.load(code, m.you.id);
    // edits made while offline win over the server copy
    if (local?.dirty) {
      state.sheets[m.you.id] = local.sheet;
      this.ctx.send({ t: 'sheet', sheet: local.sheet });
    }
    const sheet = state.sheets[m.you.id];
    if (sheet) localSheet.save(code, m.you.id, sheet, false);
    else if (!state.notFound) this.sendFirstSheet(m.you);
  }

  /**
   * Makes the sheet of a character that joined without one. When it cannot be sent, nothing is kept: as an unsent edit
   * it would later replace a sheet another device made meanwhile. The next join tries again.
   */
  private sendFirstSheet(me: Member) {
    const { state, code } = this.ctx;
    const sheet = this.firstSheet(me);
    if (!this.ctx.send({ t: 'sheet', sheet })) return;
    state.sheets[me.id] = sheet;
    localSheet.save(code, me.id, sheet, false);
  }

  /** This device's copy, if another tab made one or the room never got it; else an empty sheet with the name. */
  private firstSheet(me: Member): Sheet {
    const copy = localSheet.load(this.ctx.code, me.id);
    if (copy) return copy.sheet;
    const sheet = emptySheet();
    sheet.f.name = me.name;
    return sheet;
  }

  onMessage(m: ServerMsg) {
    const me = this.ctx.state.me;
    if (m.t === 'sheet' && me && m.memberId === me.id) {
      localSheet.save(this.ctx.code, me.id, m.sheet, false);
      // another tab of this character may have just made the sheet
      if (this.sheet) this.sheet.set(m.sheet);
      else this.ctx.rerender();
    }
  }

  private savedSheet() {
    return localSheet.load(this.ctx.code, this.joiningAs())?.sheet;
  }

  hasSavedSheet() {
    return !!this.savedSheet();
  }

  /** The sheet on screen; before the room answered, the copy saved on this device. */
  private shownSheet() {
    const { me, sheets } = this.ctx.state;
    return me ? sheets[me.id] : this.savedSheet();
  }

  slides(): Slide[] {
    const L = t(),
      { state } = this.ctx;
    const s = this.shownSheet();
    if (!s) {
      this.sheet = undefined;
      return [{ label: L.sheet, el: state.notFound ? this.notFoundCard(state.notFound) : this.connectingCard() }];
    }
    setSheetSettings(() => settings.load());
    this.sheet = createSheet(s, {
      onChange: (x) => this.changed(x),
      onRoll: (a, b) => this.rollOnServer(a, b),
      onRoll3D: (a, b) => this.roll3D(a, b),
    });
    return [{ label: L.sheet, el: this.sheet.el }];
  }

  private rollOnServer(a: number, b: number) {
    this.sendPending();
    if (!this.ctx.send({ t: 'roll', attrs: [a, b] })) this.ctx.toast(t().offline);
  }

  private roll3D(a: number, b: number) {
    const shown = this.shownSheet();
    if (!shown) return;
    const sheet = structuredClone(shown); // the result must fit the dice on the table, whatever changes meanwhile
    const attributeDice = (i: number) => ({ name: t().attrs[i] ?? '', diceCount: attrDiceCount(current(sheet, i)) });
    this.diceOverlay
      .show({
        attrs: [attributeDice(a), attributeDice(b)],
        onSettled: (faces) => this.finishRoll3D(sheet, a, b, faces),
      })
      // the 3D code could not be loaded: roll as without 3D dice
      .catch(() => this.rollOnServer(a, b));
  }

  /** Sends the faces of the 3D dice to the room. Returns the result to show over the dice. */
  private finishRoll3D(sheet: Sheet, a: number, b: number, faces: RollFaces) {
    this.sendPending();
    const sent = this.ctx.send({ t: 'roll', attrs: [a, b], faces });
    const result = rollFromFaces(sheet, a, b, faces);
    const name = this.ctx.state.me?.name ?? sheet.f.name ?? '';
    const notice = sent ? '' : `<p class="notsent">${esc(t().rollNotSent)}</p>`;
    return notice + (result ? rollHtml({ name, result, at: Date.now() }) : '');
  }

  /** Where the sheet would be: the not-found notice (Q15) and the button that makes the sheet. */
  private notFoundCard({ previous }: { previous: boolean }): HTMLElement {
    const L = t();
    const card = document.createElement('article');
    card.className = 'p waiting nosheet';
    card.innerHTML = `<div><p class="nf" role="status">${esc(L.notFoundHere)}</p>${previous ? `<button type="button" class="secondary" data-a="previous">${esc(L.usePreviousId)}</button>` : ''}<button type="button" class="primary" data-a="create">${esc(L.createSheet)}</button></div>`;
    card.querySelector('[data-a=create]')?.addEventListener('click', () => this.createSheet());
    card.querySelector('[data-a=previous]')?.addEventListener('click', () => this.ctx.usePreviousId());
    return card;
  }

  /** No sheet to show yet: when the connection dropped before the sheet was made. */
  private connectingCard(): HTMLElement {
    const card = document.createElement('article');
    card.className = 'p waiting';
    card.innerHTML = `<div><p>${esc(t().connecting)}</p></div>`;
    return card;
  }

  /** "Create my character sheet". Saved locally first, so a press while offline is sent on reconnect. */
  private createSheet() {
    const { state, code } = this.ctx;
    if (!state.me) return;
    const sheet = this.firstSheet(state.me);
    state.sheets[state.me.id] = sheet;
    localSheet.save(code, state.me.id, sheet, true);
    if (this.ctx.send({ t: 'sheet', sheet })) localSheet.save(code, state.me.id, sheet, false);
    this.ctx.rerender();
  }

  overlays() {
    return this.sheet ? [this.sheet.pickBar] : [];
  }

  menuNote() {
    return t().menuSaved;
  }

  menuItems(): Action[] {
    return [...this.inviteNarrator(), { label: t().clearTemp, run: () => this.sheet?.clearTemporary() }];
  }

  /** "Invite the narrator": for the player who created the room and so has its narrator key, until a narrator joins. */
  private inviteNarrator(): Action[] {
    const L = t();
    const { code, state } = this.ctx;
    const key = narratorKeys.get(code);
    if (!key || !state.me || state.members.some((m) => m.role === 'gm')) return [];
    return [
      {
        label: L.inviteNarrator,
        run: () => this.ctx.share(narratorUrl(code, key), L.inviteNarratorText, L.inviteNarratorCopied),
      },
    ];
  }

  accountItems(): Action[] {
    return [
      {
        label: t().leaveDelete,
        confirm: true,
        run: () => {
          this.ctx.send({ t: 'leave', deleteSheet: true });
          this.ctx.forgetSaved();
          this.ctx.exit();
        },
      },
    ];
  }

  destroy() {
    clearTimeout(this.sendTimer);
    this.diceOverlay.hide();
  }

  private changed(s: Sheet) {
    const { state, code } = this.ctx;
    if (!state.me) return;
    state.sheets[state.me.id] = s;
    localSheet.save(code, state.me.id, s, true);
    clearTimeout(this.sendTimer);
    this.sendTimer = window.setTimeout(() => this.sendPending(), 250);
  }

  /**
   * Sends a pending sheet edit now: a roll right after it uses the new scores (the server handles messages in order), and
   * leaving the room does not lose it.
   */
  sendPending() {
    clearTimeout(this.sendTimer);
    this.sendTimer = undefined;
    const me = this.ctx.state.me;
    const local = me && localSheet.load(this.ctx.code, me.id);
    if (!me || !local?.dirty) return;
    if (this.ctx.send({ t: 'sheet', sheet: local.sheet })) localSheet.save(this.ctx.code, me.id, local.sheet, false);
  }
}
