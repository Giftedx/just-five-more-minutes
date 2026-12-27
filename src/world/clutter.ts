/**
 * The evidence: every mug, wrapper and sock tonight's chores are made of,
 * the places they are meant to be, and the flight paths between the two.
 */
import * as THREE from 'three';
import type { ChoreId } from '../director/director';
import type { NightSpec, PhysicalChore } from '../director/nights';
import type { ExamineId } from '../dialogue/examine';
import { ball, box, cylinder, Kit, lathe, mat, type Vec3 } from './kit';
import { rollOut } from './path';
import { DESK_TOP, proxyBox, type Hotspot, type RoomWorld } from './room';
import * as tex from './textures';

export type TargetId = 'tray' | 'bin' | 'basket';

export interface ItemProp {
  id: string;
  chore: ChoreId;
  physical: PhysicalChore['id'];
  name: string;
  examine: ExamineId;
  root: THREE.Group;
  proxy: THREE.Mesh;
  /** Resting height of the origin above whatever it is on. */
  lift: number;
  home: THREE.Vector3;
  flight: Flight | null;
  /** On its way from a hand to where it belongs. */
  slide: { from: THREE.Vector3; to: THREE.Vector3; k: number } | null;
}

export interface Target {
  id: TargetId;
  name: string;
  accepts: PhysicalChore['id'];
  examine: ExamineId;
  proxy: THREE.Mesh;
  root: THREE.Group;
  slots: THREE.Vector3[];
  used: number;
}

export interface TugPoint {
  id: string;
  chore: ChoreId;
  physical: 'bed' | 'curtains';
  name: string;
  examine: ExamineId;
  proxy: THREE.Mesh;
  side: 0 | 1;
  done: boolean;
  /** 0 = as found, 1 = as asked. */
  k: number;
}

interface Flight {
  from: THREE.Vector3;
  velocity: THREE.Vector3;
  t: number;
  spin: THREE.Vector3;
}

const MUG_AT: readonly Vec3[] = [[0.5, DESK_TOP, -1.4], [2.4, 0.98, 0.74], [-1.06, 0.42, -1.67]];
const WRAPPER_AT: readonly Vec3[] = [[0.31, DESK_TOP, -1.34], [1.18, 0, 0.62], [-1.2, 0, -0.32], [-0.42, 0.008, 0.72], [0.62, 0, -0.28]];
const LAUNDRY_AT: readonly Vec3[] = [[1.14, 0, 1.32], [-0.34, 0, -0.75], [-1.22, 0, 1.05]];
const BIN_AT: Vec3 = [2.14, 0, -1.22];
const GRAVITY = 7.2;
export const BIN_RADIUS = 0.15;
const BIN_HEIGHT = 0.31;

function mug(i: number): THREE.Group {
  const body = mat(['#c8452e', '#e8e2d2', '#4a7a9a'][i % 3]!, { roughness: 0.32 });
  const inside = mat('#efe8d8', { roughness: 0.4, side: THREE.DoubleSide });
  const kit = new Kit();
  kit.add(lathe([[0, 0], [0.036, 0], [0.04, 0.006], [0.04, 0.09], [0.0375, 0.092], [0.036, 0.09], [0.036, 0.012]], 26), body);
  kit.add(cylinder(0.0355, 0.0355, 0.04, 22, true), inside, { at: [0, 0.071, 0] });
  kit.add(new THREE.TorusGeometry(0.022, 0.0058, 8, 18, Math.PI * 1.25), body, { at: [0.041, 0.047, 0], rot: [0, 0, -Math.PI * 0.62] });
  kit.add(cylinder(0.035, 0.035, 0.002, 22), mat(['#5a3418', '#4a5a2a', '#3a2412'][i % 3]!, { roughness: 0.25 }), { at: [0, 0.052, 0] });
  if (i % 3 === 1) for (const [x, z] of [[0.01, 0.012], [-0.014, -0.004], [0.004, -0.016]] as const) kit.add(ball(0.007, 8, 6), mat('#9ab070', { roughness: 1 }), { at: [x, 0.055, z], scale: [1, 0.6, 1] });
  const g = kit.build();
  if (i % 3 === 1) {
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0404, 0.0404, 0.05, 20, 1, true, 2.4, 1.5), mat('#fff', { map: tex.plate('BEST MUM', '#e8e2d2', '#b02a24', 128, 64, 2), roughness: 0.32 }));
    label.position.y = 0.047;
    g.add(label);
  }
  return g;
}

function wrapper(i: number): THREE.Group {
  const geo = new THREE.PlaneGeometry(0.15, 0.1, 12, 8);
  const p = geo.attributes['position'] as THREE.BufferAttribute;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k);
    const y = p.getY(k);
    p.setXYZ(k, x * 0.92, 0.012 + Math.sin(x * 60 + i) * 0.009 + Math.cos(y * 74 + i * 2) * 0.009 + Math.abs(x) * 0.12, -y * 0.92);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat('#fff', { map: tex.wrapper(i), roughness: 0.32, metalness: 0.25, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = true;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

/** A garment-shaped argument. */
function heap(color: string, r: number, h: number, seed: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(r, 26, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = geo.attributes['position'] as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    const fold = 1 + Math.sin(a * 5 + seed) * 0.13 + Math.sin(a * 9 - seed * 2 + y * 30) * 0.07;
    p.setXYZ(i, x * fold, (y / r) * h * (0.82 + Math.sin(x * 34 + seed) * 0.14 + Math.cos(z * 29) * 0.12), z * fold * 0.86);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat(color, { roughness: 1 }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

function garment(i: number): THREE.Group {
  const g = new THREE.Group();
  if (i % 3 === 0) {
    g.add(heap('#3f4f6e', 0.19, 0.17, 1));
    const hood = heap('#4a5b7c', 0.1, 0.1, 3);
    hood.position.set(0.05, 0.1, 0.03);
    g.add(hood);
    const k = new Kit();
    for (const s of [-1, 1]) k.add(cylinder(0.003, 0.003, 0.1, 6), mat('#e8e2d2'), { at: [0.11 + s * 0.012, 0.09, 0.1 + s * 0.02], rot: [0.9, 0, s * 0.3] });
    g.add(k.build());
  } else if (i % 3 === 1) {
    const k = new Kit();
    const wool = mat('#e8e2d2', { roughness: 1 });
    const band = mat('#b03a30', { roughness: 1 });
    k.add(box(0.065, 0.032, 0.14, 0.015), wool, { at: [0, 0.018, 0.03] });
    k.add(box(0.062, 0.03, 0.11, 0.014), wool, { at: [0.04, 0.018, -0.045], rot: [0, 0.95, 0] });
    k.add(box(0.067, 0.034, 0.018, 0.008), band, { at: [0, 0.018, 0.082] });
    k.add(box(0.067, 0.034, 0.012, 0.006), band, { at: [0, 0.018, 0.055] });
    g.add(k.build());
  } else {
    g.add(heap('#e8e8ea', 0.17, 0.1, 5));
    const k = new Kit();
    k.add(box(0.09, 0.012, 0.04, 0.005), mat('#f4f4f6', { roughness: 1 }), { at: [0.03, 0.1, 0.03], rot: [0.2, 0.5, 0.1] });
    k.add(box(0.03, 0.008, 0.2, 0.004), mat('#2c4a6e', { roughness: 0.8 }), { at: [0.09, 0.055, 0.08], rot: [0.35, 0.8, 0] });
    g.add(k.build());
  }
  return g;
}

const ITEM: Readonly<Record<'mugs' | 'wrappers' | 'laundry', { name: (i: number) => string; examine: (i: number) => ExamineId; make: (i: number) => THREE.Group; at: readonly Vec3[]; proxy: Vec3 }>> = {
  mugs: { name: () => 'Mug', examine: () => 'mug', make: mug, at: MUG_AT, proxy: [0.13, 0.13, 0.13] },
  wrappers: { name: () => 'Wrapper', examine: () => 'wrapper', make: wrapper, at: WRAPPER_AT, proxy: [0.2, 0.09, 0.18] },
  laundry: {
    name: (i) => ['Hoodie', 'Sock', 'School shirt'][i % 3]!, examine: (i) => (['hoodie', 'sock', 'shirt'] as const)[i % 3]!,
    make: garment, at: LAUNDRY_AT, proxy: [0.38, 0.22, 0.34],
  },
};

export class Clutter {
  readonly items: ItemProp[] = [];
  readonly targets: Target[] = [];
  readonly tugs: TugPoint[] = [];
  private readonly curtainTugs: TugPoint[];
  private readonly bedTugs: TugPoint[];
  /** A thrown thing has landed: in the bin, or in the way. */
  onLanded: ((item: ItemProp, inTarget: Target | null) => void) | null = null;

  constructor(private readonly room: Pick<RoomWorld, 'root' | 'colliders' | 'curtains' | 'setBedMess'>, spec: NightSpec, tidied = false) {
    for (const slot of ['mugs', 'wrappers', 'laundry'] as const) {
      const c = spec.slots[slot];
      if (c.id === 'bed' || c.id === 'curtains') {
        for (const side of [0, 1] as const) {
          const proxy = c.id === 'bed'
            // Meet at the centre fold. The pillow and bed frame keep their own actions.
            ? proxyBox(1.1, 0.42, 0.75, [-1.88, 0.45, side ? -0.125 : -0.875])
            : room.curtains.target(side);
          room.root.add(proxy);
          this.tugs.push({
            id: `${c.id}-${side}`, chore: slot, physical: c.id, side, done: false, k: 0, proxy,
            name: c.id === 'bed' ? 'Duvet' : 'Curtain', examine: c.id === 'bed' ? 'duvet' : 'curtain',
          });
        }
        continue;
      }
      // She has been in.
      if (tidied) continue;
      const def = ITEM[c.id];
      for (let i = 0; i < c.count; i++) {
        const root = def.make(i);
        root.position.set(...def.at[i]!);
        root.rotation.y = [0.4, -0.9, 2.1, 1.3, -2.2][i % 5]!;
        const proxy = proxyBox(...def.proxy, [0, def.proxy[1] / 2 - 0.01, 0]);
        root.add(proxy);
        room.root.add(root);
        this.items.push({
          id: `${c.id}-${i}`, chore: slot, physical: c.id, name: def.name(i), examine: def.examine(i), root, proxy,
          lift: 0, home: root.position.clone(), flight: null, slide: null,
        });
      }
    }
    this.curtainTugs = this.tugs.filter((t) => t.physical === 'curtains');
    this.bedTugs = this.tugs.filter((t) => t.physical === 'bed');
    this.buildTargets();
  }

  private buildTargets(): void {
    const { room } = this;
    const add = (id: TargetId, name: string, accepts: PhysicalChore['id'], at: Vec3, proxy: Vec3, kit: Kit, slots: Vec3[]): void => {
      const root = kit.build();
      root.position.set(...at);
      room.root.add(root);
      const p = proxyBox(...proxy, [at[0], at[1] + proxy[1] / 2, at[2]]);
      // Catch the top lip of the chest below the tray as well as the mugs above it.
      if (id === 'tray') p.position.y -= 0.08;
      room.root.add(p);
      this.targets.push({ id, name, accepts, examine: id, proxy: p, root, used: 0, slots: slots.map((s) => new THREE.Vector3(at[0] + s[0], at[1] + s[1], at[2] + s[2])) });
    };
    const tray = new Kit();
    const tin = mat('#7a3a34', { roughness: 0.35, metalness: 0.1 });
    tray.add(box(0.4, 0.008, 0.27, 0.004), tin, { at: [0, 0.006, 0] });
    for (const [w, d, x, z] of [[0.4, 0.012, 0, 0.13], [0.4, 0.012, 0, -0.13], [0.012, 0.27, 0.195, 0], [0.012, 0.27, -0.195, 0]] as const) tray.add(box(w, 0.026, d, 0.004), tin, { at: [x, 0.016, z] });
    add('tray', 'Tray', 'mugs', [0.44, 0.758, 1.76], [0.53, 0.26, 0.45], tray, [[-0.12, 0.01, 0.02], [0, 0.01, -0.04], [0.12, 0.01, 0.03]]);

    const bin = new Kit();
    const plastic = mat('#3a6a8a', { roughness: 0.55, side: THREE.DoubleSide });
    for (const y of [.028, .249, .29]) {
      bin.add(cylinder(.11 + y * .114, .109 + y * .114, .009, 30, true), mat('#74a8ae'), { at: [0, y, 0] });
    }
    bin.add(lathe([[0, 0.004], [0.1, 0.004], [0.108, 0.01], [0.142, BIN_HEIGHT], [0.15, BIN_HEIGHT + 0.005], [0.15, BIN_HEIGHT - 0.012], [0.144, BIN_HEIGHT - 0.012]], 30), plastic);
    add('bin', 'Bin', 'wrappers', BIN_AT, [0.36, 0.44, 0.36], bin, [[-0.03, 0.05, 0.02], [0.04, 0.09, -0.02], [-0.02, 0.13, -0.04], [0.03, 0.17, 0.03], [0, 0.2, 0]]);

    const basket = new Kit();
    const cane = mat('#c09a5e', { roughness: 0.95, side: THREE.DoubleSide });
    const caneDark = mat('#94703c', { roughness: 0.95 });
    basket.add(cylinder(0.245, 0.2, 0.44, 30, true), cane, { at: [0, 0.22, 0] });
    basket.add(cylinder(0.2, 0.2, 0.01, 30), caneDark, { at: [0, 0.008, 0] });
    for (let i = 0; i < 8; i++) basket.add(new THREE.TorusGeometry(0.204 + i * 0.0058, 0.008, 6, 32), i % 2 ? cane : caneDark, { at: [0, 0.03 + i * 0.056, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      basket.add(cylinder(0.006, 0.006, 0.43, 5), caneDark, { at: [Math.cos(a) * 0.226, 0.22, Math.sin(a) * 0.226], rot: [Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1] });
    }
    add('basket', 'Laundry basket', 'laundry', [-2.05, 0, 1.6], [0.54, 0.6, 0.54], basket, [[-0.02, 0.12, 0.02], [0.05, 0.3, -0.03], [-0.04, 0.34, 0.05]]);
    room.colliders.push({ x0: -2.27, x1: -1.83, z0: 1.38, z1: 1.82 }, { x0: 2.0, x1: 2.28, z0: -1.36, z1: -1.08 });
  }

  item(id: string): ItemProp {
    const it = this.items.find((x) => x.id === id);
    if (!it) throw new Error(`no such item: ${id}`);
    return it;
  }

  targetFor(item: ItemProp): Target | undefined {
    return this.targets.find((t) => t.accepts === item.physical);
  }

  /** Everything here the crosshair can land on. */
  hotspots(): Hotspot[] {
    const out: Hotspot[] = [];
    for (const i of this.items) if (i.root.parent === this.room.root && !i.flight) out.push(i);
    for (const t of this.targets) out.push(t);
    for (const t of this.tugs) if (!t.done) out.push(t);
    return out;
  }

  settle(item: ItemProp, target: Target): void {
    const slot = target.slots[target.used++ % target.slots.length]!;
    this.room.root.attach(item.root);
    item.slide = { from: item.root.position.clone(), to: slot, k: 0 };
    item.root.rotation.set(target.id === 'tray' ? 0 : 0.5, target.used * 2.1, target.id === 'tray' ? 0 : 0.4);
    item.root.scale.setScalar(target.id === 'basket' ? 0.8 : target.id === 'bin' ? 0.85 : 1);
    item.proxy.scale.setScalar(0.001);
  }

  throwItem(item: ItemProp, from: THREE.Vector3, velocity: THREE.Vector3): void {
    this.room.root.attach(item.root);
    item.root.scale.setScalar(1);
    item.root.position.copy(from);
    item.flight = { from: from.clone(), velocity: velocity.clone(), t: 0, spin: new THREE.Vector3(4 + velocity.x, 6, 3 - velocity.z) };
  }

  update(dt: number): void {
    let moved = false;
    for (const tug of this.tugs) {
      const want = tug.done ? 1 : 0;
      if (Math.abs(tug.k - want) < 0.001) continue;
      tug.k += (want - tug.k) * (1 - Math.exp(-dt * 6));
      moved = true;
    }
    if (moved) this.applyTugs();
    for (const item of this.items) {
      if (item.flight) this.fly(item, item.flight, dt);
      const s = item.slide;
      if (!s) continue;
      s.k = Math.min(1, s.k + dt * 5);
      item.root.position.lerpVectors(s.from, s.to, s.k * s.k * (3 - 2 * s.k));
      item.root.position.y += Math.sin(s.k * Math.PI) * 0.07;
      if (s.k >= 1) item.slide = null;
    }
  }

  /** Anything in the air, or on its way straight. */
  get busy(): boolean {
    return this.items.some((i) => i.flight || i.slide) || this.tugs.some((t) => Math.abs(t.k - (t.done ? 1 : 0)) > 0.001);
  }

  applyTugs(): void {
    const bed = this.bedTugs;
    if (bed.length) this.room.setBedMess(1 - 0.94 * ((bed[0]!.k + bed[1]!.k) / 2));
    const curtain = this.curtainTugs;
    if (curtain.length) this.room.curtains.set(curtain[0]!.k, curtain[1]!.k);
  }

  /** How much daylight is getting in. */
  get daylight(): number {
    const c = this.curtainTugs;
    return c.length ? (c[0]!.k + c[1]!.k) / 2 : 1;
  }

  private fly(item: ItemProp, f: Flight, dt: number): void {
    const p = item.root.position;
    const beforeY = p.y;
    f.velocity.y -= GRAVITY * dt;
    p.addScaledVector(f.velocity, dt);
    item.root.rotation.x += f.spin.x * dt;
    item.root.rotation.z += f.spin.z * dt;
    const wall = (axis: 'x' | 'z', lo: number, hi: number): void => {
      if (p[axis] > lo && p[axis] < hi) return;
      p[axis] = Math.max(lo, Math.min(hi, p[axis]));
      f.velocity[axis] *= -0.3;
    };
    wall('x', -2.4, 2.4);
    wall('z', -1.9, 1.9);
    const target = this.targetFor(item);
    if (target && target.id !== 'tray') {
      const rim = target.id === 'bin' ? BIN_HEIGHT : 0.44;
      const r = (target.id === 'bin' ? BIN_RADIUS : 0.24) + 0.05;
      const near = Math.hypot(p.x - target.root.position.x, p.z - target.root.position.z) < r;
      if (near && beforeY >= rim && p.y < rim) {
        item.flight = null;
        this.settle(item, target);
        this.onLanded?.(item, target);
        return;
      }
    }
    // Desk, bed and floor all count as "the floor", legally.
    const over = (x0: number, x1: number, z0: number, z1: number): boolean => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;
    const ground = over(0.07, 1.73, -1.97, -1.23) ? DESK_TOP : over(-2.47, -1.42, -1.85, 0.25) ? 0.53 : 0;
    if (p.y <= ground && f.velocity.y < 0) {
      p.y = ground;
      item.root.rotation.set(0, item.root.rotation.y, 0);
      item.flight = null;
      const to = ground ? p : rollOut(p, this.room.colliders);
      if (to !== p) item.slide = { from: p.clone(), to: new THREE.Vector3(to.x, 0, to.z), k: 0 };
      this.onLanded?.(item, null);
    }
  }
}

/** Velocity that lobs something towards a direction with a boy's idea of force. */
export function lob(dir: THREE.Vector3, power = 3.3): THREE.Vector3 {
  return new THREE.Vector3(dir.x * power, dir.y * power + 1.35, dir.z * power);
}

/** Velocity that drops something into the middle of a target. Practice, mostly. */
export function aimAt(from: THREE.Vector3, target: Target): THREE.Vector3 {
  const to = target.root.position;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const time = 0.36 + Math.hypot(dx, dz) * 0.2;
  const rise = to.y + (target.id === 'bin' ? BIN_HEIGHT : 0.44) - from.y;
  return new THREE.Vector3(dx / time, rise / time + (GRAVITY * time) / 2, dz / time);
}
