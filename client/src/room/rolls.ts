import { t } from '../i18n';
import { esc, findElement } from './util';
import type { RollEntry } from '../../../shared/protocol';

const dieSvg = (n: number, cls: string) =>
  `<svg class="d ${cls}" aria-hidden="true"><use href="#d${Math.min(6, Math.max(1, n))}"/></svg>`;

export function rollHtml(r: Pick<RollEntry, 'name' | 'result' | 'at'>, full = true) {
  const L = t(),
    res = r.result;
  const attrs = res.attrs
    .map(
      (a) =>
        `<div class="ra"><span>${esc(L.attrs[a.attr] ?? '')} <small>${a.score}</small></span><span class="rd">${a.dice.length ? a.dice.map((d) => dieSvg(d, d <= a.score ? 'hit' : 'nil')).join('') : '<em>—</em>'}</span></div>`,
    )
    .join('');
  const lucky = `<div class="ra"><span>${L.lucky}</span><span class="rd">${res.lucky.dice.map((d, i) => dieSvg(d, d === 1 ? 'hit' : d <= 3 ? 'hit' : d === 6 && i === 0 ? 'bad' : 'nil')).join('<em>→</em>')}</span></div>`;
  const time = new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `<div class="rh"><b>${esc(r.name)}</b>${full ? '' : `<small>${time}</small>`}<strong>${L.hits(res.total)}</strong></div>${attrs}${lucky}`;
}

/** A card that pops up for a new roll and goes away on tap or after 7 s; at most two at a time. */
export function showRollCard(box: Element, r: RollEntry) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'rollcard';
  card.innerHTML = rollHtml(r);
  box.prepend(card);
  while (box.children.length > 2) box.lastElementChild?.remove();
  const kill = () => {
    card.classList.add('out');
    setTimeout(() => card.remove(), 250);
  };
  card.addEventListener('click', kill);
  setTimeout(kill, 7000);
}

/** The roll history dialog, newest first. */
export function openRollHistory(modal: HTMLElement, rolls: RollEntry[]) {
  const L = t();
  modal.innerHTML = `<div class="mbox" role="dialog" aria-modal="true" aria-label="${L.rolls}"><header><h2>${L.rolls}</h2><button type="button" data-a="close">${L.close}</button></header>
<div class="mlist">${
    rolls.length
      ? [...rolls]
          .reverse()
          .map((r) => `<div class="rollcard static">${rollHtml(r, false)}</div>`)
          .join('')
      : `<p>${L.noRolls}</p>`
  }</div></div>`;
  modal.hidden = false;
  const close = () => (modal.hidden = true);
  findElement(modal, '[data-a=close]', HTMLButtonElement).addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
}
