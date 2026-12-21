import { esc, findElement } from './room/util';

let cancelOpen: (() => void) | undefined;

/** Closes the open question, if there is one, as "cancel": the screen that asked it is going away. */
export const cancelDialog = () => cancelOpen?.();

/**
 * A modal yes/no question. Resolves true for `ok`, false for `cancel`, Escape or a tap outside the box.
 * Works on any screen (home or room), so it is appended to the page body.
 */
export function confirmDialog(text: string, ok: string, cancel: string): Promise<boolean> {
  cancelDialog();
  return new Promise((resolve) => {
    const modal = document.createElement('div');
    modal.className = 'modal confirm';
    modal.innerHTML = `<div class="mbox" role="alertdialog" aria-modal="true" aria-labelledby="confirm-text"><p class="mtext" id="confirm-text">${esc(text)}</p>
<div class="mactions"><button type="button" data-a="cancel">${esc(cancel)}</button><button type="button" class="ok" data-a="ok">${esc(ok)}</button></div></div>`;
    const done = (answer: boolean) => {
      modal.remove();
      removeEventListener('keydown', onKey);
      cancelOpen = undefined;
      resolve(answer);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') done(false);
    };
    cancelOpen = () => done(false);
    const cancelButton = findElement(modal, '[data-a=cancel]', HTMLButtonElement);
    cancelButton.addEventListener('click', () => done(false));
    findElement(modal, '[data-a=ok]', HTMLButtonElement).addEventListener('click', () => done(true));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) done(false);
    });
    addEventListener('keydown', onKey);
    document.body.append(modal);
    cancelButton.focus();
  });
}
