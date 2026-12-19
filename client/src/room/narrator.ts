import { createSheet, type SheetView } from '../sheet';
import { t } from '../i18n';
import { initials } from './util';
import { qrSvg, roomUrl } from './qr';
import { narratorKeys } from '../store';
import type { Member, ServerMsg } from '../../../shared/protocol';
import type { RoleView, RoomContext, Slide, Action } from './view';

/**
 * Narrator: sees every player's sheet live (read-only) and manages the room.
 * Narrator tools belong here, or in modules under room/narrator/ that this view wires in through
 * slides(), menuItems(), memberActions() and onMessage().
 */
export class NarratorView implements RoleView {
  /** Read-only sheet per player, rebuilt on every render. */
  private views = new Map<string, SheetView>();

  constructor(private ctx: RoomContext) {}

  joinFields() {
    return { gmKey: narratorKeys.get(this.ctx.code) };
  }

  onMessage(m: ServerMsg) {
    if (m.t === 'gmInvite') {
      const L = t();
      this.ctx.share(`${location.origin}/r/${this.ctx.code}#gm=${encodeURIComponent(m.key)}`, L.gmInviteText, L.gmInviteCopied);
    }
    if (m.t === 'sheet') {
      const v = this.views.get(m.memberId);
      if (v) v.set(m.sheet); else this.ctx.rerender();
    }
    if (m.t === 'sheetRemoved') this.ctx.rerender();
  }

  slides(): Slide[] {
    const L = t(), { state, code } = this.ctx;
    this.views.clear();
    const players = state.members.filter((m) => m.role === 'player' && state.sheets[m.id]);
    if (!players.length) {
      const w = document.createElement('article');
      w.className = 'p waiting';
      w.innerHTML = `<div><h2 class="w-title">${L.waiting}</h2><p>${L.waitingHint}</p><p class="bigcode">${code}</p><div class="w-qr">${qrSvg(roomUrl(code), `${L.roomQr}: ${roomUrl(code)}`)}<p>${L.scanToJoin}</p></div></div>`;
      return [{ label: L.sheet, el: w }];
    }
    return players.map((p) => {
      const view = createSheet(state.sheets[p.id], { readOnly: true });
      this.views.set(p.id, view);
      return { label: initials(p.name), el: view.el, memberId: p.id };
    });
  }

  menuItems(): Action[] {
    return [{ label: t().gmInvite, confirm: true, run: () => this.ctx.send({ t: 'gmInvite' }) }];
  }

  memberActions(m: Member): Action[] {
    const L = t(), out: Action[] = [];
    if (this.views.has(m.id)) out.push({ label: L.viewSheet, run: () => this.ctx.showMember(m.id) });
    if (m.role === 'player') out.push({ label: L.kick, confirm: true, run: () => this.ctx.send({ t: 'kick', memberId: m.id }) });
    return out;
  }
}
