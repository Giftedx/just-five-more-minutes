/**
 * Daniel, all of him. He is only ever seen by a mirror and by his mother, and
 * neither of them has mentioned the posture. Everything here is placed where
 * it is in the room, joint by joint, so he bends wherever he is put.
 */
import * as THREE from 'three';
import { ball, box, capsule, Kit, mat } from './kit';
import { DanielBust } from './mum';

export type Posture = 'sit' | 'stand' | 'kneel';

const UP = new THREE.Vector3(0, 1, 0);
/** Where his bottom goes. It has worn a groove. */
const SEAT = new THREE.Vector3(0.9, 0.6, -0.8);
/** Where his hands go if nobody says otherwise. */
const KEYS = new THREE.Vector3(0.76, 0.795, -1.27);

interface Bone { mesh: THREE.Object3D; length: number }

export class Boy {
  readonly root = new THREE.Group();
  private readonly bust = new DanielBust();
  readonly head = this.bust.head;
  private readonly torso: Bone;
  private readonly limbs: { upper: Bone; fore: Bone; hand: THREE.Object3D; thigh: Bone; shin: Bone; shoe: THREE.Object3D }[];
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly along = new THREE.Vector3();

  constructor() {
    const hoodie = mat('#3a5fa8', { roughness: 1 });
    const denim = mat('#2c3850', { roughness: 1 });
    const skin = mat('#edbd9a', { roughness: 0.75 });
    const add = (kit: Kit): THREE.Object3D => {
      const o = kit.build();
      this.root.add(o);
      return o;
    };
    const bone = (r: number, length: number, m: THREE.Material, flat = 1): Bone => ({ mesh: add(new Kit().add(capsule(r, length - r), m, { scale: [1, 1, flat] })), length });
    // The hood. Never up, because she would say something.
    const hood = new Kit();
    hood.add(ball(0.1, 20, 14), hoodie, { at: [0, -0.2, -0.088], rot: [0.35, 0, 0], scale: [1.12, 0.86, 0.5] });
    hood.add(new THREE.TorusGeometry(0.07, 0.022, 8, 22), mat('#31528f', { roughness: 1 }), { at: [0, -0.158, -0.082], rot: [1.75, 0, 0], scale: [1.1, 0.8, 1] });
    this.bust.root.add(hood.build());
    // Wants a haircut.
    this.head.root.add(new Kit().add(new THREE.SphereGeometry(0.115, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), mat('#5a3a1e', { roughness: 0.8 }), { at: [0, 0.004, -0.018], rot: [-1.15, 0, 0], scale: [0.98, 1, 1] }).build());
    this.root.add(this.bust.root);
    this.torso = bone(0.165, 0.46, hoodie, 0.74);
    this.limbs = [0, 1].map(() => {
      const shoe = new Kit();
      shoe.add(box(0.082, 0.062, 0.2, 0.026), mat('#e9e6de', { roughness: 0.8 }), { at: [0, 0.034, 0.045] });
      shoe.add(box(0.086, 0.02, 0.21, 0.008), mat('#b3261e', { roughness: 0.8 }), { at: [0, 0.012, 0.045] });
      return {
        upper: bone(0.05, 0.25, hoodie), fore: bone(0.043, 0.25, hoodie), hand: add(new Kit().add(ball(0.036, 14, 10), skin, { scale: [0.9, 0.7, 1.2] })),
        thigh: bone(0.072, 0.4, denim), shin: bone(0.055, 0.42, denim), shoe: add(shoe),
      };
    });
  }

  private stretch({ mesh, length }: Bone, a: THREE.Vector3, b: THREE.Vector3): void {
    this.along.subVectors(b, a);
    const far = this.along.length();
    mesh.position.copy(a).addScaledVector(this.along, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, this.along.normalize()).multiply(this.turn);
    mesh.scale.y = Math.max(0.4, far / length);
  }

  /**
   * `eye` is where he is looking from and `yaw` and `pitch` are where he is
   * looking, as a camera has them. `hands`: left and right, if they are busy.
   */
  pose(eye: THREE.Vector3, yaw: number, pitch: number, how: Posture, hands: readonly [THREE.Vector3 | null, THREE.Vector3 | null] = [null, null]): void {
    const { bust, forward, right, turn } = this;
    // In the chair, his body faces the computer whatever his head is doing.
    const facing = how === 'sit' ? 0 : yaw;
    forward.set(-Math.sin(facing), 0, -Math.cos(facing));
    right.set(Math.cos(facing), 0, -Math.sin(facing));
    turn.setFromAxisAngle(UP, facing + Math.PI);
    const from = (p: THREE.Vector3, f: number, r: number, y: number): THREE.Vector3 => p.clone().addScaledVector(forward, f).addScaledVector(right, r).setY(y);

    bust.root.position.copy(eye).y -= 0.015;
    bust.root.position.addScaledVector(forward, -0.06);
    bust.root.quaternion.copy(turn);
    bust.head.root.rotation.set(-pitch, yaw - facing, 0);
    const neck = bust.root.position.clone();
    neck.y -= 0.2;
    const hip = how === 'sit' ? SEAT.clone() : from(neck, how === 'kneel' ? -0.12 : -0.02, 0, how === 'kneel' ? 0.44 : 0.84);
    this.stretch(this.torso, hip, neck.clone().setY(neck.y - 0.08));
    this.limbs.forEach((limb, i) => {
      const s = i ? 1 : -1;
      const shoulder = from(neck, 0, s * 0.155, neck.y - 0.07);
      const busy = hands[i] ?? (how === 'sit' ? KEYS.clone().setX(KEYS.x + i * 0.2) : null);
      const hand = busy ?? from(hip, 0.09, s * 0.23, how === 'kneel' ? 0.52 : hip.y - 0.1);
      const elbow = shoulder.clone().lerp(hand, 0.5).addScaledVector(right, s * 0.05);
      elbow.y -= busy ? 0.09 : 0;
      this.stretch(limb.upper, shoulder, elbow);
      this.stretch(limb.fore, elbow, hand);
      limb.hand.position.copy(hand);
      limb.hand.quaternion.copy(turn);
      const top = from(hip, 0.02, s * 0.085, hip.y - 0.03);
      const knee = how === 'sit' ? from(hip, 0.4, s * 0.1, 0.55) : how === 'kneel' ? from(hip, 0.16, s * 0.1, 0.07) : from(hip, 0.03, s * 0.09, 0.45);
      const foot = how === 'sit' ? from(hip, 0.36, s * 0.11, 0.08) : how === 'kneel' ? from(hip, -0.26, s * 0.1, 0.07) : from(hip, 0, s * 0.095, 0.08);
      this.stretch(limb.thigh, top, knee);
      this.stretch(limb.shin, knee, foot);
      limb.shoe.position.copy(foot).setY(how === 'kneel' ? 0.05 : 0);
      limb.shoe.quaternion.copy(turn);
    });
  }
}
