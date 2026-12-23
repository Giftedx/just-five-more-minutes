import { describe, expect, it } from 'vitest';
import { FLOOR, pushOut, rollOut, wayTo, type Collider, type Spot } from './path';

const bed: Collider = { x0: -2.49, x1: -1.43, z0: -1.86, z1: 0.3 };
const chair: Collider = { x0: 0.69, x1: 1.11, z0: -1.06, z1: -0.64 };
const desk: Collider = { x0: 0.06, x1: 1.74, z0: -1.98, z1: -1.26 };
const room = [bed, chair, desk];

const gap = (p: Spot, c: Collider): number => Math.hypot(p.x - Math.max(c.x0, Math.min(c.x1, p.x)), p.z - Math.max(c.z0, Math.min(c.z1, p.z)));

describe('walking about', () => {
  it('stays in the bedroom, whichever wall he leans on', () => {
    for (let a = 0; a < 6.3; a += 0.21) {
      let p = { x: 0, z: 0.8 };
      for (let i = 0; i < 400; i++) p = pushOut(p.x + Math.sin(a) * 0.04, p.z + Math.cos(a) * 0.04, room);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(FLOOR.x - 0.2 + 1e-9);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(FLOOR.z - 0.2 + 1e-9);
    }
  });

  it('goes straight there if there is nothing in the way', () => {
    expect(wayTo({ x: 0, z: 1 }, { x: 1.5, z: 1 }, 0.1, room)).toHaveLength(1);
    expect(wayTo({ x: 0, z: 1 }, { x: 0.2, z: 1 }, 0.5, room)).toEqual([]);
  });

  it('goes round the furniture, and gets within reach', () => {
    const from = { x: 0.3, z: -0.9 };
    const to = { x: 1.9, z: -0.9 };
    const way = wayTo(from, to, 0.3, room)!;
    expect(way.length).toBeGreaterThan(1);
    let last: Spot = from;
    for (const p of way) {
      for (let k = 0; k <= 1; k += 0.02) for (const c of room) expect(gap({ x: last.x + (p.x - last.x) * k, z: last.z + (p.z - last.z) * k }, c)).toBeGreaterThan(0.2);
      last = p;
    }
    expect(Math.hypot(last.x - to.x, last.z - to.z)).toBeLessThanOrEqual(0.3);
  });

  it('cannot reach that', () => {
    expect(wayTo({ x: 0, z: 1 }, { x: -2, z: -1 }, 0.1, room)).toBeNull();
    expect(wayTo({ x: 0, z: 1 }, { x: 9, z: 9 }, 0.5, room)).toBeNull();
  });

  it('loses nothing under the furniture, or down behind it', () => {
    const basket: Collider = { x0: -2.27, x1: -1.83, z0: 1.38, z1: 1.82 };
    const all = [...room, basket];
    for (const p of [{ x: 0.9, z: -0.85 }, { x: -2.05, z: 1.6 }, { x: -2.4, z: 1.9 }, { x: 1.7, z: -1.3 }]) {
      const q = rollOut(p, all);
      for (const c of all) expect(gap(q, c)).toBeGreaterThan(0.2);
      expect(wayTo({ x: 0, z: 1 }, q, 0.1, all)).not.toBeNull();
    }
    const open = { x: 0.1, z: 0.6 };
    expect(rollOut(open, all)).toBe(open);
  });

  it('can start from somewhere he should not be', () => {
    expect(wayTo({ x: 0.9, z: -0.85 }, { x: 0, z: 1 }, 0.2, room)).not.toBeNull();
  });
});
