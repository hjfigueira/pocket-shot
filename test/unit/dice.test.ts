import { describe, expect, it } from 'vitest';
import { rollLucky, rollTest } from '../../shared/dice.js';
import { normalizeSheet, cnd } from '../../shared/sheet.js';

const seq =
  (...xs: number[]) =>
  () => {
    const x = xs.shift();
    if (x === undefined) throw new Error('out of dice');
    return x;
  };

describe('Lucky die', () => {
  it('explodes on 1 and keeps rolling', () => expect(rollLucky(seq(1, 1, 3))).toEqual({ dice: [1, 1, 3], hits: 5 }));
  it('a 6 after an explosion counts nothing', () => expect(rollLucky(seq(1, 6))).toEqual({ dice: [1, 6], hits: 2 }));
  it('a 6 on the first roll fumbles', () => expect(rollLucky(seq(6))).toEqual({ dice: [6], hits: -2 }));
  it('2-3 add one, 4-5 add nothing', () => {
    expect(rollLucky(seq(2)).hits).toBe(1);
    expect(rollLucky(seq(5)).hits).toBe(0);
  });
});

describe('test roll', () => {
  const sheet = normalizeSheet({ v: [3, 4, 2, 1, 3, 4, 1, 2], t: [1, 0, 0, 0, 0, 0, 0, 0] });
  it('uses current scores (full minus crossed boxes)', () => {
    // Memória is 3 with 1 crossed out, so it hits on 2 or less
    const r = rollTest(sheet, 0, 1, seq(2, 3, 4, 5, 4));
    expect(r.attrs[0]).toMatchObject({ score: 2, dice: [2, 3], hits: 1 });
    expect(r.attrs[1]).toMatchObject({ score: 4, dice: [4, 5], hits: 1 });
    expect(r.total).toBe(2);
  });
  it('an attribute at 0 rolls no dice and totals can go negative', () => {
    const z = normalizeSheet({ v: [0, 0, 0, 0, 0, 0, 0, 0] });
    expect(rollTest(z, 0, 1, seq(6)).total).toBe(-2);
  });
});

describe('sheet normalization', () => {
  it('clamps values and temporary boxes', () => {
    const s = normalizeSheet({ v: [9, -1, 3], t: [9, 0, 5], h: 99, f: { name: 'x'.repeat(200), evil: 'no' } });
    expect(s.v.slice(0, 3)).toEqual([5, 0, 3]);
    expect(s.t.slice(0, 3)).toEqual([5, 0, 3]);
    expect(s.f.name).toHaveLength(60);
    expect((s.f as Record<string, string>).evil).toBeUndefined();
    expect(s.h).toBe(cnd(s));
  });
  it('CND is half the BODY score rounded up', () =>
    expect(cnd(normalizeSheet({ v: [0, 0, 0, 0, 3, 4, 1, 3] }))).toBe(6));
});
