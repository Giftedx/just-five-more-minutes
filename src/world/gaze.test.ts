import { describe, expect, it } from 'vitest';
import { Gaze, RESISTANCE, type GlassView } from './gaze';

/** A flat screen, one unit away, that is a thousand pixels to the radian. */
const view: GlassView = {
  width: 512, height: 384, gain: 1,
  pixelAt: ({ yaw, pitch }) => ({ x: 256 - yaw * 1000, y: 192 - pitch * 1000 }),
  anglesTo: ({ x, y }) => ({ yaw: (256 - x) / 1000, pitch: (192 - y) / 1000 }),
};

describe('one mouse, two worlds', () => {
  it('stops at the edge of the screen before it lets him look away', () => {
    const gaze = new Gaze();
    gaze.refocus({ x: 500, y: 100 });
    expect(gaze.move(11 + RESISTANCE * 0.9, 0, view)).toBe(false);
    expect(gaze.cursor.x).toBe(511);
    expect(gaze.move(RESISTANCE * 0.2, 0, view)).toBe(true);
    expect(gaze.mode).toBe('look');
  });

  it('forgets a shove that nobody followed up', () => {
    const gaze = new Gaze();
    gaze.refocus({ x: 511, y: 100 });
    gaze.move(RESISTANCE * 0.8, 0, view);
    gaze.tick(2);
    expect(gaze.strain).toBe(0);
    expect(gaze.move(RESISTANCE * 0.8, 0, view)).toBe(false);
  });

  it('cannot be got rid of at all while he is sitting down', () => {
    const gaze = new Gaze();
    for (let i = 0; i < 50; i++) gaze.move(-240, -240, view, Infinity);
    expect(gaze.mode).toBe('cursor');
    expect(gaze.cursor).toEqual({ x: 0, y: 0 });
  });

  it('has the cursor waiting wherever he looks back', () => {
    const gaze = new Gaze();
    gaze.leave({ yaw: 0.4, pitch: 0 });
    expect(gaze.move(20, 0, view)).toBe(false);
    for (let i = 0; i < 40 && gaze.mode === 'look'; i++) gaze.move(20, 0, view);
    expect(gaze.mode).toBe('cursor');
    expect(gaze.cursor.x).toBeGreaterThan(3);
    expect(gaze.cursor.x).toBeLessThan(60);
  });

  it('turns under a finger without falling back into the screen halfway', () => {
    const gaze = new Gaze();
    gaze.leave({ yaw: 0.05, pitch: 0 });
    gaze.turn(0.01, 0.01);
    expect(gaze.mode).toBe('look');
    gaze.turn(99, 99);
    expect(gaze.look.yaw).toBeLessThan(Math.PI);
  });
});
