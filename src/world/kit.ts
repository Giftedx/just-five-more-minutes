/** Carpentry: rounded boxes, lathes, and a way to draw them all in few calls. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Vec3 = readonly [number, number, number];

export interface PartOpts {
  at?: Vec3;
  rot?: Vec3;
  scale?: Vec3;
}

export function mat(color: number | string, opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...opts });
}

export function box(w: number, h: number, d: number, r = 0.008): THREE.BufferGeometry {
  const radius = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  return radius > 0.0005 ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
}

export const cylinder = (top: number, bottom: number, h: number, seg = 20, open = false): THREE.BufferGeometry =>
  new THREE.CylinderGeometry(top, bottom, h, seg, 1, open);

export const ball = (r: number, w = 20, h = 14): THREE.BufferGeometry => new THREE.SphereGeometry(r, w, h);

export const capsule = (r: number, len: number): THREE.BufferGeometry => new THREE.CapsuleGeometry(r, len, 6, 14);

export function lathe(profile: readonly (readonly [number, number])[], seg = 28): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}

export function tube(points: readonly Vec3[], r: number, seg = 24): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), seg, r, 7);
}

const transform = (o: PartOpts): THREE.Matrix4 => new THREE.Matrix4().compose(
  new THREE.Vector3(...(o.at ?? [0, 0, 0])),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))),
  new THREE.Vector3(...(o.scale ?? [1, 1, 1])),
);

/** Collects parts, then merges everything that shares a material. */
export class Kit {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(geometry: THREE.BufferGeometry, material: THREE.Material, opts: PartOpts = {}): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g.applyMatrix4(transform(opts));
    const list = this.parts.get(material);
    if (list) list.push(g);
    else this.parts.set(material, [g]);
    geometry.dispose();
    return this;
  }

  build(shadows: { cast?: boolean; receive?: boolean } = {}): THREE.Group {
    const group = new THREE.Group();
    for (const [material, geometries] of this.parts) {
      const merged = geometries.length === 1 ? geometries[0]! : mergeGeometries(geometries);
      if (!merged) throw new Error('kit parts would not merge');
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = (shadows.cast ?? true) && !material.transparent;
      mesh.receiveShadow = shadows.receive ?? true;
      group.add(mesh);
    }
    return group;
  }
}

export function disposeTree(root: THREE.Object3D): void {
  const textures = new Set<THREE.Texture>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.InstancedMesh)) return;
    (o.geometry as THREE.BufferGeometry).dispose();
    for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.Material[]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
      m.dispose();
    }
  });
  for (const t of textures) t.dispose();
}
