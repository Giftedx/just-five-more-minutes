import * as THREE from 'three';
import { expect, it } from 'vitest';
import { hold } from './grip';

function arm(side: number) {
  const shoulder = new THREE.Group(), elbow = new THREE.Group(), hand = new THREE.Group();
  shoulder.position.set(side * 0.146, 0.432, 0);
  elbow.position.y = -0.245;
  hand.position.y = -0.225;
  shoulder.add(elbow);
  elbow.add(hand);
  return { shoulder, elbow, hand };
}

it.each([-1, 1])('keeps hand %i on a turning prop as the grip changes', side => {
  const { shoulder, elbow, hand } = arm(side);
  for (const target of [new THREE.Vector3(side * 0.065, 0.65, 0.158), new THREE.Vector3(side * 0.25, 0.16, 0.25)]) {
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, side * 0.6, target.y));
    hold(shoulder, elbow, hand, target, rotation, side);
    expect(hand.getWorldPosition(new THREE.Vector3()).distanceTo(target)).toBeLessThan(1e-6);
    expect(hand.getWorldQuaternion(new THREE.Quaternion()).angleTo(rotation)).toBeLessThan(1e-6);
    expect(side * elbow.getWorldPosition(new THREE.Vector3()).x).toBeGreaterThan(0);
  }
});

it('limits the reach to the sleeve length for a distant target', () => {
  const { shoulder, elbow, hand } = arm(1);
  const target = shoulder.position.clone().add(new THREE.Vector3(0, 0, 1));
  hold(shoulder, elbow, hand, target, new THREE.Quaternion(), 1);
  expect(hand.getWorldPosition(new THREE.Vector3()).distanceTo(shoulder.position)).toBeCloseTo(0.47, 4);
});
