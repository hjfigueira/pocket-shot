import qrcode from 'qrcode-generator';
import { esc } from './util';

/**
 * A QR code for `text` as an SVG string: one path of dark modules with a 4-module quiet zone.
 * Built from the module grid rather than the library's own markup, so there are no inline styles (the CSP forbids them).
 */
export function qrSvg(text: string, label: string): string {
  const qr = qrcode(0, 'M'); // smallest version that fits; 'M' survives a smudged or glare-y screen
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(),
    q = 4,
    size = n + 2 * q;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      // merge horizontal runs into one rectangle
      let w = 1;
      while (c + w < n && qr.isDark(r, c + w)) w++;
      d += `M${c + q} ${r + q}h${w}v1h-${w}z`;
      c += w - 1;
    }
  }
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

/** The link a QR code and the share button point to: the room's join page. Never carries a narrator key. */
export const roomUrl = (code: string) => `${location.origin}/r/${code}`;

/** The link inside a recovery key QR code. The key is in the fragment, so it never reaches the server in a request. */
export const recoveryUrl = (code: string, token: string) =>
  `${location.origin}/r/${code}#k=${encodeURIComponent(token)}`;
