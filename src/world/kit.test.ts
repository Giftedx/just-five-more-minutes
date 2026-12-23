import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { describe, expect, it } from 'vitest';
import { ball, box, Kit, mat } from './kit';

describe('box', () => {
  it.each([[1, 1, 1, 0.1], [0.42, 0.62, 0.62, 0.006], [0.27, 0.026, 0.045, 0.01], [2, 0.02, 0.3, 0.5]] as const)('is the same box three would have made: %d x %d x %d', (w, h, d, r) => {
    const ours = box(w, h, d, r).toNonIndexed();
    const theirs = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
    for (const name of ['position', 'normal', 'uv']) {
      const a = ours.attributes[name]!.array;
      const b = theirs.attributes[name]!.array;
      expect(a.length).toBe(b.length);
      let worst = 0;
      for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i]! - b[i]!));
      expect(worst, name).toBeLessThan(1e-4);
    }
  });
});

describe('Kit', () => {
  it('makes one mesh for each pattern, with every corner still attached', () => {
    const wood = mat('#aa7744', { map: new THREE.Texture() });
    const brass = mat('#ccaa44', { map: new THREE.Texture() });
    const desk = new Kit().add(box(1, 1, 1), wood).add(ball(0.1), brass, { at: [3, 0, 0] });
    const all = new Kit().add(box(1, 1, 1), wood, { at: [0, 5, 0] }).join(desk);
    const meshes = all.build().children as THREE.Mesh[];
    expect(meshes.map((m) => m.material)).toEqual([wood, brass]);
    const [boxes, knob] = meshes.map((m) => m.geometry);
    expect(boxes!.index!.count).toBe(2 * 900);
    expect(Math.max(...boxes!.index!.array)).toBe(boxes!.attributes['position']!.count - 1);
    boxes!.computeBoundingBox();
    expect(boxes!.boundingBox!.max.y).toBeCloseTo(5.5);
    knob!.computeBoundingBox();
    expect(knob!.boundingBox!.min.x).toBeCloseTo(2.9);
    expect(desk.build().children).toHaveLength(0);
  });

  it('paints anything plain, and draws it in one go', () => {
    const red = mat('#ff0000', { roughness: 0.4 });
    const brass = mat('#ffffff', { roughness: 0.35, metalness: 0.7 });
    const cloth = mat('#00ff00', { side: THREE.DoubleSide });
    const glow = mat('#0000ff', { emissive: '#ffffff' });
    const glass = mat('#0000ff', { transparent: true });
    const meshes = new Kit().add(ball(1), red).add(ball(1), brass).add(ball(1), cloth).add(ball(1), glow).add(ball(1), glass).build().children as THREE.Mesh[];
    expect(meshes).toHaveLength(4);
    expect(meshes.slice(2).map((m) => m.material)).toEqual([glow, glass]);
    const { color, position } = meshes[0]!.geometry.attributes;
    expect(color!.count).toBe(position!.count);
    expect([...color!.array.slice(0, 3)]).toEqual([1, 0, 0]);
    expect(color!.getW(0)).toBeCloseTo(0.4);
    expect(color!.getW(color!.count - 1)).toBeCloseTo(14.35);
    expect((meshes[1]!.material as THREE.Material).side).toBe(THREE.DoubleSide);
  });
});
