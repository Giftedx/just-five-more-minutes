import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { paperHat } from './keepsakes';
import { football } from './kitbag';
import { buildCurtains, ROOM } from './room';
import { buildOutside, WEEK_WEATHER } from './weather';

describe('Thursday curtains', () => {
  it('offers a tug across both panels, including the seam over the middle of the window', () => {
    const root = new THREE.Group();
    const curtains = buildCurtains(root, 0.4, new THREE.MeshStandardMaterial());
    const left = curtains.target(0);
    const right = curtains.target(1);
    root.add(left, right);
    root.updateMatrixWorld(true);
    const aim = (z: number) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.55, z), new THREE.Vector3(1, 0, 0));
      return ray.intersectObjects([left, right], false)[0]?.object;
    };
    expect(aim(0.39)).toBe(left);
    expect(aim(0.4)).toBeDefined();
    expect(aim(0.41)).toBe(right);
    expect(aim(1.23)).toBeUndefined();
  });

  it('covers the glass at the start and gathers on the rail after each tug', () => {
    const room = new THREE.Group();
    const centre = 0.4;
    const fabric = new THREE.MeshStandardMaterial();
    const curtains = buildCurtains(room, centre, fabric);
    const edges = (left: number, right: number) => {
      curtains.set(left, right);
      room.updateMatrixWorld(true);
      const ranges: number[][] = [];
      room.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || o.material !== fabric) return;
        const p = o.geometry.attributes.position;
        const zs = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).z);
        ranges.push([Math.min(...zs), Math.max(...zs)].map((z) => Math.round((z - centre) * 100)));
      });
      return ranges;
    };
    expect(edges(0, 0)).toEqual([[-80, 1], [-1, 80]]);
    expect(edges(1, 0)).toEqual([[-80, -58], [-1, 80]]);
    expect(edges(1, 1)).toEqual([[-80, -58], [58, 80]]);
  });
});

describe('football panels', () => {
  it('keeps the leather and seams within a round shell resting on the carpet', () => {
    const ball = football().build();
    const centre = new THREE.Vector3(2.2, 0.11, 0.62);
    const vertex = new THREE.Vector3();
    const skin = new THREE.Box3().setFromObject(ball);
    expect(skin.min.y).toBeCloseTo(0, 2);
    expect(skin.max.y).toBeCloseTo(0.22, 2);
    ball.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      const p = part.geometry.attributes.position;
      let min = Infinity, max = 0;
      for (let i = 0; i < p.count; i++) {
        const r = vertex.fromBufferAttribute(p, i).distanceTo(centre);
        min = Math.min(min, r);
        max = Math.max(max, r);
      }
      expect(min).toBeGreaterThan(0.108);
      expect(max).toBeLessThan(0.11001);
    });
  });
});

it('keeps the blue cracker hat open with six pointed folds', () => {
  const hat = paperHat();
  const material = hat.material as THREE.MeshStandardMaterial;
  expect(material.color.b).toBeGreaterThan(material.color.r + material.color.g);
  expect(material.metalness).toBe(0);
  expect(material.side).toBe(THREE.DoubleSide);
  const { position } = hat.geometry.attributes;
  const tips = new Set<string>();
  for (let i = 0; i < position!.count; i++) {
    const x = position!.getX(i), z = position!.getZ(i);
    expect(Math.hypot(x, z)).toBeGreaterThan(0.09);
    if (position!.getY(i) > 0.05) tips.add([x, z].map(n => Math.round(n * 1000)).join());
  }
  expect(tips.size).toBe(6);
});

describe('outside sky dome', () => {
  it('covers every steep viewing ray through the bedroom window without clipping into the room', () => {
    const { sky } = buildOutside(WEEK_WEATHER[0]!, { w: 1.34, h: 1.12 });
    sky.position.set(ROOM.x + 0.06, (0.98 + 2.1) / 2, 0.4);
    sky.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(sky);
    expect(bounds.min.x).toBeGreaterThanOrEqual(ROOM.x + 0.05);
    const vantages: [number, number, number][] = [
      [1.85, 1.5, 0.95], [1.85, 1.5, -0.15], [2.25, 1.5, 1.05], [2.25, 1.5, -0.25], [-0.62, 1.5, 1.42],
    ];
    const corners: [number, number, number][] = [
      [ROOM.x, 0.98, -0.27], [ROOM.x, 2.1, -0.27], [ROOM.x, 0.98, 1.07], [ROOM.x, 2.1, 1.07],
    ];
    for (const from of vantages) {
      const origin = new THREE.Vector3(...from);
      for (const to of corners) {
        const dir = new THREE.Vector3(...to).sub(origin).normalize();
        const hits = new THREE.Raycaster(origin, dir).intersectObject(sky, false);
        expect(hits.length).toBeGreaterThan(0);
      }
    }
  });
});
