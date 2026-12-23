/**
 * A finger, for people without a mouse. It can do three things: tap, stay
 * where it is, or push the room about. A second finger is ignored, as at
 * the dinner table.
 */
export interface Grip {
  tap(x: number, y: number): void;
  /** Long enough to mean it. The other mouse button, in other words. */
  hold(x: number, y: number): void;
  drag(dx: number, dy: number): void;
  /** Let go, after dragging. */
  drop(): void;
  /** CSS pixels a finger may wander and still be a tap. */
  slop(): number;
}

/** Longer than a tap, shorter than a think. */
export const HOLD_MS = 380;

export class Fingers {
  private id: number | null = null;
  private from = { x: 0, y: 0 };
  private at = { x: 0, y: 0 };
  private phase: 'down' | 'dragging' | 'spent' = 'spent';
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly grip: Grip) {}

  down(id: number, x: number, y: number): void {
    if (this.id !== null) return;
    this.id = id;
    this.from = { x, y };
    this.at = { x, y };
    this.phase = 'down';
    const held = (): void => {
      if (this.phase !== 'down') return;
      this.phase = 'spent';
      this.grip.hold(x, y);
    };
    // Twice round, so that on a slow telephone a finger already lifted gets to say so first.
    this.timer = setTimeout(() => {
      this.timer = setTimeout(held, 20);
    }, HOLD_MS - 20);
  }

  move(id: number, x: number, y: number): void {
    if (id !== this.id || this.phase === 'spent') return;
    if (this.phase === 'down') {
      if (Math.hypot(x - this.from.x, y - this.from.y) <= this.grip.slop()) return;
      clearTimeout(this.timer);
      this.phase = 'dragging';
      // The room does not jump to catch up with him.
      this.at = { x, y };
      return;
    }
    this.grip.drag(x - this.at.x, y - this.at.y);
    this.at = { x, y };
  }

  up(id: number, cancelled = false): void {
    if (id !== this.id) return;
    clearTimeout(this.timer);
    const { phase } = this;
    this.id = null;
    this.phase = 'spent';
    if (phase === 'dragging') this.grip.drop();
    else if (phase === 'down' && !cancelled) this.grip.tap(this.from.x, this.from.y);
  }

  /** Everything off. */
  letGo(): void {
    if (this.id !== null) this.up(this.id, true);
  }
}

/** Real touches on a real piece of glass. Returns the way to stop listening. */
export function listen(to: HTMLElement, fingers: Fingers, touched: () => void): () => void {
  const each = (e: TouchEvent, fn: (t: Touch) => void): void => {
    // Otherwise the browser presses a pretend mouse a moment later.
    e.preventDefault();
    for (const t of e.changedTouches) fn(t);
  };
  const on: Record<string, (e: TouchEvent) => void> = {
    touchstart: (e) => {
      touched();
      each(e, (t) => fingers.down(t.identifier, t.clientX, t.clientY));
    },
    touchmove: (e) => each(e, (t) => fingers.move(t.identifier, t.clientX, t.clientY)),
    touchend: (e) => each(e, (t) => fingers.up(t.identifier)),
    touchcancel: (e) => each(e, (t) => fingers.up(t.identifier, true)),
  };
  for (const [type, fn] of Object.entries(on)) to.addEventListener(type, fn as EventListener, { passive: false });
  return () => {
    fingers.letGo();
    for (const [type, fn] of Object.entries(on)) to.removeEventListener(type, fn as EventListener);
  };
}
