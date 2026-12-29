import { describe, expect, it } from 'vitest';
import { cleanPath, readAddress } from '../../client/src/address.js';

describe('readAddress (home: a room link, or the home screen)', () => {
  it.each(['/', '/start', '/join', '/new', '/return', '/unknown', '/r/ABCD23456', '/r/AB'])(
    '%s is the home screen',
    (path) => expect(readAddress(path)).toEqual({}),
  );

  it.each([
    ['/r/ABCD2345', 'ABCD2345'],
    ['/r/abcd2345', 'ABCD2345'],
    ['/r/ABC234', 'ABC234'],
  ])('%s is the link of room %s', (path, code) => expect(readAddress(path)).toEqual({ code }));

  it('reads the key of a narrator link and of an old recovery link', () => {
    expect(readAddress('/r/ABCD2345', '#gm=KEY')).toEqual({ code: 'ABCD2345', gmKey: 'KEY' });
    expect(readAddress('/r/ABCD2345', '#k=KEY')).toEqual({ code: 'ABCD2345', oldKey: 'KEY' });
  });

  it('reads no key without a room code', () => expect(readAddress('/join', '#gm=KEY')).toEqual({}));

  it.each(['pt', 'en'])('reads "Create a room" from the rules page in %s', (lang) =>
    expect(readAddress('/', `#create&lang=${lang}`)).toEqual({ create: true, lang }),
  );

  it('ignores a language the app does not have, and one without "Create a room"', () => {
    expect(readAddress('/', '#create&lang=xx')).toEqual({ create: true });
    expect(readAddress('/', '#lang=pt')).toEqual({});
  });

  it('a room link does not open "Create a room"', () =>
    expect(readAddress('/r/ABCD2345', '#create&lang=pt')).toEqual({ code: 'ABCD2345' }));
});

it('the clean path has the code but no key', () => {
  expect(cleanPath(readAddress('/r/abcd2345', '#gm=KEY'))).toBe('/r/ABCD2345');
  expect(cleanPath(readAddress('/r/ABCD2345', '#k=KEY'))).toBe('/r/ABCD2345');
  expect(cleanPath(readAddress('//unknown'))).toBe('/');
});
