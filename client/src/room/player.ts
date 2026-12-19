import { createSheet, type SheetView } from '../sheet';
import { t } from '../i18n';
import { rooms, localSheet } from '../store';
import { emptySheet, type Sheet } from '../../../shared/sheet';
import type { ServerMsg } from '../../../shared/protocol';
import type { RoleView, RoomContext, Slide, Action } from './view';

/** Player: edits their own sheet (saved locally first, synced to the server) and picks attributes to roll. */
export class PlayerView implements RoleView {
  private sheet?: SheetView;
  private sendTimer?: number;

  constructor(private ctx: RoomContext) {}

  joinFields() {
    return { sheet: localSheet.load(this.ctx.code)?.sheet ?? emptySheet() };
  }

  onJoined(m: Extract<ServerMsg, { t: 'joined' }>) {
    const { code, state } = this.ctx;
    const local = localSheet.load(code);
    // edits made while offline win over the server copy
    if (local?.dirty) { state.sheets[m.you.id] = local.sheet; this.ctx.send({ t: 'sheet', sheet: local.sheet }); }
    localSheet.save(code, state.sheets[m.you.id], false);
  }

  onMessage(m: ServerMsg) {
    if (m.t === 'sheet' && m.memberId === this.ctx.state.me?.id) {
      this.sheet?.set(m.sheet);
      localSheet.save(this.ctx.code, m.sheet, false);
    }
  }

  slides(): Slide[] {
    const L = t(), { state, code } = this.ctx;
    const s = state.me ? state.sheets[state.me.id] : localSheet.load(code)?.sheet;
    this.sheet = createSheet(s ?? emptySheet(), {
      onChange: (x) => this.changed(x),
      onRoll: (a, b) => { this.flush(); if (!this.ctx.send({ t: 'roll', attrs: [a, b] })) this.ctx.toast(L.offline); },
    });
    return [{ label: L.sheet, el: this.sheet.el }];
  }

  overlays() {
    return this.sheet ? [this.sheet.pickBar] : [];
  }

  menuNote() { return t().menuSaved; }

  menuItems(): Action[] {
    return [{ label: t().clearTemp, run: () => this.sheet?.clearTemporary() }];
  }

  leaveItems(): Action[] {
    return [{
      label: t().leaveDelete, confirm: true,
      run: () => { this.ctx.send({ t: 'leave', deleteSheet: true }); rooms.forget(this.ctx.code, 'player'); this.ctx.exit(); },
    }];
  }

  destroy() { clearTimeout(this.sendTimer); }

  private changed(s: Sheet) {
    const { state, code } = this.ctx;
    if (!state.me) return;
    state.sheets[state.me.id] = s;
    localSheet.save(code, s, true);
    clearTimeout(this.sendTimer);
    this.sendTimer = window.setTimeout(() => this.flush(), 250);
  }

  /** Sends a pending sheet edit now, so a roll right after it uses the new scores (the server handles messages in order). */
  private flush() {
    clearTimeout(this.sendTimer);
    this.sendTimer = undefined;
    const local = localSheet.load(this.ctx.code);
    if (!this.ctx.state.me || !local?.dirty) return;
    if (this.ctx.send({ t: 'sheet', sheet: local.sheet })) localSheet.save(this.ctx.code, local.sheet, false);
  }
}
