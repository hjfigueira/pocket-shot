/**
 * Progressive web app: service worker registration and the "Install app" option.
 *
 * Chromium browsers (Android, Chrome/Edge desktop) fire `beforeinstallprompt`; we keep it and show our own
 * button. iOS/iPadOS Safari has no prompt, so there the button explains "Share → Add to Home Screen".
 * Nothing is offered when the app already runs installed.
 */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | undefined;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

/** Running as an installed app (home screen / app window), not in a browser tab. */
const installed = () =>
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone/iPad Safari: can be added to the home screen, but only by hand. */
// iPadOS Safari presents itself as a Mac; a touch screen tells them apart
const ios = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** How this device can install the app right now: through the browser prompt, by hand (iOS), or not at all. */
export const installMode = (): 'prompt' | 'ios' | null =>
  installed() ? null : deferred ? 'prompt' : ios() ? 'ios' : null;

/** Shows the browser's install dialog. Resolves true if the user accepted. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  deferred = undefined;
  await e.prompt();
  const { outcome } = await e.userChoice;
  changed();
  return outcome === 'accepted';
}

/** Calls `f` whenever installMode() may have changed; returns an unsubscribe function. */
export function onInstallChange(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function setupPwa() {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    changed();
  });
  addEventListener('appinstalled', () => {
    deferred = undefined;
    changed();
  });
  // only the production build: in dev, Vite serves modules the worker should not get in the way of
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .catch((e: unknown) => console.warn('service worker not registered', e));
    });
  }
}
