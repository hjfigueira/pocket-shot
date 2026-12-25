import type { CanvasTexture, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { RigidBody } from '@dimforge/rapier3d-compat';
import { CAMERA_HEIGHT, HALF_DIE, SIDES, type TableSize } from './dicephysics';

/** Three.js is passed in, because the app only downloads it for players who turn 3D dice on. */
export type Three = typeof import('three');

/** The three groups of dice; each has its own colour, also in the legend (style.css). */
export type DiceGroup = 'first' | 'second' | 'luck';

const COLOURS: Record<DiceGroup, { side: string; pips: string }> = {
  first: { side: '#ffffff', pips: '#000000' },
  second: { side: '#1a1a1a', pips: '#ffffff' },
  luck: { side: '#c62828', pips: '#ffffff' },
};

/** Where the pips of each value are, as [column, row] on a 3x3 grid. */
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

/** Pixels along one side of the picture of a die face. */
const FACE_PIXELS = 256;

function drawFace(value: number, group: DiceGroup): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = FACE_PIXELS;
  canvas.height = FACE_PIXELS;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const { side, pips } = COLOURS[group];
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, FACE_PIXELS, FACE_PIXELS);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, FACE_PIXELS - 14, FACE_PIXELS - 14);
  ctx.fillStyle = pips;
  for (const [column, row] of PIPS[value] ?? []) {
    ctx.beginPath();
    ctx.arc((column * FACE_PIXELS) / 4, (row * FACE_PIXELS) / 4, 24, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

/** Draws the dice, seen from straight above. Without WebGL it draws nothing, and the roll still works. */
export class DiceScene {
  private renderer: WebGLRenderer | null;
  private scene: Scene;
  private camera: PerspectiveCamera;
  private meshes: Mesh[];
  private textures: CanvasTexture[] = [];
  private materials: MeshStandardMaterial[] = [];

  /** `groups` says which group each die belongs to, in the order of the dice given to `draw`. */
  constructor(
    private three: Three,
    canvas: HTMLCanvasElement,
    groups: DiceGroup[],
  ) {
    this.renderer = this.createRenderer(canvas);
    this.scene = new three.Scene();
    this.camera = new three.PerspectiveCamera(45, 1, 1, CAMERA_HEIGHT + 1);
    this.camera.position.set(0, CAMERA_HEIGHT, 0);
    this.camera.up.set(0, 0, -1); // looking straight down, the top of the screen has to be given
    this.camera.lookAt(0, 0, 0);
    this.addLight();
    this.addShadowFloor();

    const box = new three.BoxGeometry(HALF_DIE * 2, HALF_DIE * 2, HALF_DIE * 2);
    const materials = {
      first: this.createMaterials('first'),
      second: this.createMaterials('second'),
      luck: this.createMaterials('luck'),
    };
    this.meshes = groups.map((group) => {
      const mesh = new three.Mesh(box, materials[group]);
      mesh.castShadow = true;
      this.scene.add(mesh);
      return mesh;
    });
  }

  /** Makes the camera show exactly this table. */
  resize(screenWidth: number, screenHeight: number, table: TableSize) {
    this.renderer?.setSize(screenWidth, screenHeight, false);
    this.camera.fov = this.three.MathUtils.radToDeg(2 * Math.atan(table.halfHeight / CAMERA_HEIGHT));
    this.camera.aspect = table.halfWidth / table.halfHeight;
    this.camera.updateProjectionMatrix();
  }

  draw(dice: RigidBody[]) {
    this.meshes.forEach((mesh, i) => {
      const die = dice[i];
      if (!die) return;
      mesh.position.copy(die.translation());
      mesh.quaternion.copy(die.rotation());
    });
    this.renderer?.render(this.scene, this.camera);
  }

  dispose() {
    this.textures.forEach((texture) => texture.dispose());
    this.materials.forEach((material) => material.dispose());
    this.renderer?.dispose();
  }

  private createRenderer(canvas: HTMLCanvasElement) {
    try {
      const renderer = new this.three.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = this.three.PCFShadowMap;
      return renderer;
    } catch {
      return null;
    }
  }

  private addLight() {
    this.scene.add(new this.three.AmbientLight(0xffffff, 1.2));
    const sun = new this.three.DirectionalLight(0xffffff, 1.8);
    sun.position.set(3, 12, -4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    this.scene.add(sun);
  }

  /** An invisible table that only shows shadows, so the dice seem to lie on the sheet. */
  private addShadowFloor() {
    const material = new this.three.ShadowMaterial({ opacity: 0.2 });
    const floor = new this.three.Mesh(new this.three.PlaneGeometry(40, 40), material);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  private createMaterials(group: DiceGroup) {
    return SIDES.map(({ value }) => {
      const texture = new this.three.CanvasTexture(drawFace(value, group));
      texture.colorSpace = this.three.SRGBColorSpace;
      const material = new this.three.MeshStandardMaterial({ map: texture, roughness: 0.4 });
      this.textures.push(texture);
      this.materials.push(material);
      return material;
    });
  }
}
