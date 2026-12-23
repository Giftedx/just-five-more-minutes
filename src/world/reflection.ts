/**
 * What the glass can see. A monitor is a dark mirror with a picture in it,
 * so the doorway behind him is always faintly there, over the goblins, for
 * anyone paying attention. When the picture goes, only the mirror is left,
 * and the mirror mostly has a boy in it.
 */
import * as THREE from 'three';
import { GLASS_H, GLASS_W, type Crt } from './crt';
import { capsule, Kit, mat } from './kit';
import { DanielBust } from './mum';

/** Things only a mirror gets to see. */
const MIRROR_LAYER = 1;
/** Things worth seeing over the top of a perfectly good goblin. */
const COMPANY_LAYER = 2;
/** Tubes bulge, so they see more of the room than a flat pane would. */
const WIDE = 1.5;

const pane = (w: number, h: number): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(w, h, {
  type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, samples: 4, resolveDepthBuffer: false,
});

export class Reflection {
  /** The one person he never sees. */
  readonly self = new DanielBust();
  /** Everything behind him. */
  private readonly room = pane(512, 384);
  /** Mum, on her own, so that she can be drawn more clearly than the wardrobe. */
  private readonly company = pane(384, 288);
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly eye = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly view = new THREE.Frustum();
  private readonly sight = new THREE.Matrix4();
  private readonly about = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  private roomAge = Infinity;
  private companyAge = Infinity;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly crt: Crt, world: THREE.Object3D, mum: THREE.Object3D) {
    // The rest of the hoodie, and the trousers, for the look of the thing.
    const rest = new Kit();
    rest.add(capsule(0.15, 0.3), mat('#3a5fa8', { roughness: 1 }), { at: [0, -0.52, 0], scale: [1.1, 1, 0.75] });
    for (const s of [-1, 1]) rest.add(capsule(0.075, 0.6), mat('#2c3850', { roughness: 1 }), { at: [s * 0.085, -1.05, 0] });
    this.self.root.add(rest.build());
    this.self.root.traverse((o) => {
      o.layers.set(MIRROR_LAYER);
      o.castShadow = false;
    });
    mum.traverse((o) => o.layers.enable(COMPANY_LAYER));
    world.traverse((o) => {
      if (o instanceof THREE.Light) o.layers.enable(COMPANY_LAYER);
    });
    crt.setMirror(this.room.texture, this.company.texture);
  }

  /**
   * `off`: there is no picture, only glass. `company`: Mum is on set. The
   * empty room can be a sixth of a second out of date, or more from across
   * it; people cannot. Glass nobody is facing reflects nothing at all.
   */
  update(dt: number, scene: THREE.Scene, viewer: THREE.Camera, off: boolean, company: boolean): void {
    this.self.head.update(dt);
    this.roomAge += dt;
    this.companyAge += dt;
    const { glass, light } = this.crt;
    viewer.getWorldPosition(this.eye);
    const far = this.eye.distanceTo(glass.getWorldPosition(this.at)) > 1.1;
    const room = off || this.roomAge > (far ? 1 / 2 : 1 / 6);
    const people = company && !off && this.companyAge > (far ? 1 / 12 : 1 / 30);
    if (!room && !people) return;
    this.view.setFromProjectionMatrix(this.sight.multiplyMatrices(viewer.projectionMatrix, viewer.matrixWorldInverse));
    if (!this.view.intersectsObject(glass)) return;
    this.self.root.position.copy(this.eye).y -= 0.015;
    glass.worldToLocal(this.eye);
    if (this.eye.z < 0.06) return;

    // He faces wherever he is looking, near enough.
    this.self.root.rotation.y = viewer.rotation.y + Math.PI;
    this.self.head.root.rotation.x = -viewer.rotation.x;

    // Stand behind the glass, exactly as far as he is in front of it, and use
    // the glass itself as the window. No clipping planes, no wasted pixels.
    const { x, y, z } = this.eye;
    const near = z + 0.016;
    const k = (WIDE * near) / z / 2;
    glass.localToWorld(this.camera.position.set(x, y, -z));
    this.camera.quaternion.setFromRotationMatrix(glass.matrixWorld).multiply(this.about);
    this.camera.updateMatrixWorld();
    const cx = (x * near) / z;
    const cy = (-y * near) / z;
    this.camera.projectionMatrix.makePerspective(cx - GLASS_W * k, cx + GLASS_W * k, cy + GLASS_H * k, cy - GLASS_H * k, near, 12);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();

    const { renderer } = this;
    const { autoUpdate } = renderer.shadowMap;
    const before = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    const glow = light.position.z;
    renderer.shadowMap.autoUpdate = false;
    glass.visible = false;
    // Lit from the picture tube, not from inside his own nose.
    light.position.z = Math.min(glow, z * 0.35);
    light.updateMatrixWorld();
    renderer.setClearAlpha(0);
    const look = (into: THREE.WebGLRenderTarget, ...layers: number[]): void => {
      this.camera.layers.disableAll();
      for (const l of layers) this.camera.layers.enable(l);
      renderer.setRenderTarget(into);
      renderer.clear();
      renderer.render(scene, this.camera);
    };
    if (room) {
      this.roomAge = 0;
      look(this.room, 0, MIRROR_LAYER);
    }
    if (people) {
      this.companyAge = 0;
      look(this.company, COMPANY_LAYER);
    }
    renderer.setRenderTarget(before);
    renderer.setClearAlpha(alpha);
    light.position.z = glow;
    light.updateMatrixWorld();
    glass.visible = true;
    renderer.shadowMap.autoUpdate = autoUpdate;
  }

  dispose(): void {
    this.room.dispose();
    this.company.dispose();
  }
}
