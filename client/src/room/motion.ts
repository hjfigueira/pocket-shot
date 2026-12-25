/** The device's movement: asking for access to the motion sensor, and reading it on the axes of the screen. */

/** Acceleration in m/s² without gravity: +x is right on the screen, +z is down and +y comes out of it. */
export interface Acceleration {
  x: number;
  y: number;
  z: number;
}

/** How much of the old estimate of gravity each reading keeps; see `withoutGravity`. */
const GRAVITY_MEMORY = 0.9;

/**
 * Asks for motion access where the browser wants that (iPhone and iPad); it only allows it during a tap.
 * False when it was refused or the browser has no motion events.
 */
export async function askForMotion(): Promise<boolean> {
  if (typeof DeviceMotionEvent === 'undefined') return false;
  const { requestPermission } = DeviceMotionEvent as { requestPermission?: () => Promise<PermissionState> };
  if (!requestPermission) return true;
  try {
    return (await requestPermission.call(DeviceMotionEvent)) === 'granted';
  } catch {
    return false;
  }
}

/** Calls `onMotion` for every reading of the sensor, until the returned function is called. */
export function listenToMotion(onMotion: (acceleration: Acceleration) => void): () => void {
  let gravity: Acceleration | undefined;

  /** For devices that only report acceleration with gravity in it: gravity is the part that hardly changes. */
  const withoutGravity = (total: Acceleration): Acceleration => {
    const old = gravity ?? total;
    const blend = (before: number, now: number) => before * GRAVITY_MEMORY + now * (1 - GRAVITY_MEMORY);
    gravity = { x: blend(old.x, total.x), y: blend(old.y, total.y), z: blend(old.z, total.z) };
    return { x: total.x - gravity.x, y: total.y - gravity.y, z: total.z - gravity.z };
  };

  const onEvent = (e: DeviceMotionEvent) => {
    const linear = readAxes(e.acceleration);
    const total = readAxes(e.accelerationIncludingGravity);
    if (linear) onMotion(toScreenAxes(linear));
    else if (total) onMotion(toScreenAxes(withoutGravity(total)));
  };
  window.addEventListener('devicemotion', onEvent);
  return () => window.removeEventListener('devicemotion', onEvent);
}

/** The reading, or undefined when the device does not have this sensor. */
function readAxes(reading: DeviceMotionEventAcceleration | null): Acceleration | undefined {
  if (!reading || reading.x === null || reading.y === null || reading.z === null) return undefined;
  return { x: reading.x, y: reading.y, z: reading.z };
}

/** The sensor's axes are fixed to the device (y is its top, z comes out of the screen); the picture turns with it. */
function toScreenAxes({ x, y, z }: Acceleration): Acceleration {
  const angle = (screen.orientation.angle * Math.PI) / 180;
  const right = x * Math.cos(angle) - y * Math.sin(angle);
  const up = x * Math.sin(angle) + y * Math.cos(angle);
  return { x: right, y: z, z: -up };
}
