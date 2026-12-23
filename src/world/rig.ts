/**
 * Mike's head. It is always exactly one camera in exactly one room:
 * walking, sitting down, leaning in and looking round are all the same
 * continuous motion, and any of them can be interrupted halfway.
 */
import * as THREE from 'three';
import type { Crt } from './crt';
import { GLASS_H, GLASS_W } from './crt';
import { Gaze, LOOK_SENSITIVITY, type Angles, type GlassView, type Pixel } from './gaze';
import { pushOut, type Collider, type Spot } from './path';
import { SCREEN_H, SCREEN_W } from '../mmo/client/screens';

export const EYE_STANDING = 1.5;
const WALK_SPEED = 2.5;
const SIT_SECONDS = 1.15;
const FOV_STAND = 68;
const FOV_BACK = 58;
const FOV_LOW = 37;
const FOV_LEAN = 40;
/** Where his eyes are when he remembers his posture. */
const SAT_BACK = new THREE.Vector3(0.9, 1.17, -0.72);
/** Where he ends up standing after getting out of the chair. */
export const STAND_SPOT = { x: 0.3, z: -0.52 };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const smoother = (t: number): number => {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** Shortest signed turn from a to b. */
export const turn = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Eye-to-glass distance at which the screen fills the view, whatever the window. */
export function leanDistance(aspect: number, fovDeg: number, fillHeight: number, fillWidth = 0.985): number {
  const needed = Math.max(GLASS_H / fillHeight, GLASS_W / fillWidth / aspect);
  return needed / 2 / Math.tan((fovDeg * Math.PI) / 360);
}

export function anglesOf(from: THREE.Vector3, to: THREE.Vector3): Angles {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

export class Rig {
  readonly camera: THREE.PerspectiveCamera;
  readonly gaze = new Gaze();
  readonly stand = { x: 0, z: 0, yaw: 0, pitch: 0 };
  /** Where he is headed: the chair, or his feet. */
  seated = false;
  /** 0 standing .. 1 in the chair. Linear; eased when posed. */
  sit = 0;
  /** 0 sat back .. 1 nose on the glass. */
  lean = 1;
  /** Seconds to get into or out of the chair. */
  sitSeconds = SIT_SECONDS;
  /** How close he dares get to the glass with company. */
  leanLimit = 1;
  /** 0 on his feet .. 1 on his knees, next to somebody's chair. */
  kneel = 0;
  /** 0..1, set by the game: tunnel vision. */
  immersion = 0;
  /** How much harder than usual it is to look away by accident. */
  firm = 1;
  /** CSS pixels to leave clear on either side of the glass, for thumbs. */
  margin = 0;
  readonly keys = new Set<string>();
  /** Places to walk to, in order. Any key he presses himself comes first. */
  way: Spot[] = [];
  onStep: (() => void) | null = null;
  /** 0..1 kick of the head when he throws something. */
  private bobPhase = 0;
  private bobAmount = 0;
  /** 0 for anybody who would rather the floor kept still. */
  bounce = 1;
  /** Rooted to the spot. He can look, but not wander off. */
  still = false;
  private vx = 0;
  private vz = 0;
  private offset: Angles = { yaw: 0, pitch: 0 };
  glancing = false;
  private readonly eye = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly ray = new THREE.Ray();
  private readonly glassCentre = new THREE.Vector3();
  private readonly glassNormal = new THREE.Vector3();

  constructor(aspect: number, private readonly crt: Crt, private readonly colliders: () => readonly Collider[]) {
    this.camera = new THREE.PerspectiveCamera(FOV_STAND, aspect, 0.02, 60);
    this.camera.rotation.order = 'YXZ';
  }

  get engaged(): number {
    return smoother(this.sit) * smoother(this.lean);
  }

  /** The cursor belongs to the glass (as opposed to his neck). */
  get onScreen(): boolean {
    return this.seated && this.gaze.mode === 'cursor';
  }

  /** Any motion still settling. */
  get moving(): boolean {
    return (this.seated ? this.sit < 1 : this.sit > 0) || Math.abs(this.offset.yaw) + Math.abs(this.offset.pitch) > 0.002;
  }

  // ----- decisions -----------------------------------------------------------

  sitDown(): void {
    if (this.seated) return;
    this.retarget(() => {
      // The crosshair was pointing somewhere; that is where the cursor starts.
      const hit = this.sit === 0 ? this.pixelFrom(this.display()) : null;
      const inGlass = hit !== null && hit.x > 0 && hit.y > 0 && hit.x < SCREEN_W && hit.y < SCREEN_H;
      this.gaze.refocus(inGlass ? hit : this.sit === 0 ? { x: SCREEN_W / 2, y: SCREEN_H * 0.4 } : undefined);
      this.seated = true;
      this.lean = Math.max(this.lean, 0);
    });
    this.keys.clear();
    this.way = [];
  }

  standUp(): void {
    if (!this.seated) return;
    this.retarget(() => {
      if (this.sit >= 1) {
        this.stand.x = STAND_SPOT.x;
        this.stand.z = STAND_SPOT.z;
      }
      const from = this.tmp.set(this.stand.x, EYE_STANDING, this.stand.z).clone();
      const facing = this.gaze.mode === 'look' ? { ...this.gaze.look } : anglesOf(from, this.worldPoint(this.gaze.cursor));
      this.stand.yaw = facing.yaw;
      this.stand.pitch = facing.pitch;
      this.seated = false;
      this.glancing = false;
    });
  }

  /** Hold to look at the door. Let go and you were never looking. */
  glance(on: boolean, at: THREE.Vector3): void {
    if (!this.seated || on === this.glancing) return;
    this.glancing = on;
    this.retarget(() => {
      if (on) this.gaze.leave(anglesOf(SAT_BACK, at));
      else this.gaze.refocus();
    });
  }

  /** Point the head at something, smoothly. */
  lookAt(at: THREE.Vector3): void {
    this.retarget(() => {
      if (this.seated) {
        this.gaze.leave(anglesOf(SAT_BACK, at));
      } else {
        const a = anglesOf(this.tmp.set(this.stand.x, EYE_STANDING, this.stand.z), at);
        this.stand.yaw = a.yaw;
        this.stand.pitch = a.pitch;
      }
    });
  }

  refocus(): void {
    if (this.gaze.mode === 'look') this.retarget(() => this.gaze.refocus());
  }

  look(dx: number, dy: number): void {
    if (!this.seated) {
      this.stand.yaw -= dx * LOOK_SENSITIVITY;
      this.stand.pitch = Math.max(-1.45, Math.min(1.45, this.stand.pitch - dy * LOOK_SENSITIVITY));
      return;
    }
    if (this.glancing) {
      this.gaze.look.yaw -= dx * LOOK_SENSITIVITY;
      this.gaze.look.pitch = Math.max(-1.2, Math.min(1.2, this.gaze.look.pitch - dy * LOOK_SENSITIVITY));
      return;
    }
    // On the way down he is looking for the chair, not the edge of the screen.
    const before = this.display();
    if (this.gaze.move(dx, dy, this.glassView(), this.sit < 1 ? Infinity : this.firm)) this.absorb(before);
  }

  /** A finger on the room, pushing it. The wallpaper goes where the finger goes. */
  drag(dx: number, dy: number): void {
    const k = (this.camera.fov * Math.PI) / 180 / window.innerHeight * 1.25;
    if (!this.seated) {
      this.look((-dx * k) / LOOK_SENSITIVITY, (-dy * k) / LOOK_SENSITIVITY);
      return;
    }
    if (this.sit < 1 || this.glancing) return;
    if (this.gaze.mode === 'cursor') this.retarget(() => this.gaze.leave(anglesOf(this.camera.position, this.glassCentre)));
    this.gaze.turn(dx * k, dy * k);
  }

  /** And letting go of it. If that was the screen he ended up on, it was the screen he wanted. */
  drop(): void {
    if (!this.seated || this.glancing || this.gaze.mode !== 'look') return;
    const hit = this.pixelFrom(this.gaze.look);
    if (hit && hit.x > 0 && hit.y > 0 && hit.x < SCREEN_W && hit.y < SCREEN_H) this.refocus();
  }

  /** What is under a point on the window, -1..1 each way, on the glass. Null if that is not glass. */
  under(at: { x: number; y: number }): Pixel | null {
    this.tmp.set(at.x, at.y, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    this.ray.origin.copy(this.camera.position);
    this.ray.direction.copy(this.tmp);
    return this.crt.pixelAt(this.ray);
  }

  // ----- geometry ------------------------------------------------------------

  worldPoint(p: Pixel): THREE.Vector3 {
    return this.crt.glass.localToWorld(this.crt.pointAt(p.x, p.y, new THREE.Vector3()));
  }

  private pixelFrom(a: Angles, eye: THREE.Vector3 = this.camera.position): Pixel | null {
    this.ray.origin.copy(eye);
    this.ray.direction.set(-Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), -Math.cos(a.yaw) * Math.cos(a.pitch));
    return this.crt.pixelAt(this.ray);
  }

  private glassView(): GlassView {
    const eye = this.camera.position;
    const d = Math.max(0.1, eye.distanceTo(this.glassCentre));
    const cssPerMetre = window.innerHeight / (2 * d * Math.tan((this.camera.fov * Math.PI) / 360));
    return {
      width: SCREEN_W, height: SCREEN_H,
      gain: SCREEN_H / Math.max(120, GLASS_H * cssPerMetre),
      pixelAt: (a) => this.pixelFrom(a),
      anglesTo: (p) => anglesOf(eye, this.worldPoint(p)),
    };
  }

  private seatEye(): THREE.Vector3 {
    this.crt.glass.getWorldPosition(this.glassCentre);
    this.glassNormal.set(0, 0, 1).transformDirection(this.crt.glass.matrixWorld);
    const fill = 0.925 + this.immersion * 0.045;
    const d = leanDistance(this.camera.aspect, FOV_LEAN, fill, Math.min(0.985, 1 - (2 * this.margin) / window.innerWidth));
    const close = this.tmp.copy(this.glassCentre).addScaledVector(this.glassNormal, d + 0.004);
    return new THREE.Vector3().lerpVectors(SAT_BACK, close, smoother(this.lean));
  }

  /** The direction he means to look, before any smoothing. */
  private display(): Angles {
    const k = smoother(this.sit);
    const seat = this.gaze.mode === 'look' ? this.gaze.look : anglesOf(this.seatEye(), this.glassCentre);
    return {
      yaw: this.stand.yaw + turn(this.stand.yaw, seat.yaw) * k + this.offset.yaw,
      pitch: this.stand.pitch + (seat.pitch - this.stand.pitch) * k + this.offset.pitch,
    };
  }

  /** Change your mind without moving your head: the difference decays away. */
  private retarget(change: () => void): void {
    const before = this.display();
    change();
    this.absorb(before);
  }

  private absorb(before: Angles): void {
    const after = this.display();
    this.offset.yaw += turn(after.yaw, before.yaw);
    this.offset.pitch += before.pitch - after.pitch;
  }

  // ----- time ----------------------------------------------------------------

  update(dt: number): void {
    this.sit = clamp01(this.sit + ((this.seated ? 1 : -1) * dt) / this.sitSeconds);
    this.gaze.tick(dt);
    const decay = Math.exp(-dt * (this.glancing ? 9 : 11));
    this.offset.yaw *= decay;
    this.offset.pitch *= decay;

    // Lean in to play; sit back in proportion to how far he has looked away.
    let want = 1;
    if (this.seated && this.gaze.mode === 'look') {
      const home = anglesOf(this.camera.position, this.glassCentre);
      const away = Math.hypot(turn(home.yaw, this.gaze.look.yaw), this.gaze.look.pitch - home.pitch);
      want = 1 - clamp01((away - 0.2) / 0.55);
    }
    want = Math.min(want, this.leanLimit);
    this.lean += (want - this.lean) * (1 - Math.exp(-dt * 7));

    if (!this.seated && this.sit < 0.55 && !this.still) this.walk(dt);
    else this.vx = this.vz = 0;

    const k = smoother(this.sit);
    const seat = this.seatEye();
    const step = this.bobAmount * this.bounce;
    const bob = Math.sin(this.bobPhase * 2) * 0.014 * step;
    const sway = Math.sin(this.bobPhase) * 0.008 * step;
    this.eye.set(this.stand.x + Math.cos(this.stand.yaw) * sway, EYE_STANDING - this.kneel * 0.42 + bob, this.stand.z - Math.sin(this.stand.yaw) * sway);
    const p = this.camera.position.lerpVectors(this.eye, seat, k);
    // Bodies drop into chairs before they lean forward.
    const arc = Math.sin(k * Math.PI);
    p.y -= arc * 0.05;
    p.z += arc * 0.13;
    const a = this.display();
    this.camera.rotation.set(a.pitch - arc * 0.02, a.yaw, 0);
    const seatFov = FOV_BACK + (FOV_LEAN - FOV_BACK) * smoother(this.lean);
    const fov = FOV_STAND + (FOV_LOW - FOV_STAND) * this.kneel;
    this.camera.fov = fov + (seatFov - fov) * k;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private walk(dt: number): void {
    const has = (...codes: string[]): number => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    let fx = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft');
    let fz = has('KeyS', 'ArrowDown') - has('KeyW', 'ArrowUp');
    const length = Math.hypot(fx, fz);
    if (length > 1) {
      fx /= length;
      fz /= length;
    }
    const sin = Math.sin(this.stand.yaw);
    const cos = Math.cos(this.stand.yaw);
    const speed = WALK_SPEED * (this.keys.has('ShiftLeft') ? 1.35 : 1);
    let wx = (fx * cos + fz * sin) * speed;
    let wz = (fz * cos - fx * sin) * speed;
    if (length > 0) this.way = [];
    const to = this.way[0];
    if (to) {
      const dx = to.x - this.stand.x;
      const dz = to.z - this.stand.z;
      const d = Math.hypot(dx, dz);
      // Round the corners, but stop on the spot.
      if (d < (this.way.length > 1 ? 0.12 : 0.03)) this.way.shift();
      const pace = Math.min(speed, this.way.length > 1 ? speed : 0.25 + d * 7) / Math.max(d, 1e-4);
      wx = dx * pace;
      wz = dz * pace;
    }
    const grip = 1 - Math.exp(-dt * 13);
    this.vx += (wx - this.vx) * grip;
    this.vz += (wz - this.vz) * grip;
    const next = pushOut(this.stand.x + this.vx * dt, this.stand.z + this.vz * dt, this.colliders());
    const travelled = Math.hypot(next.x - this.stand.x, next.z - this.stand.z);
    this.stand.x = next.x;
    this.stand.z = next.z;
    const before = Math.floor(this.bobPhase / Math.PI);
    this.bobPhase += travelled * 4.6;
    if (Math.floor(this.bobPhase / Math.PI) !== before && travelled > 0.002) this.onStep?.();
    this.bobAmount += ((dt > 0 && travelled / dt > 0.4 ? 1 : 0) - this.bobAmount) * (1 - Math.exp(-dt * 8));
  }
}
