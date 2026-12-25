import { t } from '../i18n';
import type { RollFaces } from '../../../shared/dice';
import { DicePhysics, STEP, tableSize, type Rapier } from './dicephysics';
import { DiceScene, type DiceGroup, type Three } from './dicescene';
import { askForMotion, listenToDevice, type ScreenVector } from './motion';
import { esc, findElement } from './util';

/** Device acceleration, in m/s² without gravity, that starts the throw. Just holding the device stays below it. */
const SHAKE_START = 7;
/** Most dice time one drawn frame may catch up, so a paused tab does not come back to a long freeze. */
const MAX_CATCH_UP = 0.1;

interface AttributeDice {
  name: string;
  /** None when the attribute's score is 0. */
  diceCount: number;
}

export interface DiceRoll {
  attrs: [AttributeDice, AttributeDice];
  /** Called with the faces once everything is still. Returns the HTML of the result to show over the dice. */
  onSettled: (faces: RollFaces) => string;
}

/**
 * The dice of one roll on a glass layer over the sheet. They wait until the device is shaken or "Roll" is pressed,
 * and the faces that point up at the end are the roll (ADR 07.01).
 */
export class Dice3DOverlay {
  private layer: HTMLElement | null = null;
  /** Undoes what the open overlay set up, when it closes. */
  private cleanups: (() => void)[] = [];

  /** Shows the dice. Fails if the 3D code cannot be loaded. */
  async show(roll: DiceRoll) {
    if (this.layer) return;
    const layer = buildLayer(roll.attrs);
    this.layer = layer;
    findElement(layer, '.dice3d-close', HTMLButtonElement).addEventListener('click', () => this.hide());
    document.body.append(layer);

    // asked before anything is awaited: an iPhone only allows it during the tap that picked the attribute
    const motionAccess = askForMotion();
    let three: Three;
    let rapier: Rapier;
    try {
      three = await import('three');
      rapier = (await import('@dimforge/rapier3d-compat')).default;
      await rapier.init();
    } catch (error) {
      if (this.layer !== layer) return; // closed meanwhile
      this.hide();
      throw error;
    }
    const canMove = await motionAccess;
    if (this.layer !== layer) return;
    this.play(layer, roll, three, rapier, canMove);
  }

  /** Closes the overlay and frees everything it set up. */
  hide() {
    this.cleanups.forEach((cleanup) => cleanup());
    this.cleanups = [];
    this.layer?.remove();
    this.layer = null;
  }

  private play(layer: HTMLElement, roll: DiceRoll, three: Three, rapier: Rapier, canMove: boolean) {
    const canvas = findElement(layer, '.dice3d-canvas', HTMLCanvasElement);
    const info = findElement(layer, '.dice3d-info', HTMLElement);
    const rollButton = findElement(layer, '.dice3d-roll-btn', HTMLButtonElement);
    const closeButton = findElement(layer, '.dice3d-close', HTMLButtonElement);
    const [first, second] = roll.attrs;
    // the luck die comes first: its place is the middle
    const groups: DiceGroup[] = [
      'luck',
      ...Array<DiceGroup>(first.diceCount).fill('first'),
      ...Array<DiceGroup>(second.diceCount).fill('second'),
    ];
    const table = () => tableSize(canvas.clientWidth, canvas.clientHeight);
    const physics = new DicePhysics(rapier, groups.length, table());
    const scene = new DiceScene(three, canvas, groups);
    this.cleanups.push(
      () => physics.free(),
      () => scene.dispose(),
    );

    let state: 'waiting' | 'rolling' | 'finished' = 'waiting';
    /** Every value of the luck die: after a 1 it is thrown again. */
    const luckyFaces: number[] = [];

    const throwDice = () => {
      if (state !== 'waiting') return;
      state = 'rolling';
      info.textContent = t().rolling;
      rollButton.hidden = true;
      closeButton.hidden = true;
      physics.throwAll();
    };

    const readDice = () => {
      const [lucky = 0, ...others] = physics.faces();
      luckyFaces.push(lucky);
      if (lucky === 1) {
        physics.throwOnly(0);
        return;
      }
      state = 'finished';
      info.textContent = '';
      const attrs: RollFaces['attrs'] = [others.slice(0, first.diceCount), others.slice(first.diceCount)];
      this.showResult(layer, roll.onSettled({ attrs, lucky: luckyFaces }));
    };

    const onMotion = (acceleration: ScreenVector) => {
      if (Math.hypot(acceleration.x, acceleration.y, acceleration.z) > SHAKE_START) throwDice();
      physics.moveDevice(acceleration);
    };
    const onTilt = (down: ScreenVector) => physics.tiltDevice(down);
    if (canMove) this.cleanups.push(listenToDevice({ onMotion, onTilt }));

    const onResize = () => {
      physics.resize(table());
      scene.resize(canvas.clientWidth, canvas.clientHeight, table());
    };
    onResize();
    window.addEventListener('resize', onResize);
    this.cleanups.push(() => window.removeEventListener('resize', onResize));

    // physics follows the clock, not the frames: the dice fall equally fast on a slow phone and a 120 Hz screen
    let lastTime = performance.now();
    let behind = 0;
    let frame = 0;
    const drawFrame = () => {
      const now = performance.now();
      behind = Math.min(behind + (now - lastTime) / 1000, MAX_CATCH_UP);
      lastTime = now;
      while (behind >= STEP) {
        behind -= STEP;
        if (state === 'finished') continue;
        physics.step();
        if (physics.settled) readDice();
      }
      scene.draw(physics.dice);
      frame = requestAnimationFrame(drawFrame);
    };
    frame = requestAnimationFrame(drawFrame);
    this.cleanups.push(() => cancelAnimationFrame(frame));

    info.textContent = canMove ? t().shakeToRoll : t().noMotion;
    rollButton.addEventListener('click', throwDice);
    rollButton.disabled = false;
  }

  /** The result over the dice; a tap anywhere closes the overlay. */
  private showResult(layer: HTMLElement, html: string) {
    const result = document.createElement('button');
    result.type = 'button';
    result.className = 'rollcard dice3d-result';
    result.innerHTML = html;
    layer.append(result);
    result.focus();
    layer.addEventListener('click', () => this.hide());
  }
}

/** The glass layer: hint, legend, dice and buttons. The dice are drawn over the hint and the legend. */
function buildLayer(attrs: DiceRoll['attrs']): HTMLElement {
  const L = t();
  const layer = document.createElement('div');
  layer.className = 'dice3d-overlay';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-label', L.threeDDice);
  const legend = (group: DiceGroup, name: string) => `<li><i class="${group}"></i>${esc(name)}</li>`;
  const [first, second] = attrs;
  // "Roll" works once the 3D code is loaded: an earlier tap would be lost
  layer.innerHTML = `<div class="dice3d-top"><p class="dice3d-info" role="status">${L.shakeToRoll}</p>
<ul class="dice3d-legend">${first.diceCount ? legend('first', first.name) : ''}${second.diceCount ? legend('second', second.name) : ''}${legend('luck', L.lucky)}</ul></div>
<canvas class="dice3d-canvas" aria-hidden="true"></canvas>
<button type="button" class="dice3d-close" aria-label="${L.close}">✕</button>
<button type="button" class="dice3d-roll-btn" disabled>${L.roll}</button>`;
  return layer;
}
