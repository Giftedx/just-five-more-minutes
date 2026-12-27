/**
 * Mum. Five foot four of cardigan, tea towel and pattern recognition. She is
 * never frightening. She has simply been here before you every single time.
 */
import * as THREE from 'three';
import { ball, box, capsule, cylinder, Kit, lathe, mat, tube, type Vec3 } from './kit';
import { Head, hair, ramp } from './head';
import { hold } from './grip';
import { paperHat } from './keepsakes';
import type { MumPose } from '../evening';
import { makePicture, toTexture } from './textures';

export type Pose = MumPose;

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

const SKIN = '#f0bd9c';
/** The same, with less sun on it. */
export const BOY_SKIN = '#f2c4a4';


function mumHead(): { head: Head; glasses: THREE.Group } {
  const head = new Head({ skin: SKIN, blush: '#e2705c', lips: '#c4605a', brow: '#84452a', iris: '#6a8a4e', lashes: true, freckles: false }, [0.104, 0.123, 0.107]);
  // A sensible bob, blow-dried on Sundays, with a fringe swept to one side with some authority.
  head.root.add(hair({
    colors: ['#93492a', '#c97a48', '#6a2f1a'], size: [0.12, 0.141, 0.122], tuck: 0.2,
    line: (a) => {
      const side = Math.abs(a);
      const fringe = 0.066 - a * 0.026 + Math.cos(a * 9) * 0.0035;
      return fringe + (-0.108 - fringe) * ramp(0.86, 1.12, side) - ramp(1.6, 3, side) * 0.006;
    },
    lift: (a, v) => Math.cos(a * 9 + v * 3) * 0.012 * ramp(1.2, 0.6, Math.abs(a)),
  }));
  const kit = new Kit();
  for (const s of [-1, 1]) kit.add(ball(0.0075, 10, 8), mat('#e8c33f', { metalness: 0.7, roughness: 0.3 }), { at: [s * 0.106, -0.05, 0.022] });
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
  const [sc, sx] = makePicture(8, 256);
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

interface Arm {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Group;
  open: THREE.Group;
  curled: THREE.Group;
}

// Fingers come round the front of the camera, thumb behind the case.
// Turn this grip upwards for the basket, so the fingertips hook over the rim.
function closedHand(side: number, skin: THREE.Material): THREE.Group {
  const kit = new Kit();
  kit.add(ball(0.031, 12, 9), skin, { scale: [0.54, 1.12, 0.87] });
  for (let i = 0; i < 4; i++) {
    const y = (i - 1.5) * 0.014;
    const x = -side * [0.026, 0.035, 0.04, 0.037][i]!;
    const end: Vec3 = [x, y, 0.02];
    kit.add(tube([[0, y, 0.009], [-side * 0.009, y, 0.022], [x * 0.64, y, 0.024], end], 0.007, 8), skin);
    kit.add(ball(0.007, 7, 5), skin, { at: end });
  }
  kit.add(tube([[0, 0.002, -0.007], [-side * 0.012, 0.009, -0.024], [-side * 0.036, 0.015, -0.024]], 0.01, 8), skin);
  kit.add(ball(0.01, 8, 6), skin, { at: [-side * 0.036, 0.015, -0.024] });
  return kit.build();
}

const basketTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const phoneTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);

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
  private readonly gripAt = new THREE.Vector3();
  private readonly gripFrame = new THREE.Matrix4();
  private readonly gripTurn = new THREE.Quaternion();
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
    this.head.root.position.y = 0.1;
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
      const skin = mat(SKIN, { roughness: 0.75 });
      fore.add(capsule(0.041, 0.15), wool, { at: [0, -0.085, 0] });
      fore.add(cylinder(0.044, 0.044, 0.03, 16), mat('#b0802e', { roughness: 1 }), { at: [0, -0.185, 0] });
      fore.add(capsule(0.019, 0.027), skin, { at: [0, -0.207, 0] });
      elbow.add(fore.build());
      shoulder.add(elbow);
      const hand = new THREE.Group();
      hand.position.y = -0.225;
      const palm = new Kit();
      palm.add(ball(0.034, 14, 10), skin, { scale: [0.8, 1.1, 0.55] });
      for (let i = 0; i < 4; i++) palm.add(capsule(0.0085, 0.032), skin, { at: [-0.02 + i * 0.0132, -0.044, 0.004], rot: [0.25, 0, 0] });
      palm.add(capsule(0.0095, 0.024), skin, { at: [s * -0.03, -0.012, 0.012], rot: [0.3, 0, s * -0.8] });
      const open = palm.build(), curled = closedHand(s, skin);
      hand.add(open, curled);
      elbow.add(hand);
      this.torso.add(shoulder);
      return { shoulder, elbow, hand, open, curled };
    };
    this.arms = [arm(-1), arm(1)];

    // Tea towel. Souvenir of Whitby.
    const cloth = new THREE.PlaneGeometry(0.2, 0.3, 10, 12);
    const p = cloth.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 40) * 0.012 * (0.5 - p.getY(i)));
    cloth.computeVertexNormals();
    const [tc, tx] = makePicture(128, 192);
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

  private grip(arm: Arm, side: number): void {
    const { shoulder, elbow, hand, open, curled } = arm;
    const prop = this.pose === 'snap' ? this.camera : this.pose === 'basket' ? this.basket
      : this.pose === 'phone' && side === 1 ? this.receiver : null;
    open.visible = !prop;
    curled.visible = !!prop;
    if (!prop) {
      hand.quaternion.identity();
      return;
    }
    // Resolve the handle after the head has turned, including the receiver tilt.
    prop.updateWorldMatrix(true, false);
    this.gripFrame.copy(this.torso.matrixWorld).invert().multiply(prop.matrixWorld);
    const turn = this.gripTurn.setFromRotationMatrix(this.gripFrame);
    if (prop === this.camera) {
      this.gripAt.set(side * 0.065, 0, 0);
    } else if (prop === this.basket) {
      this.gripAt.set(side * 0.21, 0.074, 0);
      turn.multiply(basketTurn);
    } else {
      this.gripAt.set(0, -0.006, -0.029);
      turn.multiply(phoneTurn);
    }
    hold(shoulder, elbow, hand, this.gripAt.applyMatrix4(this.gripFrame), turn, side);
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
    this.grip(this.arms[0], -1);
    this.grip(this.arms[1], 1);
  }
}

/** Mike, thirteen. Only ever seen in dialogue boxes, like the greats. */
export class MikeBust {
  readonly root = new THREE.Group();
  readonly head: Head;

  constructor() {
    this.head = new Head({ skin: BOY_SKIN, blush: '#e2705c', lips: '#c67a68', brow: '#5a3820', iris: '#6a8a4e', lashes: false, freckles: true }, [0.101, 0.116, 0.104]);
    const brown = mat('#5f3d20', { roughness: 0.8 });
    // Short at the sides, because she made him. Gel on top, because nobody could stop him.
    this.head.root.add(hair({
      colors: ['#5f3d20', '#8a6038', '#3c2412'], size: [0.111, 0.134, 0.114], tuck: 0.03,
      line: (a) => 0.07 + Math.cos(a * 11) * 0.007 + (-0.012 - 0.07) * ramp(0.95, 1.2, Math.abs(a)) - ramp(1.7, 2.6, Math.abs(a)) * 0.05,
    }));
    const kit = new Kit();
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const r = 0.012 + Math.sqrt(i / 26) * 0.072;
      const out = (r / 0.084) * 0.9;
      kit.add(new THREE.ConeGeometry(0.0175, 0.052, 7), brown, { at: [Math.sin(a) * r, 0.139 - r * r * 5.6, Math.cos(a) * r], rot: [Math.cos(a) * out, 0, -Math.sin(a) * out] });
    }
    this.head.root.add(kit.build());
    this.root.add(this.head.root);
    const body = new Kit();
    const hoodie = mat('#3a5fa8', { roughness: 1 });
    body.add(lathe([[0, -0.4], [0.17, -0.4], [0.172, -0.24], [0.12, -0.165], [0.05, -0.14], [0, -0.14]], 26), hoodie, { scale: [1.05, 1, 0.76] });
    body.add(new THREE.TorusGeometry(0.076, 0.032, 10, 24), hoodie, { at: [0, -0.142, -0.018], rot: [1.25, 0, 0] });
    body.add(cylinder(0.04, 0.045, 0.09, 16), mat(BOY_SKIN, { roughness: 0.8 }), { at: [0, -0.12, 0] });
    for (const s of [-1, 1]) body.add(cylinder(0.004, 0.004, 0.12, 6), mat('#e8e2d2'), { at: [s * 0.035, -0.235, 0.121], rot: [0.12, 0, 0] });
    this.root.add(body.build());
  }
}
