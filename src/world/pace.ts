/**
 * How much of the machine to ask for. It is, after all, 2004.
 *
 * Slow frames lower the resolution a notch at a time. If a notch does not
 * help, the pixels were never the problem (a battery saver that caps every
 * page at thirty, say), so they are given back. If things have been fine for
 * a while, try going back up; if that was a mistake, wait longer next time.
 */
export const NOTCHES = [1, 0.85, 0.72, 0.6] as const;

const WINDOW = 45;
/** Slower than this, on average, and something should be done. */
const SLOW = 23;
/** Windows of good behaviour before another try. */
const PATIENCE = 12;

export class Pace {
  notch = 0;
  private time = 0;
  private frames = 0;
  private good = 0;
  /** What it was like before the last step down, if that is still being judged. */
  private before = 0;
  private trying = false;
  private patience = PATIENCE;
  private helpless = 0;

  get scale(): number {
    return NOTCHES[this.notch]!;
  }

  /** Milliseconds since the last frame. True when the scale has changed. */
  frame(ms: number): boolean {
    // A tab that was away is not a slow tab.
    if (ms > 400) return false;
    this.time += ms;
    if (++this.frames < WINDOW) return false;
    const average = this.time / this.frames;
    this.time = this.frames = 0;
    return this.judge(average);
  }

  private judge(average: number): boolean {
    const slow = average > SLOW;
    if (this.before > 0) {
      const helped = !slow || average < this.before * 0.93;
      this.before = 0;
      if (!helped) {
        // A notch for nothing. Do not ask again until it is worse than this.
        this.helpless = average * 1.25;
        return this.move(this.notch - 1);
      }
    }
    if (slow) {
      this.good = 0;
      if (this.trying) {
        this.trying = false;
        this.patience *= 2;
        return this.move(this.notch + 1);
      }
      if (average < this.helpless || this.notch >= NOTCHES.length - 1) return false;
      this.before = average;
      return this.move(this.notch + 1);
    }
    this.good++;
    if (this.good > 2) this.trying = false;
    if (this.good < this.patience || this.notch === 0) return false;
    this.good = 0;
    this.trying = true;
    return this.move(this.notch - 1);
  }

  private move(to: number): boolean {
    const changed = to !== this.notch;
    this.notch = to;
    return changed;
  }
}

/** Sharp enough for the glass, and no sharper than anybody can see. */
export function pixelRatio(width: number, height: number, device: number, scale: number): number {
  const most = Math.sqrt(MOST_PIXELS / Math.max(1, width * height));
  return Math.max(0.5, Math.min(2, Math.max(1, device), Math.max(0.75, most)) * scale);
}

/** Three quarters of a 4K screen. */
const MOST_PIXELS = 6_000_000;
