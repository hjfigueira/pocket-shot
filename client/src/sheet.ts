import { cnd, current, normalizeSheet, type Sheet } from '../../shared/sheet';
import { t } from './i18n';
import { esc, findElement } from './room/util';

let loadSettings = () => ({ threeDdice: false }) as { threeDdice: boolean };
export function setSheetSettings(loader: () => { threeDdice: boolean }) {
  loadSettings = loader;
}

const DIE =
  '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="2.5" width="15" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="7" cy="7" r="1.5" fill="currentColor"/><circle cx="13" cy="13" r="1.5" fill="currentColor"/><circle cx="13" cy="7" r="1.5" fill="currentColor"/><circle cx="7" cy="13" r="1.5" fill="currentColor"/></svg>';

export interface SheetOptions {
  readOnly?: boolean;
  /** Called after every local change (players only). */
  onChange?: (s: Sheet) => void;
  /** Called with the two attributes picked for a roll. */
  onRoll?: (a: number, b: number) => void;
  /** When 3D dice mode is active: called with the two attribute indices when the player picks them. */
  onRoll3D?: (a: number, b: number) => void;
}

/** The interactive character sheet (model C). Returns the panel element and a setter for remote updates. */
export function createSheet(initial: Sheet, opts: SheetOptions = {}) {
  const L = t();
  let st = normalizeSheet(initial);
  const ro = !!opts.readOnly;
  const box = (k: string) => `<i role="checkbox" aria-checked="false" tabindex="0" class="k ${k}"></i>`;
  const lines = (k: string, label: string, n: number) =>
    `<div class="f ln fld" data-n="${n}"><u><b>${label}</b></u>${'<u></u>'.repeat(n - 1)}<textarea data-k="${k}" rows="${n - 1}" aria-label="${label}" spellcheck="false"${ro ? ' readonly' : ''}></textarea></div>`;
  const attr = (i: number) => {
    const n = L.attrs[i];
    return `<li class="at"><button type="button" class="roll" aria-pressed="false" aria-label="${L.pickRoll}: ${n}"${ro ? ' hidden' : ''}>${DIE}</button><div class="ab"><div class="ah"><b>${n}</b><span class="st"><button type="button" class="dn" aria-label="${L.dec} ${n}"${ro ? ' hidden' : ''}>−</button><output aria-label="${n}">0</output><button type="button" class="up" aria-label="${L.inc} ${n}"${ro ? ' hidden' : ''}>+</button></span></div></div><span class="c">${box('kt').repeat(5)}</span></li>`;
  };
  const el = document.createElement('article');
  el.className = 'p cover' + (ro ? ' ro' : '');
  el.setAttribute('aria-label', L.sheet);
  el.innerHTML = `<label class="f name"><b>${L.name}</b><input data-k="name" autocomplete="off" spellcheck="false" maxlength="60"${ro ? ' readonly' : ''}></label>
${lines('desc', L.desc, 4)}${lines('theme', L.theme, 4)}
<div class="death"><b>CND</b><output class="cnd" aria-label="${L.cndLabel}">0</output><span>${box('kx').repeat(10)}</span></div>
<div class="two bx"><div><h3>${L.mind}</h3><ul>${[0, 1, 2, 3].map(attr).join('')}</ul></div><div><h3>${L.body}</h3><ul>${[4, 5, 6, 7].map(attr).join('')}</ul></div></div>
<div class="two it">${lines('items', L.items, 7)}${lines('notes', L.notes, 7)}</div>`;

  const AT = [...el.querySelectorAll<HTMLLIElement>('.bx li.at')];
  const HB = [...el.querySelectorAll<HTMLElement>('.death .k')];
  const fields = [...el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-k]')];
  // full score and boxes crossed out of attribute i; st is always normalized (8 of each), so the 0 is never used
  const full = (i: number) => st.v[i] ?? 0;
  const crossed = (i: number) => st.t[i] ?? 0;

  const paint = () => {
    AT.forEach((li, i) => {
      const v = full(i),
        tt = Math.min(crossed(i), v),
        avail = v - tt;
      st.t[i] = tt;
      findElement(li, 'output', HTMLOutputElement).textContent = String(v);
      findElement(li, '.dn', HTMLButtonElement).disabled = v <= 0;
      findElement(li, '.up', HTMLButtonElement).disabled = v >= 5;
      // available markers on the left, boxes removed by tiredness/harm after them, unused slots hatched
      li.querySelectorAll<HTMLElement>('.k').forEach((k, j) => {
        const off = j >= v,
          on = j < avail,
          gone = !off && !on;
        k.classList.toggle('off', off);
        k.classList.toggle('on', on);
        k.classList.toggle('gone', gone);
        k.setAttribute('aria-checked', String(on));
        k.setAttribute('aria-disabled', String(off || ro));
        k.tabIndex = off || ro ? -1 : 0;
      });
    });
    const c = cnd(st);
    st.h = Math.min(st.h, c);
    findElement(el, '.cnd', HTMLOutputElement).textContent = String(c);
    HB.forEach((k, j) => {
      const off = j >= c,
        on = j < st.h;
      k.classList.toggle('off', off);
      k.classList.toggle('on', on);
      k.setAttribute('aria-checked', String(on));
      k.setAttribute('aria-disabled', String(off || ro));
      k.tabIndex = off || ro ? -1 : 0;
    });
  };
  const fillFields = () =>
    fields.forEach((f) => {
      const v = st.f[f.dataset.k as keyof Sheet['f']] ?? '';
      if (f.value !== v && document.activeElement !== f) f.value = v;
    });
  const changed = () => {
    paint();
    opts.onChange?.(structuredClone(st));
  };
  /** Tap box n: mark up to n. Tap the last marked box: unmark it. */
  const fill = (cur: number, i: number) => (cur === i + 1 ? i : i + 1);
  const onKey = (f: () => void) => (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      f();
    }
  };

  // roll selection: up to two attributes, a third replaces the oldest; any tap on a selected block clears it
  let pick: number[] = [];
  const pickBar = document.createElement('div');
  pickBar.className = 'pick';
  pickBar.setAttribute('role', 'status');
  pickBar.setAttribute('aria-live', 'polite');
  pickBar.innerHTML = `<span></span><button type="button" aria-label="${L.clearPick}">✕</button>`;
  const showPick = () => {
    AT.forEach((li, i) => {
      const on = pick.includes(i);
      li.classList.toggle('sel', on);
      findElement(li, '.roll', HTMLButtonElement).setAttribute('aria-pressed', String(on));
    });
    pickBar.classList.toggle('show', pick.length > 0);
    const named = (i: number) => `${L.attrs[i]} ${current(st, i)}`;
    const [first, second] = pick;
    findElement(pickBar, 'span', HTMLSpanElement).textContent =
      first === undefined
        ? ''
        : second === undefined
          ? `${named(first)} + ?`
          : `${named(first)} + ${named(second)} · ${L.rolling}`;
  };
  const clearPick = () => {
    pick = [];
    showPick();
  };

  if (!ro) {
    AT.forEach((li, i) => {
      findElement(li, '.dn', HTMLButtonElement).addEventListener('click', () => {
        st.v[i] = Math.max(0, full(i) - 1);
        changed();
      });
      findElement(li, '.up', HTMLButtonElement).addEventListener('click', () => {
        st.v[i] = Math.min(5, full(i) + 1);
        changed();
      });
      li.querySelectorAll<HTMLElement>('.k').forEach((k, j) => {
        // tap an available marker: remove it and the ones after it; tap a removed box: bring markers back up to it
        const f = () => {
          const v = full(i);
          if (j >= v) return;
          const avail = v - crossed(i);
          st.t[i] = v - (j < avail ? j : j + 1);
          changed();
        };
        k.addEventListener('click', f);
        k.addEventListener('keydown', onKey(f));
      });
      findElement(li, '.roll', HTMLButtonElement).addEventListener('click', () => {
        pick.push(i);
        if (pick.length > 2) pick.shift();
        showPick();
        const [a, b] = pick;
        if (a !== undefined && b !== undefined) {
          const s = loadSettings();
          if (s.threeDdice) {
            opts.onRoll3D?.(a, b);
          } else {
            opts.onRoll?.(a, b);
          }
          setTimeout(clearPick, 900);
        }
      });
      li.addEventListener(
        'click',
        (e) => {
          if (!li.classList.contains('sel')) return;
          e.stopPropagation();
          e.preventDefault();
          pick = pick.filter((x) => x !== i);
          showPick();
        },
        true,
      );
    });
    HB.forEach((k, j) => {
      const f = () => {
        if (k.classList.contains('off')) return;
        st.h = fill(st.h, j);
        changed();
      };
      k.addEventListener('click', f);
      k.addEventListener('keydown', onKey(f));
    });
    findElement(pickBar, 'button', HTMLButtonElement).addEventListener('click', clearPick);
    fields.forEach((f) =>
      f.addEventListener('input', () => {
        if (f instanceof HTMLTextAreaElement) {
          const max = f.rows,
            v = f.value.split('\n');
          if (v.length > max) f.value = v.slice(0, max).join('\n');
          while (f.scrollHeight > f.clientHeight + 1 && f.value.length) f.value = f.value.slice(0, -1);
        }
        st.f[f.dataset.k as keyof Sheet['f']] = f.value;
        opts.onChange?.(structuredClone(st));
      }),
    );
  }
  fillFields();
  paint();

  return {
    el,
    pickBar,
    get: () => structuredClone(st),
    /** Applies a sheet that came from the server or another device. */
    set: (s: Sheet) => {
      st = normalizeSheet(s);
      fillFields();
      paint();
    },
    clearTemporary: () => {
      st.t = st.t.map(() => 0);
      st.h = 0;
      changed();
    },
    escName: () => esc(st.f.name ?? ''),
  };
}
export type SheetView = ReturnType<typeof createSheet>;
