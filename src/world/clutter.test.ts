import { expect, it } from 'vitest';
import * as THREE from 'three';
import { nightSpec } from '../director/nights';
import { Clutter } from './clutter';
import { buildCurtains } from './room';

function targets() {
  const root = new THREE.Group();
  const curtains = buildCurtains(root, 0.4, new THREE.MeshStandardMaterial());
  const clutter = new Clutter({ root, colliders: [], curtains, setBedMess() {} }, nightSpec(1), true);
  root.updateMatrixWorld(true);
  return clutter;
}

it('covers the centre fold and both visible halves of the Tuesday duvet', () => {
  const bed = targets().tugs.filter(t => t.physical === 'bed');
  expect(bed).toHaveLength(2);
  for (const z of [-1.1, -0.7, -0.51, -0.49, -0.42, -0.08]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(-1.88, 1.6, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects(bed.map(t => t.proxy))[0];
    expect(hit?.object?.uuid).toBe(bed[z < -0.5 ? 0 : 1]!.proxy.uuid);
  }
});

it('recognises the front lip below the tray without selecting the lower drawers', () => {
  const tray = targets().targets.find(t => t.id === 'tray')!;
  const bounds = new THREE.Box3().setFromObject(tray.proxy);
  expect(bounds.containsPoint(new THREE.Vector3(0.44, 0.72, 1.56))).toBe(true);
  expect(bounds.containsPoint(new THREE.Vector3(0.44, 0.38, 1.56))).toBe(false);
});
