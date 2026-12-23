/**
 * Blocking. Mum has two marks, the doorway and the desk, and one exit. She
 * walks everywhere, because people do, and the door opens because she
 * opened it.
 */
import * as THREE from 'three';
import type { MumPose } from '../evening';
import type { Collider } from './path';
import { smoother, turn } from './rig';
import type { Mum } from './mum';
import { CRT_AT, DOOR, type RoomWorld } from './room';

const LANDING = new THREE.Vector3(DOOR.x - 0.12, 0, 3.1);
const DOORWAY = new THREE.Vector3(DOOR.x - 0.02, 0, 2.07);
const THRESHOLD = new THREE.Vector3(DOOR.x + 0.02, 0, 1.6);
/** Where the head goes for a proper look at what is on that screen. */
const PEER_HEAD = new THREE.Vector3(0.62, 0, -1.2);
/** Side on, so the glasses can do their work in both directions. */
const PEER_FACING = 2.05;
/** Closer, because the note has to go on the far side of the screen. */
const STICK_HEAD = new THREE.Vector3(0.7, 0, -1.16);
const DESK_SIDE = new THREE.Vector3(0.24, 0, -0.62);
/** If he is up and about, she stops here instead and simply takes it in. */
const MIDDLE = new THREE.Vector3(-0.72, 0, 1.12);
/** Where a hand goes on a mouse. */
const PALM = new THREE.Vector3(0, 0.035, 0.03);
const SEAT = { x: 0.9, z: -0.86 } as const;
const NOWHERE: Collider = { x0: -99, x1: -99, z0: -99, z1: -99 };
const WALK = 1.55;
/** She never quite closes it. She has reasons. */
const AJAR = 0.09;
const DOOR_OPEN = 1.62;

export class Stage {
  /** 0 shut (nearly) .. 1 open. */
  door = 0;
  /** Something moved, so the shadows ought to. */
  dirty = true;
  onStep: (() => void) | null = null;
  onDoor: ((opening: boolean) => void) | null = null;
  /** She is talking to him, rather than about him. */
  addressing = false;
  /** She has reached her mark. */
  arrived = true;

  private leastHall = 0.16;
  private path: THREE.Vector3[] = [];
  private pose: MumPose = 'towel';
  private where: 'door' | 'inside' | 'gone' = 'gone';
  private peering = false;
  private wantDoor = 0;
  private stride = 0;
  private t = 0;
  /** Only when she is in the chair. */
  private swivel: number | null = null;
  private turned = 0;
  private readonly screen = new THREE.Vector3(...CRT_AT);
  private readonly aim = new THREE.Vector3();
  private readonly grip = new THREE.Vector3();
  private readonly body: Collider = { ...NOWHERE };

  constructor(private readonly room: RoomWorld, readonly mum: Mum) {
    mum.root.position.copy(LANDING);
    mum.root.visible = false;
    room.colliders.push(this.body);
    this.applyDoor();
  }

  get onSet(): boolean {
    return this.mum.root.visible;
  }

  /** Mum is wanted. */
  cue(where: 'door' | 'inside' | 'gone', pose: MumPose, mikeStanding: boolean): void {
    const at = this.mum.root.position;
    const wasInside = at.z < 1.9;
    this.where = where;
    this.pose = pose;
    this.arrived = false;
    this.mum.glassesOn = false;
    this.peering = false;
    this.mum.reach = null;
    if (where !== 'gone' && !this.onSet) {
      this.mum.root.visible = true;
      at.copy(LANDING);
      this.mum.root.rotation.y = Math.PI;
      this.mum.pose = 'towel';
      this.mum.snap();
    }
    if (where === 'gone') {
      this.path = wasInside ? [THRESHOLD, DOORWAY, LANDING] : [LANDING];
      if (!this.onSet) this.path = [];
    } else if (where === 'door') {
      this.path = wasInside ? [THRESHOLD, DOORWAY] : [DOORWAY];
      this.mum.pose = pose;
    } else if (mikeStanding && pose !== 'stick') {
      this.pose = 'crossed';
      this.path = [DOORWAY, THRESHOLD, MIDDLE];
    } else {
      this.peering = true;
      this.path = [DOORWAY, THRESHOLD, DESK_SIDE];
    }
    const open = where === 'gone' ? 0 : 1;
    if (open !== this.wantDoor) this.onDoor?.(open === 1);
    this.wantDoor = open;
  }

  /** Put her at the keyboard. Friday, after the Hendersons. */
  seatAtDesk(): void {
    this.mum.root.visible = true;
    this.mum.pose = 'sit';
    this.mum.glassesOn = true;
    this.mum.snap();
    this.path = [];
    this.arrived = true;
    this.where = 'inside';
    this.swivel = this.turned = 0;
    this.mum.hand = 0;
    Object.assign(this.body, NOWHERE);
    this.door = this.wantDoor = 1;
    this.applyDoor();
    this.room.setHall(1.9);
  }

  /** The landing light is on, because somebody is standing under it. */
  fromLanding(): void {
    this.leastHall = 0.9;
    this.applyDoor();
  }

  /** A thumb goes here. Then it is taken away again, like nothing happened. */
  reachFor(at: THREE.Vector3 | null): void {
    this.mum.reach = at;
  }

  /** 0 is the goblins, 1 is her son. */
  swivelTo(k: number): void {
    this.swivel = k;
  }

  private applyDoor(): void {
    this.room.door.rotation.y = AJAR + (DOOR_OPEN - AJAR) * smoother(this.door);
    this.room.setHall(this.leastHall + (1 - this.leastHall) * smoother(this.door));
    this.dirty = true;
  }

  /** Dinner is served; so is the light on the landing. */
  callDown(): void {
    if (this.wantDoor === 0) this.onDoor?.(true);
    this.wantDoor = 1;
  }

  /** `mike` is where his eyes are. */
  update(dt: number, mike: THREE.Vector3): void {
    this.block(dt, mike);
    if (this.onSet) this.mum.update(dt);
  }

  private block(dt: number, mike: THREE.Vector3): void {
    const { mum } = this;
    this.t += dt;
    // The door stays open until she is through it.
    const target = this.wantDoor || (this.where === 'gone' && this.path.length > 1) ? 1 : 0;
    if (this.door !== target) {
      this.door = Math.max(0, Math.min(1, this.door + (target > this.door ? dt / 0.55 : -dt / 0.85)));
      this.applyDoor();
    }
    if (!this.onSet) return;
    this.dirty = true;
    if (this.swivel !== null) {
      // The chair spins. This has finally been necessary.
      this.turned += (this.swivel - this.turned) * (1 - Math.exp(-dt * 2.4));
      mum.root.rotation.y = this.room.chair.rotation.y = this.turned * Math.PI * 0.86;
      mum.root.rotation.y += Math.PI;
      mum.root.position.set(SEAT.x + Math.sin(this.room.chair.rotation.y) * 0.07, 0, SEAT.z - Math.cos(this.room.chair.rotation.y) * -0.03);
      mum.lookAt = this.swivel > 0 ? mike : this.screen;
      // One hand stays on the mouse for as long as possible.
      mum.reach = this.turned < 0.3 && this.swivel === 0 ? this.grip.copy(this.room.mouse.position).add(PALM) : null;
      return;
    }
    const at = mum.root.position;
    let budget = WALK * dt * (this.door < 0.35 && this.where !== 'gone' ? 0.25 : 1);
    let facing: number | null = null;
    while (budget > 0 && this.path[0]) {
      const to = this.path[0];
      const dx = to.x - at.x;
      const dz = to.z - at.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.02) facing = Math.atan2(dx, dz);
      const step = Math.min(d, budget);
      if (d > 1e-6) {
        at.x += (dx / d) * step;
        at.z += (dz / d) * step;
      }
      this.stride += step;
      if (this.stride > 0.52) {
        this.stride = 0;
        this.onStep?.();
      }
      budget -= Math.max(step, 1e-4);
      if (d - step < 1e-3) this.path.shift();
    }
    const walking = this.path.length > 0;
    mum.walking += ((walking ? 1 : 0) - mum.walking) * (1 - Math.exp(-dt * 9));
    if (walking && this.where !== 'door') {
      if (this.where === 'inside') mum.pose = 'hips';
      mum.lookAt = this.where === 'gone' ? null : this.peering ? this.screen : mike;
    }
    if (!walking && !this.arrived) {
      this.arrived = true;
      mum.pose = this.pose;
      if (this.where === 'gone') {
        mum.root.visible = false;
        Object.assign(this.body, NOWHERE);
        return;
      }
    }
    if (!walking) {
      mum.lookAt = mike;
      if (mum.pose === 'phone' && !this.addressing && Math.sin(this.t * 0.53) > -0.3) mum.lookAt = null;
      // Screen, son, screen. Let him fill the silence.
      if (this.peering && !this.addressing && Math.sin(this.t * 1.7) > -0.35) mum.lookAt = this.screen;
      facing = this.peering ? PEER_FACING : Math.atan2(mike.x - at.x, mike.z - at.z);
      if (mum.pose === 'phone') facing += 0.35;
      if (this.peering) {
        mum.glassesOn = true;
        // Ease in until her face is where a face would be, beside the glass.
        const head = mum.head.root.getWorldPosition(this.aim);
        const k = 1 - Math.exp(-dt * 5);
        const mark = this.pose === 'stick' ? STICK_HEAD : PEER_HEAD;
        at.x += (mark.x - head.x) * k;
        at.z += (mark.z - head.z) * k;
      }
    }
    if (facing !== null) mum.root.rotation.y += turn(mum.root.rotation.y, facing) * (1 - Math.exp(-dt * 7));
    // People do not walk through their mothers.
    if (at.z < 2.1) Object.assign(this.body, { x0: at.x - 0.12, x1: at.x + 0.12, z0: at.z - 0.12, z1: at.z + 0.12 });
    else Object.assign(this.body, NOWHERE);
  }
}
