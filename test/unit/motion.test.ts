import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listenToDevice, type ScreenVector } from '../../client/src/room/motion.js';

/** The page's window, as far as the sensors need it. */
let page: EventTarget;
const orientation = { angle: 0 };

beforeEach(() => {
  page = new EventTarget();
  orientation.angle = 0;
  vi.stubGlobal('window', page);
  vi.stubGlobal('screen', { orientation });
});
afterEach(() => vi.unstubAllGlobals());

const send = (type: string, reading: object) => page.dispatchEvent(Object.assign(new Event(type), reading));

function listen() {
  const seen: { down?: ScreenVector; acceleration?: ScreenVector } = {};
  const stop = listenToDevice({
    onTilt: (down) => (seen.down = down),
    onMotion: (acceleration) => (seen.acceleration = acceleration),
  });
  return { seen, stop };
}

const expectVector = (v: ScreenVector | undefined, x: number, y: number, z: number) => {
  expect(v?.x).toBeCloseTo(x);
  expect(v?.y).toBeCloseTo(y);
  expect(v?.z).toBeCloseTo(z);
};

describe('the angle of the device, on the axes of the screen', () => {
  it.each([
    ['flat on a table: into the screen', 0, 0, 0, [0, -1, 0]],
    ['upright: the bottom of the screen', 90, 0, 0, [0, 0, 1]],
    ['right side lowered: the right of the screen', 0, 90, 0, [1, 0, 0]],
    ['on its left side, picture turned: the bottom of the screen', 0, -90, 90, [0, 0, 1]],
    ['on its right side, picture turned: the bottom of the screen', 0, 90, 270, [0, 0, 1]],
  ])('%s', (_, beta, gamma, angle, [x = 0, y = 0, z = 0]) => {
    const { seen } = listen();
    orientation.angle = angle;
    send('deviceorientation', { beta, gamma });
    expectVector(seen.down, x, y, z);
  });

  it('a computer without the sensor reports nothing', () => {
    const { seen } = listen();
    send('deviceorientation', { beta: null, gamma: null });
    expect(seen.down).toBeUndefined();
  });
});

describe('the movement of the device', () => {
  const toTheRight = { acceleration: { x: 5, y: 0, z: 0 }, accelerationIncludingGravity: { x: 5, y: 0, z: 9.8 } };
  const reversed = { acceleration: { x: -5, y: 0, z: 0 }, accelerationIncludingGravity: { x: -5, y: 0, z: -9.8 } };

  it.each([
    ['as the standard says', toTheRight],
    ['with the opposite sign, as reported for iPhones', reversed],
  ])('to the right, %s', (_, reading) => {
    const { seen } = listen();
    send('deviceorientation', { beta: 0, gamma: 0 });
    send('devicemotion', reading);
    expectVector(seen.acceleration, 5, 0, 0);
  });

  it('nothing is reported after stopping', () => {
    const { seen, stop } = listen();
    stop();
    send('deviceorientation', { beta: 0, gamma: 0 });
    send('devicemotion', toTheRight);
    expect(seen).toEqual({});
  });
});
