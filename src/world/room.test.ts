import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildCurtains } from './room';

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
