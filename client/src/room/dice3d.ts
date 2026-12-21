import { t } from '../i18n';
import type { Mesh, Material, Texture, WebGLRenderer } from 'three';
import type { RigidBody } from '@dimforge/rapier3d-compat';

/** Shake detection threshold, in m/s² of acceleration (gravity included). */
const SHAKE_START = 18;
/** Seconds of dice time per physics step (Rapier's default). */
const STEP = 1 / 60;
/** Most dice time one drawn frame may catch up, so a paused tab does not come back to a long freeze. */
const MAX_CATCH_UP = 0.1;
/** Steps all dice must be still before the roll is read (0.5 s). */
const REST_STEPS = 30;
/** ms the settled dice stay on screen before the overlay closes. */
const SHOW_RESULT_MS = 800;

/** Half the edge of a die; a die is 1 unit wide. */
const DIE = 0.5;

/**
 * Which value sits on each cube face, as a local direction. Opposite faces sum to 7,
 * like a real die. The material order of a BoxGeometry is [+X, -X, +Y, -Y, +Z, -Z].
 */
const FACE_NORMALS: { dir: [number, number, number]; value: number }[] = [
  { dir: [1, 0, 0], value: 3 },
  { dir: [-1, 0, 0], value: 4 },
  { dir: [0, 1, 0], value: 1 },
  { dir: [0, -1, 0], value: 6 },
  { dir: [0, 0, 1], value: 2 },
  { dir: [0, 0, -1], value: 5 },
];
const MATERIAL_VALUES = FACE_NORMALS.map((f) => f.value);

/** Pip positions (column, row on a 3x3 grid) for each face value. */
const PIPS: Record<number, [number, number][]> = {
  1: [[2, 2]],
  2: [
    [1, 1],
    [3, 3],
  ],
  3: [
    [1, 1],
    [2, 2],
    [3, 3],
  ],
  4: [
    [1, 1],
    [3, 1],
    [1, 3],
    [3, 3],
  ],
  5: [
    [1, 1],
    [3, 1],
    [2, 2],
    [1, 3],
    [3, 3],
  ],
  6: [
    [1, 1],
    [3, 1],
    [1, 2],
    [3, 2],
    [1, 3],
    [3, 3],
  ],
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** A rounded-rectangle path, for the die face border. */
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Five d6 with real physics. They drop onto the sheet, tumble when the device is shaken
 * (or the Roll button is pressed), bounce off the walls and each other, and settle. Each
 * die's value is the face that ends up pointing up.
 *
 * Three.js renders and Rapier simulates; both are imported on demand, so they only cost
 * bandwidth for players who turn 3D dice on. If WebGL is unavailable the physics still run
 * and the roll still completes — only the picture is skipped.
 */
export class Dice3DOverlay {
  private overlay: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private rollBtn: HTMLButtonElement | null = null;
  private infoEl: HTMLElement | null = null;
  private callback: (() => void) | null = null;
  private loading = false;
  private teardown: (() => void) | null = null;

  /** Show the overlay. `onDone` fires once the dice have settled and their values are read. */
  async show(onDone: () => void) {
    this.callback = onDone;
    if (this.overlay?.parentElement || this.loading) return;
    this.loading = true;

    this.buildDom();

    let THREE: typeof import('three');
    let RAPIER: (typeof import('@dimforge/rapier3d-compat'))['default'];
    try {
      THREE = await import('three');
      RAPIER = (await import('@dimforge/rapier3d-compat')).default;
      await RAPIER.init();
    } catch {
      this.loading = false;
      this.hide();
      return;
    }

    this.buildScene(THREE, RAPIER);
    this.loading = false;
  }

  /** The glass layer, the canvas it draws on, the hint and the Roll button. */
  private buildDom() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'dice3d-overlay';
    this.overlay.setAttribute('aria-live', 'polite');
    this.overlay.setAttribute('role', 'status');

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'dice3d-canvas';

    this.infoEl = document.createElement('p');
    this.infoEl.className = 'dice3d-info';
    this.infoEl.textContent = t().shakeToRoll;

    this.rollBtn = document.createElement('button');
    this.rollBtn.type = 'button';
    this.rollBtn.className = 'dice3d-roll-btn';
    this.rollBtn.textContent = t().roll;
    this.rollBtn.disabled = true; // until the physics are loaded: an earlier tap would be lost

    this.overlay.append(this.canvas, this.infoEl, this.rollBtn);
    document.body.append(this.overlay);
  }

  /** Build the Three.js scene and the Rapier world, then run the loop. */
  private buildScene(THREE: typeof import('three'), RAPIER: (typeof import('@dimforge/rapier3d-compat'))['default']) {
    const canvas = this.canvas;
    const infoEl = this.infoEl;
    const rollBtn = this.rollBtn;
    if (!canvas || !infoEl || !rollBtn) return;

    // ---------- renderer (best effort: physics works without it) ----------
    let renderer: WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
    } catch {
      renderer = null; // no WebGL: still simulate and read the values
    }

    const size = () => ({ w: canvas.clientWidth || window.innerWidth, h: canvas.clientHeight || window.innerHeight });
    const applySize = () => {
      const { w, h } = size();
      renderer?.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };

    // ---------- scene ----------
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 7, 6);
    camera.lookAt(0, 0.3, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(4, 10, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -6;
    sun.shadow.camera.right = 6;
    sun.shadow.camera.top = 6;
    sun.shadow.camera.bottom = -6;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 30;
    scene.add(sun);

    // an invisible floor that only catches shadows, so the dice sit on the paper
    const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.18 }));
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    // ---------- dice meshes ----------
    const geometry = new THREE.BoxGeometry(DIE * 2, DIE * 2, DIE * 2);
    const textures = new Map<number, Texture>();
    const faceTexture = (value: number): Texture => {
      const cached = textures.get(value);
      if (cached) return cached;
      const s = 256;
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 14;
        roundRectPath(ctx, 10, 10, s - 20, s - 20, 42);
        ctx.stroke();
        ctx.fillStyle = '#000000';
        const pips = PIPS[value] ?? PIPS[1] ?? [];
        for (const [col, row] of pips) {
          ctx.beginPath();
          ctx.arc((col * s) / 4, (row * s) / 4, 22, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const tex = new THREE.CanvasTexture(c);
      textures.set(value, tex);
      return tex;
    };

    const materials = MATERIAL_VALUES.map(
      (value) => new THREE.MeshStandardMaterial({ map: faceTexture(value), roughness: 0.35, metalness: 0 }),
    );

    // ---------- physics ----------
    const world = new RAPIER.World({ x: 0, y: -20, z: 0 });

    const fixed = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
      world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.4), body);
    };
    fixed(0, -DIE, 0, 8, DIE, 8); // floor, top surface at y = 0
    fixed(-3.2, 1.5, 0, DIE, 3, 4); // walls keep the dice in frame
    fixed(3.2, 1.5, 0, DIE, 3, 4);
    fixed(0, 1.5, -3.4, 4, 3, DIE);
    fixed(0, 1.5, 3.4, 4, 3, DIE);

    type Die = { body: RigidBody; mesh: Mesh };
    const dice: Die[] = [];
    for (let i = 0; i < 5; i++) {
      const x = -2 + i * 1;
      const y = 2 + i * 0.6;
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(x, y, rand(-0.4, 0.4))
          .setRotation({ x: rand(-1, 1), y: rand(-1, 1), z: rand(-1, 1), w: rand(-1, 1) })
          .setLinearDamping(0.15)
          .setAngularDamping(0.15)
          .setCcdEnabled(true),
      );
      world.createCollider(RAPIER.ColliderDesc.cuboid(DIE, DIE, DIE).setRestitution(0.35).setFriction(0.4), body);
      const mesh = new THREE.Mesh(geometry, materials);
      mesh.castShadow = true;
      scene.add(mesh);
      dice.push({ body, mesh });
    }

    applySize();
    const onResize = () => applySize();
    window.addEventListener('resize', onResize);

    // ---------- the roll ----------
    let rolling = false;
    let restSteps = 0;
    let frame = 0;
    let finished = false;

    const throwDice = () => {
      if (rolling) return;
      rolling = true;
      restSteps = 0;
      infoEl.textContent = t().rolling;
      rollBtn.classList.add('hidden');
      for (const { body } of dice) {
        body.wakeUp();
        body.applyImpulse({ x: rand(-3, 3), y: rand(6, 10), z: rand(-3, 3) }, true);
        body.applyTorqueImpulse({ x: rand(-4, 4), y: rand(-4, 4), z: rand(-4, 4) }, true);
      }
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      // the dice are the physical throw; the room still rolls its own dice, fairly
      window.setTimeout(() => {
        this.callback?.();
        this.hide();
      }, SHOW_RESULT_MS);
    };

    const checkRest = () => {
      if (!rolling || finished) return;
      const still = dice.every(({ body }) => {
        const lv = body.linvel();
        const av = body.angvel();
        return Math.hypot(lv.x, lv.y, lv.z) < 0.08 && Math.hypot(av.x, av.y, av.z) < 0.08;
      });
      restSteps = still ? restSteps + 1 : 0;
      if (restSteps >= REST_STEPS) finish();
    };

    // physics follows the clock, not the frames: the dice fall equally fast on a slow phone and a 120 Hz screen
    let lastTime = performance.now();
    let behind = 0;
    const loop = () => {
      const now = performance.now();
      behind = Math.min(behind + (now - lastTime) / 1000, MAX_CATCH_UP);
      lastTime = now;
      while (behind >= STEP) {
        world.step();
        checkRest();
        behind -= STEP;
      }
      for (const { body, mesh } of dice) {
        const p = body.translation();
        const r = body.rotation();
        mesh.position.set(p.x, p.y, p.z);
        mesh.quaternion.set(r.x, r.y, r.z, r.w);
      }
      if (renderer) renderer.render(scene, camera);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    // ---------- input ----------
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc || finished) return;
      const level = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      if (!rolling && level > SHAKE_START) throwDice();
    };
    window.addEventListener('devicemotion', onMotion as EventListener);
    const onRollClick = () => throwDice();
    rollBtn.addEventListener('click', onRollClick);
    rollBtn.disabled = false;

    // ---------- teardown ----------
    this.teardown = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('devicemotion', onMotion as EventListener);
      rollBtn.removeEventListener('click', onRollClick);
      world.free();
      geometry.dispose();
      materials.forEach((m) => m.dispose());
      textures.forEach((tex) => tex.dispose());
      shadowFloor.geometry.dispose();
      (shadowFloor.material as Material).dispose();
      renderer?.dispose();
    };
  }

  /** Hide the overlay and free everything it built. */
  hide() {
    const teardown = this.teardown;
    this.teardown = null;
    teardown?.();
    if (this.overlay?.parentElement) this.overlay.remove();
    this.overlay = null;
    this.canvas = null;
    this.rollBtn = null;
    this.infoEl = null;
    this.callback = null;
  }
}
