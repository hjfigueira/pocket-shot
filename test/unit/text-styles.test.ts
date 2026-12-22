import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// Text styles drifted to more than 30 combinations once; they are now named in one place (:root in style.css).
test('style.css sets fonts only through the --text-* styles', () => {
  const css = readFileSync('client/src/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const fonts = [...css.matchAll(/^\s+(font|font-size|font-weight|font-family):\s*(.+);/gm)].map(
    (m) => `${m[1]}: ${m[2]}`,
  );
  expect(fonts.length).toBeGreaterThan(0);
  expect(fonts.filter((f) => !/^font: (inherit|var\(--text-[a-z-]+\))$/.test(f))).toEqual(['font-family: inherit']);
});
