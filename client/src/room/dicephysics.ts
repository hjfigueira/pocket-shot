import type { RigidBody, Rotation, Vector } from '@dimforge/rapier3d-compat';

/**
 * The dice as physical objects: the table, the walls, the throw, and reading which faces point up.
 * Nothing here draws or touches the page, so it can be tested without a browser.
 *
 * On screen +x is right, +z is down and +y comes out of the screen, towards the player.
 */

/** Rapier is passed in, because the app only downloads it for players who turn 3D dice on. */
export type Rapier = (typeof import('@dimforge/rapier3d-compat'))['default'];

/** Half the width and height of the table that the screen shows, in dice. */
export interface TableSize {
  halfWidth: number;
  halfHeight: number;
}

/** Seconds of dice time per physics step (Rapier's default). */
export const STEP = 1 / 60;
/** Half the edge of a die; a die is 1 unit wide. */
export const HALF_DIE = 0.5;
/** How far above the table the camera is. The walls run from the edges of the table to the camera. */
export const CAMERA_HEIGHT = 14;
/** How many dice fit across the shorter side of the screen. */
const SHORT_SIDE = 6.6;
/** An invisible lid keeps the dice between the camera and the table. */
const LID_HEIGHT = 4;
/** The walls stand slightly inside the edges of the screen, to hide the tiny overlap of a hard hit. */
const WALL_MARGIN = 0.25;

const GRAVITY = 20;
/** Before the throw the dice wait on a level table, however the device is held. */
const LEVEL: Vector = { x: 0, y: -GRAVITY, z: 0 };
/** Steepest slope of the table (30 degrees): the dice run to the low side, but can still lie flat there. */
const MAX_TILT = (30 * Math.PI) / 180;
/** Faster dice could sink into a wall for a moment. */
const MAX_SPEED = 16;
const MAX_SPIN = 25;

/** Device acceleration, in m/s² without gravity, above which the device counts as moving. A hand trembles below it. */
const DEVICE_MOVING = 0.8;
/** How strongly the device's movement pushes the dice. */
const PUSH_FORCE = 3;
/** Part of the push that lifts the dice, so they tumble instead of sliding. */
const PUSH_LIFT = 0.4;
/** Seconds over which the device's acceleration is averaged, to find the part that always points the same way. */
const STEADY_SECONDS = 0.25;
/** Steps one sensor reading lasts (0.1 s), so the dice are not pushed for ever if the readings stop. */
const PUSH_STEPS = 6;

/** Speed and spin below which a die counts as still. */
const STILL = 0.2;
/** Still steps after which a die that does not lie flat is nudged (0.25 s). */
const NUDGE_STEPS = 15;
/** Steps after the last push (2 s) when a leaning die is nudged even if it still trembles against a wall. */
const TREMBLING_STEPS = 120;
/** Still steps after which the roll is read (1 s). */
const SETTLED_STEPS = 60;

/** Where the dice wait for the throw: far enough apart to turn freely, and inside every screen shape. */
const START_PLACES = [
  { x: 0, z: 0 },
  { x: -1.7, z: -1.7 },
  { x: -1.7, z: 1.7 },
  { x: 1.7, z: -1.7 },
  { x: 1.7, z: 1.7 },
];
/** Highest a die may be when it is put back on its place; higher up the screen shows less of the table. */
const MAX_PLACE_HEIGHT = 1;

/**
 * Which value is on each side of a die. Opposite sides add up to 7, like on a real die.
 * The order is the one Three.js uses for the sides of a box.
 */
export const SIDES: { direction: Vector; value: number }[] = [
  { direction: { x: 1, y: 0, z: 0 }, value: 3 },
  { direction: { x: -1, y: 0, z: 0 }, value: 4 },
  { direction: { x: 0, y: 1, z: 0 }, value: 1 },
  { direction: { x: 0, y: -1, z: 0 }, value: 6 },
  { direction: { x: 0, y: 0, z: 1 }, value: 2 },
  { direction: { x: 0, y: 0, z: -1 }, value: 5 },
];

const random = (min: number, max: number) => min + Math.random() * (max - min);
const length = (v: Vector) => Math.hypot(v.x, v.y, v.z);
const scale = (v: Vector, factor: number): Vector => ({ x: v.x * factor, y: v.y * factor, z: v.z * factor });
const limit = (v: Vector, max: number) => (length(v) > max ? scale(v, max / length(v)) : v);

/** The part of the table a screen of this size shows. */
export function tableSize(screenWidth: number, screenHeight: number): TableSize {
  const dicePerPixel = SHORT_SIDE / Math.min(screenWidth, screenHeight);
  return { halfWidth: (screenWidth * dicePerPixel) / 2, halfHeight: (screenHeight * dicePerPixel) / 2 };
}

/** How much a direction on the die points up after the die has turned: 1 is straight up, -1 straight down. */
function upwards(direction: Vector, r: Rotation) {
  return (
    direction.x * 2 * (r.x * r.y + r.w * r.z) +
    direction.y * (1 - 2 * (r.x * r.x + r.z * r.z)) +
    direction.z * 2 * (r.y * r.z - r.w * r.x)
  );
}

/** The side that points up most, and how much it does. */
function topSide(die: RigidBody) {
  const rotation = die.rotation();
  let top = { value: 0, up: -1 };
  for (const { direction, value } of SIDES) {
    const up = upwards(direction, rotation);
    if (up > top.up) top = { value, up };
  }
  return top;
}

/** Flat on the table: not leaning on something, and not on top of another die, whose face it would hide. */
const liesFlat = (die: RigidBody) => topSide(die).up > 0.999 && die.translation().y < HALF_DIE + 0.05;

const isStill = (die: RigidBody) => length(die.linvel()) < STILL && length(die.angvel()) < STILL;

/** Turns a die so that a random side is up. */
function randomRotation(): Rotation {
  const quarter = Math.SQRT1_2;
  const sides: Rotation[] = [
    { x: 0, y: 0, z: 0, w: 1 },
    { x: 1, y: 0, z: 0, w: 0 },
    { x: quarter, y: 0, z: 0, w: quarter },
    { x: -quarter, y: 0, z: 0, w: quarter },
    { x: 0, y: 0, z: quarter, w: quarter },
    { x: 0, y: 0, z: -quarter, w: quarter },
  ];
  return sides[Math.floor(Math.random() * sides.length)] ?? { x: 0, y: 0, z: 0, w: 1 };
}

export class DicePhysics {
  readonly dice: RigidBody[];
  private world: InstanceType<Rapier['World']>;
  private walls: RigidBody[] = [];
  /** The dice that are being thrown; the others keep their face. Empty before the first throw. */
  private thrown: RigidBody[] = [];
  private deviceAcceleration: Vector = { x: 0, y: 0, z: 0 };
  /**
   * The average of the acceleration. A hand moves the device in an arc around the wrist, which accelerates it towards
   * the wrist all the time; felt in full, that would hold the dice at the far edge of the screen.
   */
  private steadyAcceleration: Vector = { x: 0, y: 0, z: 0 };
  private pushSteps = 0;
  /** Pulls the thrown dice to the side of the screen that the device holds lowest. */
  private gravity = LEVEL;
  private stillSteps = 0;
  /** Steps since the dice were last thrown, pushed or nudged. */
  private untouchedSteps = 0;

  constructor(
    private rapier: Rapier,
    diceCount: number,
    private table: TableSize,
  ) {
    this.world = new rapier.World(LEVEL);
    this.addPlane({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
    this.addPlane({ x: 0, y: LID_HEIGHT, z: 0 }, { x: 0, y: -1, z: 0 });
    this.buildWalls();
    this.dice = START_PLACES.slice(0, diceCount).map((place) => this.addDie(place));
  }

  /** The screen changed size, for example because the device was turned: move the walls and bring the dice back inside. */
  resize(table: TableSize) {
    this.table = table;
    this.walls.forEach((wall) => this.world.removeRigidBody(wall));
    this.buildWalls();
    if (this.dice.every((die) => this.isInside(die))) return;
    this.dice.forEach((die, i) => {
      const place = START_PLACES[i];
      if (!place) return;
      die.setTranslation({ ...place, y: Math.min(die.translation().y, MAX_PLACE_HEIGHT) }, true);
    });
    this.stillSteps = 0;
  }

  throwAll() {
    this.throwDice(this.dice);
  }

  /** Throws one die again. The others are fixed in place, so it cannot change their faces. */
  throwOnly(index: number) {
    this.dice.forEach((die, i) => {
      if (i !== index) die.setBodyType(this.rapier.RigidBodyType.Fixed, false);
      // a throw favours the side that was up, so without a new random start a 1 would too often be followed by a 1
      else die.setRotation(randomRotation(), true);
    });
    this.throwDice(this.dice.filter((_, i) => i === index));
  }

  /** The device moves with this acceleration, given on the axes of the screen, in m/s² without gravity. */
  moveDevice(acceleration: Vector) {
    this.deviceAcceleration = acceleration;
    this.pushSteps = length(acceleration) > DEVICE_MOVING ? PUSH_STEPS : 0;
  }

  /** The device is held so that down is this direction on the axes of the screen; its length does not matter. */
  tiltDevice(down: Vector) {
    const sideways = Math.hypot(down.x, down.z);
    const tilt = Math.min(Math.atan2(sideways, -down.y), MAX_TILT);
    const slope = sideways > 0 ? (GRAVITY * Math.sin(tilt)) / sideways : 0;
    this.gravity = { x: down.x * slope, y: -GRAVITY * Math.cos(tilt), z: down.z * slope };
    this.thrown.forEach((die) => die.wakeUp()); // sleeping dice would not notice the new slope
  }

  step() {
    this.world.gravity = this.thrown.length > 0 ? this.gravity : LEVEL;
    const deviceMoves = this.pushSteps > 0;
    this.averageAcceleration(deviceMoves ? this.deviceAcceleration : { x: 0, y: 0, z: 0 });
    if (deviceMoves) {
      this.pushDice();
      this.pushSteps--;
    }
    for (const die of this.thrown) {
      die.setLinvel(limit(die.linvel(), MAX_SPEED), false);
      die.setAngvel(limit(die.angvel(), MAX_SPIN), false);
    }
    this.world.step();
    this.stillSteps = !deviceMoves && this.thrown.every(isStill) ? this.stillSteps + 1 : 0;
    this.untouchedSteps = deviceMoves ? 0 : this.untouchedSteps + 1;
    if (this.stillSteps >= NUDGE_STEPS || this.untouchedSteps >= TREMBLING_STEPS) this.nudgeCrookedDice();
  }

  /** The dice were thrown, and dice and device have been still for 1 second. */
  get settled() {
    return this.thrown.length > 0 && this.stillSteps >= SETTLED_STEPS;
  }

  /** The value that points up on each die. */
  faces() {
    return this.dice.map((die) => topSide(die).value);
  }

  free() {
    this.world.free();
  }

  private addPlane(point: Vector, normal: Vector) {
    const { RigidBodyDesc, ColliderDesc, HalfSpace } = this.rapier;
    const body = this.world.createRigidBody(RigidBodyDesc.fixed().setTranslation(point.x, point.y, point.z));
    this.world.createCollider(new ColliderDesc(new HalfSpace(normal)).setFriction(0.4), body);
    return body;
  }

  /** Each wall leans inwards, from an edge of the table to the camera, so that it follows the edge of the screen. */
  private buildWalls() {
    const x = this.table.halfWidth - WALL_MARGIN;
    const z = this.table.halfHeight - WALL_MARGIN;
    const slopeX = Math.hypot(CAMERA_HEIGHT, x);
    const slopeZ = Math.hypot(CAMERA_HEIGHT, z);
    this.walls = [
      this.addPlane({ x, y: 0, z: 0 }, { x: -CAMERA_HEIGHT / slopeX, y: -x / slopeX, z: 0 }),
      this.addPlane({ x: -x, y: 0, z: 0 }, { x: CAMERA_HEIGHT / slopeX, y: -x / slopeX, z: 0 }),
      this.addPlane({ x: 0, y: 0, z }, { x: 0, y: -z / slopeZ, z: -CAMERA_HEIGHT / slopeZ }),
      this.addPlane({ x: 0, y: 0, z: -z }, { x: 0, y: -z / slopeZ, z: CAMERA_HEIGHT / slopeZ }),
    ];
  }

  private addDie(place: { x: number; z: number }) {
    const { RigidBodyDesc, ColliderDesc } = this.rapier;
    const die = this.world.createRigidBody(
      RigidBodyDesc.dynamic()
        .setTranslation(place.x, HALF_DIE, place.z)
        .setRotation(randomRotation())
        .setLinearDamping(0.15)
        .setAngularDamping(0.15)
        .setCcdEnabled(true)
        // look this far ahead for a wall, so that a fast die stops at it and not inside it
        .setSoftCcdPrediction(1),
    );
    const shape = ColliderDesc.cuboid(HALF_DIE, HALF_DIE, HALF_DIE).setRestitution(0.35).setFriction(0.4);
    this.world.createCollider(shape, die);
    return die;
  }

  /** Whether the screen shows the whole die, however it is turned. */
  private isInside(die: RigidBody) {
    const { x, y, z } = die.translation();
    const reach = HALF_DIE * Math.sqrt(3);
    const visible = 1 - (y + reach) / CAMERA_HEIGHT;
    return (
      Math.abs(x) + reach < this.table.halfWidth * visible && Math.abs(z) + reach < this.table.halfHeight * visible
    );
  }

  private throwDice(dice: RigidBody[]) {
    this.thrown = dice;
    this.stillSteps = 0;
    this.untouchedSteps = 0;
    for (const die of dice) {
      die.applyImpulse({ x: random(-3, 3), y: random(6, 10), z: random(-3, 3) }, true);
      die.applyTorqueImpulse({ x: random(-4, 4), y: random(-4, 4), z: random(-4, 4) }, true);
    }
  }

  private averageAcceleration(now: Vector) {
    const blend = (average: number, value: number) => average + ((value - average) * STEP) / STEADY_SECONDS;
    const { x, y, z } = this.steadyAcceleration;
    this.steadyAcceleration = { x: blend(x, now.x), y: blend(y, now.y), z: blend(z, now.z) };
  }

  /** Loose dice lag behind a moving device, so they are pushed the other way; above the centre, which makes them roll. */
  private pushDice() {
    const { deviceAcceleration: now, steadyAcceleration: steady } = this;
    const push = scale({ x: now.x - steady.x, y: now.y - steady.y, z: now.z - steady.z }, -PUSH_FORCE * STEP);
    push.y = Math.abs(push.y) + PUSH_LIFT * Math.hypot(push.x, push.z);
    for (const die of this.thrown) {
      const centre = die.translation();
      die.applyImpulseAtPoint(push, { ...centre, y: centre.y + HALF_DIE / 2 }, true);
    }
  }

  private nudgeCrookedDice() {
    const crooked = this.thrown.filter((die) => !liesFlat(die));
    for (const die of crooked) {
      const { x, z } = die.translation();
      const up = random(3, 5);
      // on a slope the die must hop uphill, or it would land on the same heap again
      const uphill = up / this.gravity.y;
      // towards the middle, where there is room to lie flat
      const inwards = {
        x: -Math.sign(x) * random(0, 4) + this.gravity.x * uphill,
        y: up,
        z: -Math.sign(z) * random(0, 4) + this.gravity.z * uphill,
      };
      die.applyImpulse(inwards, true);
      die.applyTorqueImpulse({ x: random(-1, 1), y: random(-1, 1), z: random(-1, 1) }, true);
    }
    if (crooked.length > 0) {
      this.stillSteps = 0;
      this.untouchedSteps = 0;
    }
  }
}
