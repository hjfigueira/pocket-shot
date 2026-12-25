import rapier from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  CAMERA_HEIGHT,
  DicePhysics,
  HALF_DIE,
  STEP,
  tableSize,
  type TableSize,
} from '../../client/src/room/dicephysics.js';

const PHONE = tableSize(412, 915);
const LANDSCAPE = tableSize(915, 412);
const SCREENS: [string, TableSize][] = [
  ['small phone', tableSize(360, 640)],
  ['phone', PHONE],
  ['phone on its side', LANDSCAPE],
  ['tablet', tableSize(1024, 768)],
];
const ONE_SECOND = 1 / STEP;
/** No throw takes this long (a minute), so a test that gets here has found dice that never settle. */
const TOO_MANY_STEPS = 60 / STEP;

type Die = DicePhysics['dice'][number];

const open: DicePhysics[] = [];
const newDice = (table: TableSize, count = 5) => {
  const physics = new DicePhysics(rapier, count, table);
  open.push(physics);
  return physics;
};

beforeAll(() => rapier.init());
afterEach(() => open.splice(0).forEach((physics) => physics.free()));

const speed = (die: Die) => Math.hypot(die.linvel().x, die.linvel().y, die.linvel().z);

/** The eight corners of a die, where they are on the table. */
function corners(die: Die) {
  const centre = die.translation();
  const q = die.rotation();
  const ends = [-HALF_DIE, HALF_DIE];
  return ends.flatMap((x) =>
    ends.flatMap((y) =>
      ends.map((z) => {
        // the usual formula to turn a point by a quaternion
        const tx = 2 * (q.y * z - q.z * y);
        const ty = 2 * (q.z * x - q.x * z);
        const tz = 2 * (q.x * y - q.y * x);
        return {
          x: centre.x + x + q.w * tx + q.y * tz - q.z * ty,
          y: centre.y + y + q.w * ty + q.z * tx - q.x * tz,
          z: centre.z + z + q.w * tz + q.x * ty - q.y * tx,
        };
      }),
    ),
  );
}

/** How far the furthest corner is outside the camera's view; negative when every die is fully visible. */
function outside(physics: DicePhysics, table: TableSize) {
  const distances = physics.dice.flatMap(corners).map(({ x, y, z }) => {
    const visible = 1 - y / CAMERA_HEIGHT; // the camera sees less of the higher levels
    return Math.max(Math.abs(x) - table.halfWidth * visible, Math.abs(z) - table.halfHeight * visible);
  });
  return Math.max(...distances);
}

/** Steps until the dice have settled, and returns how many steps that took. */
function settle(physics: DicePhysics, afterStep: () => void = () => undefined) {
  for (let steps = 1; steps < TOO_MANY_STEPS; steps++) {
    physics.step();
    afterStep();
    if (physics.settled) return steps;
  }
  throw new Error('the dice never settled');
}

/** Shakes the device hard, in a new direction ten times a second. */
function shake(physics: DicePhysics, seconds: number, afterStep: () => void) {
  for (let i = 0; i < seconds / STEP; i++) {
    const angle = Math.random() * 2 * Math.PI;
    if (i % 6 === 0) physics.moveDevice({ x: 40 * Math.cos(angle), y: 10, z: 40 * Math.sin(angle) });
    physics.step();
    afterStep();
  }
}

describe('the dice stay on the screen', () => {
  it.each(SCREENS)('%s: thrown and shaken, every corner is in view at every step', (_, table) => {
    let furthest = -Infinity;
    for (let i = 0; i < 12; i++) {
      const physics = newDice(table);
      const look = () => (furthest = Math.max(furthest, outside(physics, table)));
      look();
      physics.throwAll();
      if (i % 2 === 0) shake(physics, 2, look);
      settle(physics, look);
    }
    expect(furthest).toBeLessThanOrEqual(0);
  });

  it('turning the device brings the dice back inside, at rest and while they roll', () => {
    let furthest = -Infinity;
    for (let i = 0; i < 12; i++) {
      const physics = newDice(PHONE);
      physics.throwAll();
      for (let step = 0; step < i * 20; step++) physics.step();
      physics.resize(LANDSCAPE);
      const look = () => (furthest = Math.max(furthest, outside(physics, LANDSCAPE)));
      look();
      settle(physics, look);
    }
    expect(furthest).toBeLessThanOrEqual(0);
  });
});

describe('the tilt of the device', () => {
  /** Down for a device that is raised this many degrees on the side opposite to `x`, `z`. */
  const down = (x: number, z: number, degrees: number) => {
    const angle = (degrees * Math.PI) / 180;
    return { x: x * Math.sin(angle), y: -Math.cos(angle), z: z * Math.sin(angle) };
  };
  const SIDES_OF_SCREEN: [string, number, number][] = [
    ['right', 1, 0],
    ['left', -1, 0],
    ['bottom', 0, 1],
    ['top', 0, -1],
  ];
  // 45 degrees is how a phone is usually held; at 90 it stands upright
  const cases = SIDES_OF_SCREEN.flatMap(([side, x, z]) => [45, 90].map((degrees) => ({ side, x, z, degrees })));

  it.each(cases)('$degrees degrees to the $side: the dice end up there, flat and in view', ({ x, z, degrees }) => {
    let furthest = -Infinity;
    for (let i = 0; i < 8; i++) {
      const physics = newDice(PHONE);
      physics.tiltDevice(down(x, z, degrees));
      physics.throwAll();
      settle(physics, () => (furthest = Math.max(furthest, outside(physics, PHONE))));
      const edge = x === 0 ? PHONE.halfHeight : PHONE.halfWidth;
      const places = physics.dice.map((die) => (die.translation().x * x + die.translation().z * z) / edge);
      const average = places.reduce((sum, place) => sum + place, 0) / places.length;
      expect(average).toBeGreaterThan(0.3); // 0 is the middle, 1 the edge
      physics.dice.forEach((die) => expect(die.translation().y).toBeCloseTo(HALF_DIE, 1));
    }
    expect(furthest).toBeLessThanOrEqual(0);
  });

  // Regression: swinging the phone always held the dice at the top edge, because the arc of the hand pulls the phone
  // towards the wrist the whole time and the dice were pushed the other way.
  it.each([
    ['flat', 0, 0.5],
    ['held at 45 degrees', 45, 0],
  ])('a hand swinging the phone, %s, does not hold the dice at the top of the screen', (_, degrees, limit) => {
    const wristToPhone = 0.25; // metres
    const swingsPerSecond = 2.5;
    const widestAngle = 0.55; // radians, about 30 degrees to each side
    const pace = 2 * Math.PI * swingsPerSecond;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < 12; i++) {
      const physics = newDice(PHONE);
      physics.tiltDevice(down(0, 1, degrees));
      physics.throwAll();
      for (let time = 0; time < 5; time += STEP) {
        const turning = widestAngle * pace * Math.cos(pace * time);
        const sideways = -widestAngle * pace * pace * Math.sin(pace * time) * wristToPhone;
        physics.moveDevice({ x: sideways, y: 0, z: turning * turning * wristToPhone });
        physics.step();
        if (time < 1) continue;
        physics.dice.forEach((die) => (sum -= die.translation().z / PHONE.halfHeight));
        count += physics.dice.length;
      }
    }
    expect(sum / count).toBeLessThan(limit); // 1 is the top edge, 0 the middle
  });

  it('the dice wait in their places until the throw', () => {
    const physics = newDice(PHONE);
    const places = () => physics.dice.map((die) => [die.translation().x, die.translation().z]);
    const before = places();
    physics.tiltDevice(down(1, 0, 45));
    for (let i = 0; i < ONE_SECOND; i++) physics.step();
    places()
      .flat()
      .forEach((place, i) => expect(place).toBeCloseTo(before.flat()[i] ?? NaN, 2));
  });

  it('tilting still dice makes them roll again and restarts the wait', () => {
    const physics = newDice(PHONE);
    physics.throwAll();
    settle(physics);
    physics.tiltDevice(down(0, 1, 45));
    for (let i = 0; i < 10; i++) physics.step();
    expect(physics.settled).toBe(false);
    expect(settle(physics)).toBeGreaterThanOrEqual(ONE_SECOND);
  });
});

describe('when the roll is read', () => {
  it('never before the throw', () => {
    const physics = newDice(PHONE);
    for (let i = 0; i < 2 * ONE_SECOND; i++) physics.step();
    expect(physics.settled).toBe(false);
  });

  it('the dice roll for as long as the device moves', () => {
    const physics = newDice(PHONE);
    physics.throwAll();
    for (let second = 0; second < 15; second++) {
      let settled = false;
      let fastest = 0;
      shake(physics, 1, () => {
        settled ||= physics.settled;
        fastest = Math.max(fastest, ...physics.dice.map(speed));
      });
      expect(settled).toBe(false);
      expect(fastest).toBeGreaterThan(1);
    }
  });

  it('only after 1 second in which no die moved', () => {
    const physics = newDice(PHONE);
    physics.throwAll();
    let lastMoved = 0;
    let step = 0;
    const steps = settle(physics, () => {
      step++;
      const speeds = physics.dice.map(speed);
      if (Math.max(...speeds) > 0.2) lastMoved = step;
    });
    expect(steps - lastMoved).toBeGreaterThanOrEqual(ONE_SECOND);
  });

  it('a movement of the device during the wait restarts the wait; a trembling hand does not', () => {
    const physics = newDice(PHONE);
    physics.throwAll();
    settle(physics);
    physics.moveDevice({ x: 0.3, y: 0.3, z: 0.3 });
    physics.step();
    expect(physics.settled).toBe(true);

    physics.moveDevice({ x: 1, y: 0, z: 0 });
    physics.step();
    expect(physics.settled).toBe(false);
    settle(physics);
    physics.moveDevice({ x: 1, y: 0, z: 0 });
    for (let i = 0; i < (2 * ONE_SECOND) / 3; i++) physics.step();
    physics.moveDevice({ x: 1, y: 0, z: 0 });
    expect(settle(physics)).toBeGreaterThanOrEqual(ONE_SECOND);
  });

  it('every die then lies flat on the table', () => {
    for (let i = 0; i < 20; i++) {
      const physics = newDice(tableSize(360, 640));
      physics.throwAll();
      settle(physics);
      physics.dice.forEach((die) => expect(die.translation().y).toBeCloseTo(HALF_DIE, 1));
    }
  });
});

describe('the faces', () => {
  it('throwing the luck die again leaves the other dice where they are', () => {
    const physics = newDice(PHONE);
    physics.throwAll();
    settle(physics);
    const others = () => physics.dice.slice(1).map((die) => [die.translation(), die.rotation()]);
    const before = others();
    const facesBefore = physics.faces().slice(1);
    physics.throwOnly(0);
    expect(physics.settled).toBe(false);
    settle(physics);
    expect(others()).toEqual(before);
    expect(physics.faces().slice(1)).toEqual(facesBefore);
  });

  // The limits are more than 5 standard deviations from the expected number, so chance alone does not fail these.
  const countFaces = (faces: number[]) => [1, 2, 3, 4, 5, 6].map((value) => faces.filter((f) => f === value).length);

  it.each([
    ['level', { x: 0, y: -1, z: 0 }],
    ['held at 45 degrees', { x: 0, y: -1, z: 1 }],
  ])('every value comes up about equally often, %s', (_, down) => {
    const faces: number[] = [];
    for (let i = 0; i < 120; i++) {
      const physics = newDice(PHONE);
      physics.tiltDevice(down);
      physics.throwAll();
      settle(physics);
      faces.push(...physics.faces());
    }
    for (const count of countFaces(faces)) {
      expect(count).toBeGreaterThan(50); // 100 expected
      expect(count).toBeLessThan(150);
    }
  });

  // Regression: a throw favours the side that was up, so the luck die thrown again after a 1 gave another 1 in 36%.
  it('a die thrown again after a 1 is as fair as any other', () => {
    const faces: number[] = [];
    while (faces.length < 400) {
      const physics = newDice(PHONE, 1);
      if (physics.faces()[0] === 1) {
        physics.throwOnly(0);
        settle(physics);
        faces.push(...physics.faces());
      }
      open.splice(0).forEach((used) => used.free());
    }
    for (const count of countFaces(faces)) {
      expect(count).toBeGreaterThan(26); // 67 expected
      expect(count).toBeLessThan(107);
    }
  });
});
