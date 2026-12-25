/** The device's movement and angle: asking for access to the sensors, and reading them on the axes of the screen. */

/** A direction on the screen: +x is right on the screen, +z is down and +y comes out of it. */
export interface ScreenVector {
  x: number;
  y: number;
  z: number;
}

/** How much of the old estimate of gravity each reading keeps; see `withoutGravity`. */
const GRAVITY_MEMORY = 0.9;

/**
 * Asks for access to the sensors where the browser wants that (iPhone and iPad); it only allows it during a tap.
 * False when it was refused or the browser has no motion events.
 */
export async function askForMotion(): Promise<boolean> {
  if (typeof DeviceMotionEvent === 'undefined' || typeof DeviceOrientationEvent === 'undefined') return false;
  type Askable = { requestPermission?: () => Promise<PermissionState> };
  const sensors: Askable[] = [DeviceMotionEvent as Askable, DeviceOrientationEvent as Askable];
  try {
    // both at once: after the first answer the tap would be over
    const answers = await Promise.all(sensors.map(async (sensor) => (await sensor.requestPermission?.()) ?? 'granted'));
    return answers.every((answer) => answer === 'granted');
  } catch {
    return false;
  }
}

interface DeviceListener {
  /** The device's acceleration in m/s², without gravity. */
  onMotion: (acceleration: ScreenVector) => void;
  /** Which way is down for the device as it is held now, as a direction of length 1. */
  onTilt: (down: ScreenVector) => void;
}

/** Calls the listener for every reading of the sensors, until the returned function is called. */
export function listenToDevice({ onMotion, onTilt }: DeviceListener): () => void {
  let down: ScreenVector | undefined;
  let gravity: ScreenVector | undefined;

  /** For devices that only report acceleration with gravity in it: gravity is the part that hardly changes. */
  const withoutGravity = (total: ScreenVector): ScreenVector => {
    const old = gravity ?? total;
    const blend = (before: number, now: number) => before * GRAVITY_MEMORY + now * (1 - GRAVITY_MEMORY);
    gravity = { x: blend(old.x, total.x), y: blend(old.y, total.y), z: blend(old.z, total.z) };
    return subtract(total, gravity);
  };

  const onMotionEvent = (e: DeviceMotionEvent) => {
    const total = readAxes(e.accelerationIncludingGravity);
    const acceleration = readAxes(e.acceleration) ?? (total && withoutGravity(total));
    if (!acceleration) return;
    const isReversed = !!total && !!down && pointsAlong(subtract(total, acceleration), down);
    onMotion(toScreenAxes(isReversed ? subtract({ x: 0, y: 0, z: 0 }, acceleration) : acceleration));
  };
  const onOrientationEvent = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta === null || gamma === null) return;
    down = downDirection(beta, gamma);
    onTilt(toScreenAxes(down));
  };
  window.addEventListener('devicemotion', onMotionEvent);
  window.addEventListener('deviceorientation', onOrientationEvent);
  return () => {
    window.removeEventListener('devicemotion', onMotionEvent);
    window.removeEventListener('deviceorientation', onOrientationEvent);
  };
}

const subtract = (a: ScreenVector, b: ScreenVector) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });

/**
 * The gravity in a sensor reading should point up, against `down`. iPhones have been reported to give every reading
 * with the opposite sign; there it points along `down`.
 */
const pointsAlong = (a: ScreenVector, b: ScreenVector) => a.x * b.x + a.y * b.y + a.z * b.z > 0;

/** Down on the axes of the device. In degrees, `beta` is how far its top is raised, `gamma` how far its right side is lowered. */
function downDirection(beta: number, gamma: number): ScreenVector {
  const b = (beta * Math.PI) / 180;
  const g = (gamma * Math.PI) / 180;
  return { x: Math.cos(b) * Math.sin(g), y: -Math.sin(b), z: -Math.cos(b) * Math.cos(g) };
}

/** The reading, or undefined when the device does not have this sensor. */
function readAxes(reading: DeviceMotionEventAcceleration | null): ScreenVector | undefined {
  if (!reading || reading.x === null || reading.y === null || reading.z === null) return undefined;
  return { x: reading.x, y: reading.y, z: reading.z };
}

/** The sensor's axes are fixed to the device (y is its top, z comes out of the screen); the picture turns with it. */
function toScreenAxes({ x, y, z }: ScreenVector): ScreenVector {
  const angle = (screen.orientation.angle * Math.PI) / 180;
  const right = x * Math.cos(angle) - y * Math.sin(angle);
  const up = x * Math.sin(angle) + y * Math.cos(angle);
  return { x: right, y: z, z: -up };
}
