import * as THREE from 'three';

// Both sleeve joints point down in their rest pose. Work in torso space so
// head turns and breathing can move the grip without changing sleeve lengths.
const down = new THREE.Vector3(0, -1, 0);
const along = new THREE.Vector3(), bend = new THREE.Vector3(), upper = new THREE.Vector3();
const fore = new THREE.Vector3(), inverse = new THREE.Quaternion();

export function hold(
  shoulder: THREE.Object3D, elbow: THREE.Object3D, hand: THREE.Object3D,
  target: THREE.Vector3, rotation: THREE.Quaternion, side: number,
): void {
  const a = -elbow.position.y, b = -hand.position.y;
  along.subVectors(target, shoulder.position);
  const length = along.length();
  if (length < 1e-6) return;
  along.divideScalar(length);
  const d = THREE.MathUtils.clamp(length, Math.abs(a - b) + 1e-5, a + b - 1e-5);
  const projection = (a * a + d * d - b * b) / (2 * d);
  // Elbows hang outwards, below the camera and behind the laundry basket.
  bend.set(side * 0.57, -1, 0.12);
  bend.addScaledVector(along, -bend.dot(along)).normalize();
  upper.copy(along).multiplyScalar(projection).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - projection * projection)));
  fore.copy(along).multiplyScalar(d).sub(upper).normalize();
  shoulder.quaternion.setFromUnitVectors(down, upper.normalize());
  inverse.copy(shoulder.quaternion).invert();
  elbow.quaternion.setFromUnitVectors(down, fore).premultiply(inverse);
  inverse.copy(shoulder.quaternion).multiply(elbow.quaternion).invert();
  hand.quaternion.copy(inverse).multiply(rotation);
}
