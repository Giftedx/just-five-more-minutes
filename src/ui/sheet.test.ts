import { describe, expect, it } from 'vitest';
import { matrixTo, type Quad } from './sheet';

/** What a browser does with a matrix3d and a point on a flat piece of paper. */
const put = (m: number[], x: number, y: number): { x: number; y: number } => {
  const w = m[3]! * x + m[7]! * y + m[15]!;
  return { x: (m[0]! * x + m[4]! * y + m[12]!) / w, y: (m[1]! * x + m[5]! * y + m[13]!) / w };
};

describe('matrixTo', () => {
  const corners = (w: number, h: number): [number, number][] => [[0, 0], [w, 0], [w, h], [0, h]];

  it('lands every corner where it was told, seen square on or from across the room', () => {
    const quads: Quad[] = [
      [{ x: 140, y: 480 }, { x: 860, y: 480 }, { x: 860, y: 696 }, { x: 140, y: 696 }],
      [{ x: 512, y: 301 }, { x: 640, y: 288 }, { x: 644, y: 330 }, { x: 510, y: 351 }],
    ];
    for (const quad of quads) {
      const m = matrixTo(360, 108, quad);
      corners(360, 108).forEach(([x, y], i) => {
        const at = put(m, x, y);
        expect(at.x).toBeCloseTo(quad[i]!.x, 6);
        expect(at.y).toBeCloseTo(quad[i]!.y, 6);
      });
    }
  });

  it('is a plain scale when there is nothing to be clever about', () => {
    const m = matrixTo(360, 72, [{ x: 10, y: 20 }, { x: 730, y: 20 }, { x: 730, y: 164 }, { x: 10, y: 164 }]);
    [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 10, 20, 0, 1].forEach((v, i) => expect(m[i]).toBeCloseTo(v, 9));
  });
});
