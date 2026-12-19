import { current, type Sheet } from './sheet.js';

export type D6 = () => number;
export const cryptoD6: D6 = () => {
  const b = new Uint8Array(1);
  // rejection sampling keeps the die fair
  for (;;) {
    globalThis.crypto.getRandomValues(b);
    const byte = b[0] ?? 255; // the array always has one byte; 255 would just be rejected and rolled again
    if (byte < 252) return (byte % 6) + 1;
  }
};

interface AttrRoll {
  attr: number;
  score: number;
  dice: number[];
  hits: number;
}
export interface LuckyRoll {
  dice: number[];
  hits: number;
}
export interface RollResult {
  attrs: [AttrRoll, AttrRoll];
  lucky: LuckyRoll;
  total: number;
}

/** Lucky die: 1 = +2 and roll again (repeats on every 1); 2-3 = +1; 4-5 = 0; 6 = -2, but a 6 after an explosion counts 0. */
export function rollLucky(d6: D6): LuckyRoll {
  const dice: number[] = [];
  let hits = 0;
  for (;;) {
    const r = d6();
    dice.push(r);
    if (r === 1) {
      hits += 2;
      continue;
    }
    if (r <= 3) hits += 1;
    else if (r === 6 && dice.length === 1) hits -= 2;
    return { dice, hits };
  }
}

/** Two dice per attribute; each die at or below the current score is a hit. A score of 0 rolls no dice. */
function rollAttr(sheet: Sheet, attr: number, d6: D6): AttrRoll {
  const score = current(sheet, attr);
  const dice = score > 0 ? [d6(), d6()] : [];
  return { attr, score, dice, hits: dice.filter((d) => d <= score).length };
}

export function rollTest(sheet: Sheet, a: number, b: number, d6: D6 = cryptoD6): RollResult {
  const attrs: [AttrRoll, AttrRoll] = [rollAttr(sheet, a, d6), rollAttr(sheet, b, d6)];
  const lucky = rollLucky(d6);
  return { attrs, lucky, total: attrs[0].hits + attrs[1].hits + lucky.hits };
}
