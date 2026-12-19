import { esc } from './room/util';

/**
 * A modal yes/no question. Resolves true for `ok`, false for `cancel`, Escape or a tap outside the box.
 * Works on any screen (home or room), so it is appended to the page body.
 */
export function confirmDialog(text: string, ok: string, cancel: string): Promise<boolean> {
  return new Promise((resolve) => {
    const modal = document.createElement('div');
    modal.className = 'modal confirm';
    modal.innerHTML = `<div class="mbox" role="alertdialog" aria-modal="true" aria-labelledby="confirm-text"><p class="mtext" id="confirm-text">${esc(text)}</p>
<div class="mactions"><button type="button" data-a="cancel">${esc(cancel)}</button><button type="button" class="ok" data-a="ok">${esc(ok)}</button></div></div>`;
    const done = (answer: boolean) => { modal.remove(); removeEventListener('keydown', onKey); resolve(answer); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') done(false); };
    modal.querySelector('[data-a=cancel]')!.addEventListener('click', () => done(false));
    modal.querySelector('[data-a=ok]')!.addEventListener('click', () => done(true));
    modal.addEventListener('click', (e) => { if (e.target === modal) done(false); });
    addEventListener('keydown', onKey);
    document.body.append(modal);
    (modal.querySelector('[data-a=cancel]') as HTMLElement).focus();
  });
}
