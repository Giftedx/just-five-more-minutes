import { describe, expect, it } from 'vitest';
import { NOTCHES, Pace, pixelRatio } from './pace';

/** Runs `seconds` of frames on a machine whose frame time depends on the scale. */
const run = (pace: Pace, seconds: number, cost: (scale: number) => number): number => {
  let changes = 0;
  for (let t = 0; t < seconds * 1000;) {
    const ms = cost(pace.scale);
    t += ms;
    if (pace.frame(ms)) changes++;
  }
  return changes;
};

describe('Pace', () => {
  it('leaves a quick machine alone', () => {
    const pace = new Pace();
    expect(run(pace, 300, () => 16.7)).toBe(0);
    expect(pace.scale).toBe(1);
  });

  it('settles where the frames are quick enough, and stays there', () => {
    const pace = new Pace();
    // Thirty milliseconds of pixels at full size.
    const cost = (s: number): number => Math.max(16.7, 4 + 30 * s * s);
    run(pace, 60, cost);
    const settled = pace.notch;
    expect(settled).toBeGreaterThan(0);
    expect(cost(pace.scale)).toBeLessThan(23);
    // It may look up now and then to see whether things have improved.
    expect(run(pace, 240, cost)).toBeLessThanOrEqual(8);
    expect(Math.abs(pace.notch - settled)).toBeLessThanOrEqual(1);
  });

  it('gives the pixels back when they were not the problem', () => {
    const pace = new Pace();
    // A battery saver: thirty frames a second whatever anybody does.
    const changes = run(pace, 300, () => 33.3);
    expect(pace.scale).toBe(1);
    expect(changes).toBeLessThanOrEqual(2);
  });

  it('comes back up after a bad patch', () => {
    const pace = new Pace();
    run(pace, 20, (s) => 60 * s * s);
    expect(pace.notch).toBeGreaterThan(0);
    run(pace, 180, () => 16.7);
    expect(pace.scale).toBe(1);
  });

  it('goes no lower than the last notch, and ignores a tab that was away', () => {
    const pace = new Pace();
    run(pace, 60, (s) => 200 * s * s);
    expect(pace.scale).toBe(NOTCHES.at(-1));
    const fresh = new Pace();
    for (let i = 0; i < 500; i++) fresh.frame(1000);
    expect(fresh.notch).toBe(0);
  });
});

describe('pixelRatio', () => {
  it('follows the screen until the screen is silly', () => {
    expect(pixelRatio(1280, 720, 1, 1)).toBe(1);
    expect(pixelRatio(1280, 720, 3, 1)).toBe(2);
    const laptop = pixelRatio(1728, 1117, 2, 1);
    expect(laptop).toBeGreaterThan(1.7);
    expect(laptop).toBeLessThan(2);
    expect(pixelRatio(3840, 2160, 1, 1)).toBeLessThan(1);
    expect(pixelRatio(3840, 2160, 1, 1)).toBeGreaterThan(0.8);
  });
});
