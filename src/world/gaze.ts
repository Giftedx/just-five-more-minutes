/**
 * One mouse, two worlds. While Daniel is in the chair his mouse is a cursor
 * on the glass. Push it off the edge and, after a little resistance, the
 * same movement becomes turning his head; look back at the screen and the
 * cursor is already wherever he is looking. Pure: angles and pixels only.
 */

export interface Angles { yaw: number; pitch: number }
export interface Pixel { x: number; y: number }

/** How the chair sees the glass at this instant. */
export interface GlassView {
  width: number;
  height: number;
  /** Canvas pixels per CSS pixel, so the cursor tracks the hand 1:1. */
  gain: number;
  /** Canvas pixel under a view direction, unclamped; null when facing away. */
  pixelAt(a: Angles): Pixel | null;
  /** View direction towards a canvas pixel. */
  anglesTo(p: Pixel): Angles;
}

/** CSS pixels of shove before the edge of the screen gives way. Reaching for the pack tab is not a shove. */
export const RESISTANCE = 150;
/** Forgotten shove per second. */
const PUSH_DECAY = 170;
/** Radians per CSS pixel; the same as walking around. */
export const LOOK_SENSITIVITY = 0.0021;
const PITCH_LIMIT = 1.25;
/** Necks. */
const YAW_LIMIT = 3.05;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export class Gaze {
  mode: 'cursor' | 'look' = 'cursor';
  cursor: Pixel = { x: 256, y: 150 };
  look: Angles = { yaw: 0, pitch: 0 };
  /** 0..1: how close the edge is to giving way. */
  get strain(): number {
    return this.mode === 'look' ? 1 : clamp(Math.hypot(this.push.x, this.push.y) / RESISTANCE, 0, 1);
  }

  private push: Pixel = { x: 0, y: 0 };

  /** Mouse moved by (dx, dy) CSS pixels. Returns true if the mode changed. `firm`: how many times harder than usual it is to look away. */
  move(dx: number, dy: number, view: GlassView, firm = 1): boolean {
    if (this.mode === 'look') {
      this.turn(-dx * LOOK_SENSITIVITY, -dy * LOOK_SENSITIVITY);
      const hit = view.pixelAt(this.look);
      if (hit && hit.x > 3 && hit.y > 3 && hit.x < view.width - 3 && hit.y < view.height - 3) {
        this.mode = 'cursor';
        this.cursor = hit;
        this.push = { x: 0, y: 0 };
        return true;
      }
      return false;
    }
    const wantX = this.cursor.x + dx * view.gain;
    const wantY = this.cursor.y + dy * view.gain;
    this.cursor = { x: clamp(wantX, 0, view.width - 1), y: clamp(wantY, 0, view.height - 1) };
    const shove = (want: number, got: number, held: number): number => {
      const extra = (want - got) / view.gain;
      if (Math.abs(extra) < 0.01) return Math.abs(want - got) > 0 ? held : 0;
      return Math.sign(extra) === Math.sign(held) || held === 0 ? held + extra : extra;
    };
    this.push = { x: shove(wantX, this.cursor.x, this.push.x), y: shove(wantY, this.cursor.y, this.push.y) };
    if (Math.hypot(this.push.x, this.push.y) <= RESISTANCE * firm) return false;
    this.leave(view.anglesTo(this.cursor));
    return true;
  }

  /** Turn the head, and leave it at that. */
  turn(yaw: number, pitch: number): void {
    this.look.yaw = clamp(this.look.yaw + yaw, -YAW_LIMIT, YAW_LIMIT);
    this.look.pitch = clamp(this.look.pitch + pitch, -PITCH_LIMIT, PITCH_LIMIT);
  }

  /** Turn away from the screen, starting from a direction. */
  leave(from: Angles): void {
    this.mode = 'look';
    this.look = { yaw: from.yaw, pitch: from.pitch };
    this.push = { x: 0, y: 0 };
  }

  /** Eyes back on the goblins. */
  refocus(at?: Pixel): void {
    this.mode = 'cursor';
    if (at) this.cursor = at;
    this.push = { x: 0, y: 0 };
  }

  tick(dt: number): void {
    const length = Math.hypot(this.push.x, this.push.y);
    if (length <= 0) return;
    const k = Math.max(0, length - PUSH_DECAY * dt) / length;
    this.push = { x: this.push.x * k, y: this.push.y * k };
  }
}
