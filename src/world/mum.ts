/**
 * Mum. Five foot four of cardigan, tea towel and pattern recognition. She is
 * never frightening. She has simply been here before you every single time.
 */
import * as THREE from 'three';
import { ball, box, capsule, cylinder, Kit, lathe, mat, tube, type Vec3 } from './kit';
import { paperHat } from './keepsakes';
import type { MumPose } from '../evening';
import type { MumMood } from '../dialogue/conversation';
import { makeCanvas } from '../mmo/client/art';
import { toTexture } from './textures';

export type Pose = MumPose;
export type Mood = MumMood;

interface Joints {
  /** shoulder x,y,z then elbow x,y,z for [left, right]. */
  arms: readonly [readonly number[], readonly number[]];
  bend: number;
  tilt: number;
  head: Vec3;
}

/** Where a tea towel lives: position, rotation, and how much of it there is. */
const IN_HAND = [0, 0.17, 0.2, -0.2, 0.15, 0.1, 1, 1] as const;
const ON_SHOULDER = [-0.108, 0.4, 0.125, -0.16, -0.25, 0.05, 0.55, 0.85] as const;

const POSES: Readonly<Record<Pose, Joints>> = {
  towel: { arms: [[-0.2, 0, 0, -1.65, 0, -0.45], [-0.3, 0, -0.15, -1.5, 0, 0.6]], bend: 0.02, tilt: 0, head: [0.06, 0, 0] },
  crossed: { arms: [[-0.5, 0, 0.18, -1.35, 0, -1.25], [-0.62, 0, -0.18, -1.3, 0, 1.25]], bend: -0.03, tilt: 0.05, head: [0, 0, 0.08] },
  hips: { arms: [[0.32, 0, 0.72, -0.5, 0, -1.75], [0.32, 0, -0.72, -0.5, 0, 1.75]], bend: -0.02, tilt: 0, head: [0, 0, 0.06] },
  phone: { arms: [[-0.45, 0, 0.12, -1.2, 0, -1.2], [-1.8, 0, -0.12, -2.1, 0, 0.05]], bend: 0, tilt: -0.05, head: [0.02, 0, -0.16] },
  peer: { arms: [[-0.3, 0, 0.3, -0.5, 0, -0.9], [-1.0, 0, -0.1, -0.35, 0, 0.2]], bend: 1.0, tilt: 0, head: [-0.5, 0, 0.05] },
  basket: { arms: [[-0.4, 0, 0.08, -1.3, 0, 0.15], [-0.4, 0, -0.08, -1.3, 0, -0.15]], bend: -0.06, tilt: 0, head: [0, 0, 0.04] },
  sit: { arms: [[-0.62, 0, 0.05, -0.75, 0, -0.1], [-0.62, 0, -0.12, -0.8, 0, 0.0]], bend: 0.2, tilt: 0, head: [-0.12, 0, 0] },
  stick: { arms: [[-0.3, 0, 0.3, -0.5, 0, -0.9], [-1.5, 0, -0.1, -0.2, 0, 0]], bend: 0.95, tilt: 0, head: [-0.45, 0, 0.1] },
  snap: { arms: [[-1.8, 0, 0.1, -1.67, 0, -0.35], [-1.8, 0, -0.1, -1.67, 0, 0.35]], bend: -0.02, tilt: 0.03, head: [0, 0, 0.05] },
  point: { arms: [[0.32, 0, 0.72, -0.5, 0, -1.75], [-1.2, 0, -0.15, -0.35, 0, 0]], bend: 0.05, tilt: 0, head: [0.05, 0, 0] },
};

interface FaceState { brow: number; angle: number; smile: number; lid: number }
const MOODS: Readonly<Record<Mood, FaceState>> = {
  warm: { brow: 0.25, angle: -0.05, smile: 0.75, lid: 1 },
  dry: { brow: 0.1, angle: 0.05, smile: 0.12, lid: 0.72 },
  stern: { brow: -0.35, angle: 0.4, smile: -0.35, lid: 0.8 },
  amused: { brow: 0.45, angle: -0.1, smile: 0.95, lid: 0.86 },
  shocked: { brow: 1, angle: -0.25, smile: -0.1, lid: 1.2 },
};

const FACE_W = 0.25;
const FACE_H = 0.32;

export interface HeadStyle { skin: string; lips: string; brow: string; iris: string; crow: boolean; freckles: boolean }

/** A head with a face painted on it. Both of them are built on this. */
export class Head {
  readonly root = new THREE.Group();
  mood: Mood = 'warm';
  /** 0..1, driven by the voice. */
  mouth = 0;
  lookX = 0;
  lookY = 0;
  private readonly state: FaceState = { ...MOODS.warm };
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  /** Some screens are very interesting. */
  staring = false;
  private blinkAt = 2;
  private time = 0;
  private painted = '';

  constructor(private readonly style: HeadStyle, size: Vec3) {
    [this.canvas, this.ctx] = makeCanvas(400, 512);
    this.ctx.imageSmoothingEnabled = true;
    this.texture = toTexture(this.canvas);
    const geo = new THREE.SphereGeometry(1, 40, 30);
    const p = geo.attributes['position'] as THREE.BufferAttribute;
    const uv = geo.attributes['uv'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) * size[0];
      const y = p.getY(i) * size[1];
      const z = p.getZ(i) * size[2];
      // A jaw, rather than an egg.
      if (y < 0) x *= 1 + (y / size[1]) * 0.17;
      p.setXYZ(i, x, y, z);
      uv.setXY(i, x / FACE_W + 0.5, z < -0.01 ? 0.02 : y / FACE_H + 0.5);
    }
    geo.computeVertexNormals();
    const skull = new THREE.Mesh(geo, mat('#ffffff', { map: this.texture, roughness: 0.72 }));
    skull.castShadow = skull.receiveShadow = true;
    this.root.add(skull);
    const nose = new THREE.Mesh(ball(0.0135, 14, 10), mat(style.skin, { roughness: 0.7 }));
    nose.scale.set(0.9, 1.25, 1);
    nose.position.set(0, -0.012, size[2] * 0.985);
    this.root.add(nose);
    const ears = new Kit();
    for (const s of [-1, 1]) ears.add(ball(0.022, 12, 8), mat(style.skin, { roughness: 0.75 }), { at: [s * size[0] * 0.985, -0.005, -0.005], scale: [0.45, 1.2, 0.8] });
    this.root.add(ears.build());
    this.paint();
  }

  update(dt: number): void {
    this.time += dt;
    const want = MOODS[this.mood];
    const k = 1 - Math.exp(-dt * 9);
    for (const key of ['brow', 'angle', 'smile', 'lid'] as const) this.state[key] += (want[key] - this.state[key]) * k;
    if (this.staring) this.blinkAt = this.time + 0.4;
    if (this.time > this.blinkAt + 0.14) this.blinkAt = this.time + 1.6 + ((this.time * 7.31) % 1) * 3.4;
    this.paint();
  }

  private paint(): void {
    const { ctx, style, state } = this;
    const blink = this.time > this.blinkAt ? 0.06 : 1;
    const open = Math.max(0.05, state.lid * blink);
    const key = [state.brow, state.angle, state.smile, open, this.mouth, this.lookX, this.lookY].map((v) => Math.round(v * 24)).join();
    if (key === this.painted) return;
    this.painted = key;
    const cx = 200;
    ctx.fillStyle = style.skin;
    ctx.fillRect(0, 0, 400, 512);
    const glow = (x: number, y: number, r: number, color: string): void => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const s of [-1, 1]) {
      glow(cx + s * 84, 306, 54, 'rgba(226,96,80,0.3)');
      glow(cx + s * 52, 240, 44, 'rgba(120,60,50,0.16)');
    }
    glow(cx, 300, 30, 'rgba(150,70,50,0.13)');
    if (style.freckles) {
      ctx.fillStyle = 'rgba(150,84,48,0.45)';
      for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        ctx.arc(cx + Math.sin(i * 12.9) * 92, 292 + Math.cos(i * 7.3) * 20, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const s of [-1, 1]) {
      const ex = cx + s * 55;
      const ey = 246;
      const h = 19 * Math.min(1.25, open);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, ey, 26, h, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#fbf7f0';
      ctx.fill();
      ctx.clip();
      const ix = ex + this.lookX * 11;
      const iy = ey + this.lookY * 8;
      ctx.fillStyle = style.iris;
      ctx.beginPath();
      ctx.arc(ix, iy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#140c08';
      ctx.beginPath();
      ctx.arc(ix, iy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ix + 5, iy - 5, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(40,20,10,0.22)';
      ctx.fillRect(ex - 28, ey - h, 56, 7);
      ctx.restore();
      ctx.strokeStyle = '#3a2016';
      ctx.lineCap = 'round';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 27, h, 0, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();
      if (style.crow) {
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ex + s * 25, ey - 5);
        ctx.lineTo(ex + s * 36, ey - 13);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(130,70,50,0.4)';
        ctx.lineWidth = 2.4;
        for (const d of [-3, 5]) {
          ctx.beginPath();
          ctx.moveTo(ex + s * 35, ey + d);
          ctx.lineTo(ex + s * 46, ey + d * 2.2);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = style.brow;
      ctx.lineWidth = 9;
      const by = 208 - state.brow * 17;
      ctx.beginPath();
      ctx.moveTo(ex - s * 27, by + state.angle * 19 + 3);
      ctx.quadraticCurveTo(ex + s * 4, by - 10 - state.angle * 4, ex + s * 31, by + 5 - state.angle * 9);
      ctx.stroke();
    }
    // mouth
    const my = 356;
    const w = 40 + state.smile * 9 - this.mouth * 6;
    const curve = state.smile * 17;
    if (this.mouth > 0.08) {
      ctx.fillStyle = '#5a1a18';
      ctx.beginPath();
      ctx.moveTo(cx - w, my - curve * 0.6);
      ctx.quadraticCurveTo(cx, my - 5 + curve * 0.2, cx + w, my - curve * 0.6);
      ctx.quadraticCurveTo(cx, my + curve + 34 * this.mouth, cx - w, my - curve * 0.6);
      ctx.fill();
      ctx.fillStyle = '#f8f2e8';
      ctx.fillRect(cx - w * 0.55, my - 3 + curve * 0.1, w * 1.1, 6 * Math.min(1, this.mouth * 2));
    }
    ctx.strokeStyle = style.lips;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx - w, my - curve * 0.6);
    ctx.quadraticCurveTo(cx, my - (this.mouth > 0.08 ? 5 : 0) + curve * (this.mouth > 0.08 ? 0.2 : 1), cx + w, my - curve * 0.6);
    if (this.mouth > 0.08) ctx.quadraticCurveTo(cx, my + curve + 34 * this.mouth, cx - w, my - curve * 0.6);
    ctx.stroke();
    if (state.smile > 0.3 && style.crow) {
      ctx.strokeStyle = 'rgba(140,76,56,0.45)';
      ctx.lineWidth = 3;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + s * (w + 9), my - curve * 0.6, 12, s > 0 ? -0.9 : Math.PI - 0.9, s > 0 ? 0.9 : Math.PI + 0.9);
        ctx.stroke();
      }
    }
    this.texture.needsUpdate = true;
  }
}

const SKIN = '#eab08c';

function mumHead(): { head: Head; glasses: THREE.Group } {
  const head = new Head({ skin: SKIN, lips: '#b8544c', brow: '#7a3c1e', iris: '#5a7a4a', crow: true, freckles: false }, [0.099, 0.128, 0.108]);
  const hair = mat('#8c4526', { roughness: 0.62 });
  const streak = mat('#a86038', { roughness: 0.6 });
  const kit = new Kit();
  // A sensible bob, blow-dried on Sundays.
  kit.add(new THREE.SphereGeometry(0.121, 34, 20, 0, Math.PI * 2, 0, Math.PI * 0.44), hair, { at: [0, 0.026, -0.012], rot: [-0.3, 0, 0], scale: [1, 1.02, 1.04] });
  const side = new THREE.CylinderGeometry(0.116, 0.128, 0.17, 34, 4, true, Math.PI * 0.27, Math.PI * 1.46);
  kit.add(side, mat('#8c4526', { roughness: 0.62, side: THREE.DoubleSide }), { at: [0, -0.02, -0.014], scale: [0.98, 1, 1.02] });
  kit.add(new THREE.TorusGeometry(0.119, 0.016, 10, 30, Math.PI * 1.46), hair, { at: [0, -0.104, -0.014], rot: [Math.PI / 2, 0, Math.PI * 0.77], scale: [1, 1.03, 1] });
  // Fringe, swept to the side with some authority.
  for (let i = 0; i < 6; i++) {
    const a = -0.72 + i * 0.27;
    kit.add(capsule(0.017, 0.05), i % 3 === 1 ? streak : hair, { at: [Math.sin(a) * 0.098, 0.088 - Math.abs(a) * 0.018, Math.cos(a) * 0.098], rot: [-0.35, a, 0.85], scale: [1, 1, 0.55] });
  }
  for (const s of [-1, 1]) kit.add(ball(0.0075, 10, 8), mat('#e8c33f', { metalness: 0.7, roughness: 0.3 }), { at: [s * 0.1, -0.046, 0.022] });
  head.root.add(kit.build());
  const glasses = new THREE.Group();
  const frame = new Kit();
  const temples = new Kit();
  const rim = mat('#7a2a3a', { roughness: 0.3 });
  for (const s of [-1, 1]) {
    frame.add(new THREE.TorusGeometry(0.0245, 0.0028, 8, 26), rim, { at: [s * 0.0345, 0, 0], scale: [1.12, 0.92, 1] });
    temples.add(cylinder(0.002, 0.002, 0.08, 6), rim, { at: [s * 0.0635 + s * 0.014, 0.004, -0.04], rot: [Math.PI / 2, 0, s * 0.36] });
  }
  frame.add(cylinder(0.0022, 0.0022, 0.016, 6), rim, { at: [0, 0.005, 0], rot: [0, 0, Math.PI / 2] });
  // Up in the hair, the arms go where arms of glasses go. Nobody has ever checked.
  glasses.add(frame.build({ cast: false }), temples.build({ cast: false }));
  head.root.add(glasses);
  return { head, glasses };
}

function cardigan(): { kit: Kit; wool: THREE.Material } {
  const wool = mat('#c8963c', { roughness: 1, side: THREE.DoubleSide });
  const kit = new Kit();
  // Open at the front, because it always is.
  const shell: [number, number][] = [[0.168, -0.035], [0.154, 0.06], [0.138, 0.18], [0.148, 0.3], [0.158, 0.38], [0.148, 0.45], [0.112, 0.505], [0.062, 0.54]];
  kit.add(new THREE.LatheGeometry(shell.map(([x, y]) => new THREE.Vector2(x, y)), 34, Math.PI * 0.17, Math.PI * 1.66), wool, { scale: [1.06, 1, 0.8] });
  const [sc, sx] = makeCanvas(8, 256);
  sx.fillStyle = '#efe6d4';
  sx.fillRect(0, 0, 8, 256);
  sx.fillStyle = '#3a5a78';
  for (let y = 6; y < 256; y += 28) sx.fillRect(0, y, 8, 10);
  kit.add(lathe([[0.001, 0.0], [0.136, 0], [0.13, 0.18], [0.138, 0.3], [0.146, 0.38], [0.136, 0.45], [0.1, 0.5], [0.056, 0.525]], 34), mat('#ffffff', { map: toTexture(sc), roughness: 0.95 }), { scale: [1.04, 1, 0.8] });
  // The button band, following the edges round.
  for (const s of [-1, 1]) kit.add(tube([[s * 0.078, -0.03, 0.104], [s * 0.073, 0.18, 0.099], [s * 0.081, 0.36, 0.111], [s * 0.066, 0.46, 0.094], [s * 0.036, 0.535, 0.044]], 0.0085, 20), wool);
  for (let i = 0; i < 4; i++) kit.add(ball(0.008, 10, 8), mat('#6a4a1c', { roughness: 0.4 }), { at: [0.079, 0.05 + i * 0.09, 0.112] });
  kit.add(cylinder(0.041, 0.048, 0.09, 18), mat(SKIN, { roughness: 0.75 }), { at: [0, 0.565, 0.0] });
  kit.add(new THREE.TorusGeometry(0.056, 0.005, 6, 26), mat('#e8dcc8', { roughness: 0.3 }), { at: [0, 0.525, 0.018], rot: [1.2, 0, 0] });
  return { kit, wool };
}

interface Arm { shoulder: THREE.Group; elbow: THREE.Group; hand: THREE.Group }

export class Mum {
  readonly root = new THREE.Group();
  readonly head: Head;
  pose: Pose = 'towel';
  /** 0..1 how far she is through walking anywhere. */
  walking = 0;
  /** World point she is looking at, or null for wherever. */
  lookAt: THREE.Vector3 | null = null;
  glassesOn = false;
  /** Something she is putting her hand on, and nobody is stopping her. */
  reach: THREE.Vector3 | null = null;
  /** Which one she does it with: power buttons with the left, mice with the right. */
  hand: 0 | 1 = 1;
  private reachK = 0;
  private readonly palm = new THREE.Vector3();
  private readonly stretch = new THREE.Quaternion();
  private readonly torso = new THREE.Group();
  private readonly neck = new THREE.Group();
  private readonly arms: [Arm, Arm];
  private readonly glasses: THREE.Group;
  private readonly towel: THREE.Mesh;
  private readonly receiver: THREE.Group;
  private readonly basket: THREE.Group;
  private readonly camera: THREE.Group;
  /** From a cracker. Worn without comment. */
  readonly hat = paperHat();
  private readonly skirt: THREE.Group;
  private readonly lap: THREE.Group;
  private readonly feet: THREE.Group[] = [];
  private readonly current: number[] = new Array<number>(17).fill(0);
  private t = 0;
  private gait = 0;
  private glassesK = 0;
  private settled = false;
  private readonly aim = new THREE.Vector3();
  private readonly eyeLine = new THREE.Vector3();
  private readonly facing = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly unbend = new THREE.Quaternion();

  constructor() {
    const denim = mat('#3f5878', { roughness: 0.95 });
    const skirt = new Kit();
    skirt.add(lathe([[0, 0.36], [0.186, 0.33], [0.19, 0.34], [0.178, 0.55], [0.163, 0.74], [0.14, 0.86], [0, 0.86]], 32), denim, { scale: [1.05, 1, 0.82] });
    this.skirt = skirt.build();
    this.root.add(this.skirt);
    const lap = new Kit();
    for (const s of [-1, 1]) {
      lap.add(capsule(0.09, 0.3), denim, { at: [s * 0.085, 0.0, 0.2], rot: [Math.PI / 2, 0, 0] });
      lap.add(capsule(0.05, 0.3), mat(SKIN, { roughness: 0.8 }), { at: [s * 0.085, -0.22, 0.42] });
      lap.add(capsule(0.045, 0.12), mat('#c86a80', { roughness: 1 }), { at: [s * 0.085, -0.42, 0.47], rot: [Math.PI / 2, 0, 0] });
    }
    this.lap = lap.build();
    this.lap.position.y = 0.56;
    this.lap.visible = false;
    this.root.add(this.lap);
    for (const s of [-1, 1]) {
      const foot = new Kit();
      foot.add(capsule(0.042, 0.26), mat(SKIN, { roughness: 0.8 }), { at: [0, 0.22, 0] });
      foot.add(capsule(0.044, 0.11), mat('#c86a80', { roughness: 1 }), { at: [0, 0.042, 0.045], rot: [Math.PI / 2, 0, 0] });
      foot.add(ball(0.022, 10, 8), mat('#f4e0e6', { roughness: 1 }), { at: [0, 0.085, 0.09] });
      const g = foot.build();
      g.position.x = s * 0.075;
      this.feet.push(g);
      this.root.add(g);
    }
    const { kit, wool } = cardigan();
    this.torso.add(kit.build());
    this.torso.position.y = 0.84;
    this.root.add(this.torso);
    this.neck.position.set(0, 0.6, 0.004);
    this.torso.add(this.neck);
    const { head, glasses } = mumHead();
    this.head = head;
    this.head.root.position.y = 0.112;
    this.glasses = glasses;
    this.neck.add(this.head.root);
    this.hat.position.set(0.004, 0.118, -0.018);
    this.hat.rotation.set(-0.16, 0, 0.09);
    this.hat.scale.setScalar(1.06);
    this.hat.visible = false;
    this.head.root.add(this.hat);

    const arm = (s: -1 | 1): Arm => {
      const shoulder = new THREE.Group();
      shoulder.position.set(s * 0.146, 0.432, 0);
      const upper = new Kit();
      upper.add(capsule(0.046, 0.19), wool, { at: [0, -0.118, 0] });
      upper.add(ball(0.056, 16, 12), wool, { at: [s * -0.008, -0.012, 0] });
      shoulder.add(upper.build());
      const elbow = new THREE.Group();
      elbow.position.y = -0.245;
      const fore = new Kit();
      fore.add(capsule(0.041, 0.15), wool, { at: [0, -0.085, 0] });
      fore.add(cylinder(0.044, 0.044, 0.03, 16), mat('#b0802e', { roughness: 1 }), { at: [0, -0.185, 0] });
      elbow.add(fore.build());
      shoulder.add(elbow);
      const hand = new THREE.Group();
      hand.position.y = -0.225;
      const palm = new Kit();
      const skin = mat(SKIN, { roughness: 0.75 });
      palm.add(ball(0.034, 14, 10), skin, { scale: [0.8, 1.1, 0.55] });
      for (let i = 0; i < 4; i++) palm.add(capsule(0.0085, 0.032), skin, { at: [-0.02 + i * 0.0132, -0.044, 0.004], rot: [0.25, 0, 0] });
      palm.add(capsule(0.0095, 0.024), skin, { at: [s * -0.03, -0.012, 0.012], rot: [0.3, 0, s * -0.8] });
      hand.add(palm.build());
      elbow.add(hand);
      this.torso.add(shoulder);
      return { shoulder, elbow, hand };
    };
    this.arms = [arm(-1), arm(1)];

    // Tea towel. Souvenir of Whitby.
    const cloth = new THREE.PlaneGeometry(0.2, 0.3, 10, 12);
    const p = cloth.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 40) * 0.012 * (0.5 - p.getY(i)));
    cloth.computeVertexNormals();
    const [tc, tx] = makeCanvas(128, 192);
    tx.fillStyle = '#f4f0e4';
    tx.fillRect(0, 0, 128, 192);
    tx.fillStyle = '#c03a30';
    for (const x of [8, 14, 110, 116]) tx.fillRect(x, 0, 3, 192);
    for (const y of [10, 17, 170, 177]) tx.fillRect(0, y, 128, 3);
    this.towel = new THREE.Mesh(cloth, mat('#fff', { map: toTexture(tc), roughness: 1, side: THREE.DoubleSide }));
    this.towel.castShadow = true;
    this.torso.add(this.towel);

    const phone = new Kit();
    phone.add(box(0.035, 0.19, 0.03, 0.013), mat('#f3efe6', { roughness: 0.5 }), { at: [0, 0, 0] });
    phone.add(cylinder(0.023, 0.023, 0.025, 16), mat('#f3efe6', { roughness: 0.5 }), { at: [0, 0.08, 0.017], rot: [Math.PI / 2, 0, 0] });
    phone.add(cylinder(0.023, 0.023, 0.025, 16), mat('#f3efe6', { roughness: 0.5 }), { at: [0, -0.08, 0.017], rot: [Math.PI / 2, 0, 0] });
    this.receiver = phone.build();
    this.receiver.position.set(0.103, -0.02, 0.028);
    this.receiver.rotation.set(-0.35, -1.45, 0);
    this.head.root.add(this.receiver);

    // Twenty-seven exposures, and a picture of a beach on the box.
    const camera = new Kit();
    const card = mat('#f0b81e', { roughness: 0.6 });
    camera.add(box(0.112, 0.056, 0.03, 0.006), card);
    camera.add(box(0.114, 0.02, 0.031, 0.006), mat('#1c5fa8', { roughness: 0.6 }), { at: [0, -0.012, 0] });
    camera.add(cylinder(0.013, 0.015, 0.012, 18), mat('#141414', { roughness: 0.4 }), { at: [0, -0.002, 0.018], rot: [Math.PI / 2, 0, 0] });
    camera.add(box(0.026, 0.015, 0.004, 0.002), mat('#fbfdff', { roughness: 0.2 }), { at: [0.038, 0.014, 0.016] });
    camera.add(box(0.014, 0.01, 0.004, 0.002), mat('#141414', { roughness: 0.3 }), { at: [0, 0.018, 0.016] });
    this.camera = camera.build();
    this.camera.position.set(0, 0.004, 0.158);
    this.head.root.add(this.camera);

    const basket = new Kit();
    const cane = mat('#c09a5e', { roughness: 1, side: THREE.DoubleSide });
    basket.add(cylinder(0.2, 0.16, 0.19, 26, true), cane);
    for (let i = 0; i < 4; i++) basket.add(new THREE.TorusGeometry(0.163 + i * 0.012, 0.007, 6, 28), mat('#94703c', { roughness: 1 }), { at: [0, -0.09 + i * 0.06, 0], rot: [Math.PI / 2, 0, 0] });
    for (const [x, z, c] of [[-0.05, 0.03, '#f4f0e8'], [0.07, -0.02, '#8ab0c8'], [0, -0.07, '#e8d0d8']] as const) basket.add(ball(0.1, 14, 10), mat(c, { roughness: 1 }), { at: [x, 0.06, z], scale: [1, 0.55, 0.9] });
    this.basket = basket.build();
    this.basket.position.set(0, 0.2, 0.31);
    this.torso.add(this.basket);
    this.update(0);
  }

  /** Skip straight to the current pose. */
  snap(): void {
    this.settled = false;
  }

  /** Where her eyes are, in the world. */
  eyes(out: THREE.Vector3): THREE.Vector3 {
    return this.head.root.localToWorld(out.set(0, 0.015, 0.1));
  }

  /** Stand wherever puts her head at this world point. */
  placeHead(at: THREE.Vector3): void {
    this.root.updateWorldMatrix(true, true);
    const now = this.head.root.getWorldPosition(new THREE.Vector3());
    this.root.position.x += at.x - now.x;
    this.root.position.z += at.z - now.z;
  }

  update(dt: number): void {
    this.t += dt;
    const j = POSES[this.pose];
    const want = [...j.arms[0], ...j.arms[1], j.bend, j.tilt, ...j.head];
    const k = this.settled ? 1 - Math.exp(-dt * 7) : 1;
    this.settled = true;
    const c = this.current;
    for (let i = 0; i < 17; i++) c[i] = c[i]! + (want[i]! - c[i]!) * k;

    const breathe = Math.sin(this.t * 1.7);
    const sway = Math.sin(this.t * 0.6) * 0.012;
    this.arms.forEach((arm, i) => {
      const o = i * 6;
      const swing = Math.sin(this.gait + i * Math.PI) * 0.3 * this.walking;
      arm.shoulder.rotation.set(c[o]! + swing + breathe * 0.012, c[o + 1]!, -c[o + 2]!);
      arm.elbow.rotation.set(c[o + 3]!, c[o + 4]!, -c[o + 5]!);
    });
    if (this.pose === 'towel') {
      const wipe = Math.sin(this.t * 4.6) * 0.09;
      this.arms[0].elbow.rotation.z += wipe;
      this.arms[1].elbow.rotation.z += wipe * 0.6;
      this.arms[1].elbow.rotation.x += Math.cos(this.t * 4.6) * 0.05;
    }
    if (this.pose === 'sit') {
      this.arms[1].elbow.rotation.z += Math.sin(this.t * 2.3) * 0.05;
      this.arms[1].elbow.rotation.x += Math.sin(this.t * 3.1) * 0.04;
    }
    this.torso.rotation.set(c[12]! + breathe * 0.006, 0, c[13]! + sway);
    const sitting = this.pose === 'sit';
    this.skirt.visible = !sitting;
    this.lap.visible = sitting;
    this.torso.position.y = (sitting ? 0.5 : 0.84) - Math.max(0, c[12]! - 0.3) * 0.17 + Math.abs(Math.sin(this.gait)) * 0.022 * this.walking;
    this.gait += dt * 8.5 * this.walking;
    this.feet.forEach((f, i) => {
      f.visible = !sitting;
      const s = Math.sin(this.gait + i * Math.PI);
      f.position.z = s * 0.13 * this.walking;
      f.position.y = Math.max(0, Math.cos(this.gait + i * Math.PI)) * 0.05 * this.walking;
    });

    this.reachK += ((this.reach ? 1 : 0) - this.reachK) * (1 - Math.exp(-dt * 8));
    if (this.reach) this.palm.copy(this.reach);
    if (this.reachK > 0.01) {
      // Point the whole arm at it. It is a short arm with a lot of certainty.
      const { shoulder, elbow } = this.arms[this.hand];
      this.root.updateWorldMatrix(true, false);
      this.torso.updateMatrix();
      this.torso.updateWorldMatrix(false, false);
      this.torso.worldToLocal(this.aim.copy(this.palm)).sub(shoulder.position).normalize();
      this.stretch.setFromUnitVectors(this.eyeLine.set(0, -1, 0), this.aim);
      shoulder.quaternion.slerp(this.stretch, this.reachK);
      elbow.rotation.set(elbow.rotation.x * (1 - this.reachK), elbow.rotation.y, elbow.rotation.z * (1 - this.reachK));
    }

    // Eyes first, then the head, then the rest of the conversation. Worked out
    // from the hips, so that however far she bends her head stays the right way up.
    let yaw = 0;
    let pitch = c[14]! + c[12]!;
    if (this.lookAt) {
      this.root.updateWorldMatrix(true, false);
      this.torso.updateMatrix();
      this.root.worldToLocal(this.aim.copy(this.lookAt));
      this.aim.sub(this.eyeLine.set(0, 0.12, 0).add(this.neck.position).applyMatrix4(this.torso.matrix));
      yaw = Math.atan2(this.aim.x, this.aim.z);
      pitch = -Math.atan2(this.aim.y, Math.hypot(this.aim.x, this.aim.z));
    }
    const hy = Math.max(-1.05, Math.min(1.05, yaw)) * 0.82;
    const hp = this.lookAt ? Math.max(-0.75, Math.min(0.6, pitch)) * 0.78 : pitch;
    const hk = dt === 0 ? 1 : 1 - Math.exp(-dt * 6.5);
    const r = this.facing;
    const nod = Math.sin(this.t * 7.5) * 0.03 * this.head.mouth;
    r.y += (hy - r.y) * hk;
    r.x += (hp + nod - r.x) * hk;
    r.z += (c[16]! - r.z) * hk;
    this.neck.quaternion.setFromEuler(r).premultiply(this.unbend.copy(this.torso.quaternion).invert());
    this.head.lookX = Math.max(-1, Math.min(1, (yaw - r.y) * 1.9));
    this.head.lookY = Math.max(-1, Math.min(1, (pitch - r.x) * 1.9));

    this.glassesK += ((this.glassesOn ? 1 : 0) - this.glassesK) * hk;
    const g = this.glassesK;
    this.glasses.position.set(0, 0.123 - g * 0.108, 0.07 + g * 0.043);
    this.glasses.rotation.x = -0.75 * (1 - g);
    this.glasses.children[1]!.visible = g > 0.4;

    this.receiver.visible = this.pose === 'phone';
    this.basket.visible = this.pose === 'basket';
    this.camera.visible = this.pose === 'snap';
    this.towel.visible = !this.basket.visible && !sitting;
    // In her hands, or thrown over a shoulder. It gets there the way they do.
    const to = this.pose === 'towel' ? IN_HAND : ON_SHOULDER;
    const { position, rotation, scale } = this.towel;
    const flick = k === 1 ? 1 : 1 - Math.exp(-dt * 11);
    const near = (from: number, i: number): number => from + (to[i]! - from) * flick;
    position.set(near(position.x, 0), near(position.y, 1), near(position.z, 2));
    rotation.set(near(rotation.x, 3), near(rotation.y, 4), near(rotation.z, 5));
    scale.set(near(scale.x, 6), near(scale.y, 7), 1);
    this.head.update(dt);
  }
}

/** Daniel, thirteen. Only ever seen in dialogue boxes, like the greats. */
export class DanielBust {
  readonly root = new THREE.Group();
  readonly head: Head;

  constructor() {
    this.head = new Head({ skin: '#edbd9a', lips: '#b8705e', brow: '#4a2e18', iris: '#5a7898', crow: false, freckles: true }, [0.097, 0.12, 0.105]);
    const hair = mat('#5a3a1e', { roughness: 0.8 });
    const kit = new Kit();
    kit.add(new THREE.SphereGeometry(0.117, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.46), hair, { at: [0, 0.022, -0.012], rot: [-0.26, 0, 0] });
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4;
      const r = 0.05 + (i % 5) * 0.012;
      kit.add(new THREE.ConeGeometry(0.02, 0.066, 6), hair, { at: [Math.sin(a) * r, 0.128 - (i % 5) * 0.01, Math.cos(a) * r - 0.008], rot: [Math.cos(a) * 0.95, 0, -Math.sin(a) * 0.95] });
    }
    for (let i = 0; i < 5; i++) kit.add(new THREE.ConeGeometry(0.018, 0.062, 6), hair, { at: [-0.06 + i * 0.03, 0.074, 0.093 - Math.abs(i - 2) * 0.007], rot: [2.8, 0, 0.35 - i * 0.07] });
    this.head.root.add(kit.build());
    this.root.add(this.head.root);
    const body = new Kit();
    const hoodie = mat('#3a5fa8', { roughness: 1 });
    body.add(lathe([[0, -0.4], [0.17, -0.4], [0.172, -0.24], [0.12, -0.165], [0.05, -0.14], [0, -0.14]], 26), hoodie, { scale: [1.05, 1, 0.76] });
    body.add(new THREE.TorusGeometry(0.076, 0.032, 10, 24), hoodie, { at: [0, -0.142, -0.018], rot: [1.25, 0, 0] });
    body.add(cylinder(0.04, 0.045, 0.09, 16), mat('#edbd9a', { roughness: 0.75 }), { at: [0, -0.12, 0] });
    for (const s of [-1, 1]) body.add(cylinder(0.004, 0.004, 0.12, 6), mat('#e8e2d2'), { at: [s * 0.035, -0.235, 0.121], rot: [0.12, 0, 0] });
    this.root.add(body.build());
  }
}
