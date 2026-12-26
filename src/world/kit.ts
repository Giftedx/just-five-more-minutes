/** Carpentry: rounded boxes, lathes, and a way to draw them all in few calls. */
import * as THREE from 'three';

export type Vec3 = readonly [number, number, number];

export interface PartOpts {
  at?: Vec3;
  rot?: Vec3;
  scale?: Vec3;
}

export function mat(color: number | string, opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...opts });
}

/**
 * Every rounded box is the same box: five strips a side, the outer two bent
 * round the edge. Only the sizes differ, so work the bending out once.
 */
const TURN = (() => {
  const cube = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5);
  const p = cube.attributes['position'] as THREE.BufferAttribute;
  const count = p.count;
  const sign = new Int8Array(count * 3);
  const normal = new Float32Array(count * 3);
  /** For u and v: which side of the box they measure, how far round the corner, and whether past the middle. */
  const wrap: { axis: 0 | 1 | 2; bend: number; far: boolean; flip: boolean }[] = [];
  // Faces come right, left, top, bottom, front, back.
  const uv = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]] as const;
  const flips = [[false, true], [true, true], [true, false], [true, true], [true, true], [false, true]] as const;
  const n = new THREE.Vector3();
  const flat = new THREE.Vector3();
  const face = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    n.fromBufferAttribute(p, i);
    for (let k = 0; k < 3; k++) sign[i * 3 + k] = Math.sign(p.array[i * 3 + k]!);
    n.set(n.x - sign[i * 3]! * 0.1, n.y - sign[i * 3 + 1]! * 0.1, n.z - sign[i * 3 + 2]! * 0.1).normalize().toArray(normal, i * 3);
    const side = Math.floor((i * 6) / count);
    const across = side >> 1;
    face.set(0, 0, 0).setComponent(across, side % 2 ? -1 : 1);
    for (const k of [0, 1] as const) {
      const axis = uv[side]![k];
      flat.copy(n).setComponent(3 - axis - across, 0).normalize();
      wrap.push({ axis, bend: 1 - flat.angleTo(face) / (Math.PI / 4), far: Math.sign(flat.getComponent(axis)) !== 1, flip: flips[side]![k] });
    }
  }
  return { count, sign, normal, wrap, index: Uint16Array.from(cube.index!.array) };
})();

export function box(w: number, h: number, d: number, r = 0.008): THREE.BufferGeometry {
  const radius = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  if (radius <= 0.0005) return new THREE.BoxGeometry(w, h, d);
  const size = [w, h, d] as const;
  const position = new Float32Array(TURN.count * 3);
  const uv = new Float32Array(TURN.count * 2);
  for (let i = 0; i < position.length; i++) position[i] = (size[(i % 3) as 0 | 1 | 2] / 2 - radius) * TURN.sign[i]! + TURN.normal[i]! * radius;
  const arc = (Math.PI * radius) / 2;
  for (let i = 0; i < uv.length; i++) {
    const { axis, bend, far, flip } = TURN.wrap[i]!;
    const flat = Math.max(size[axis] - 2 * radius, 0);
    const corner = (0.5 * arc) / (arc + flat);
    const at = far ? flat / (arc + flat) + corner * (2 - bend) : bend * corner;
    uv[i] = flip ? 1 - at : at;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(TURN.normal.slice(), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(TURN.index, 1));
  return g;
}

/** Trees grow upwards. So does the grain of anything taller than it is wide. */
export function upright(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const uv = g.attributes['uv']!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  return g;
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

/**
 * Most of this house is one plain colour or another, and changing brush costs
 * more than painting. So everything plain is painted first and drawn once:
 * colour on every corner, and in the fourth number how shiny it is, plus two
 * for every tenth of it that is metal.
 */
function gloss(side: THREE.Side): THREE.MeshStandardMaterial {
  const paint = new THREE.MeshStandardMaterial({ side, roughness: 1, metalness: 1, vertexColors: true });
  paint.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fract( vColor.a * 0.5 ) * 2.0;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = floor( vColor.a * 0.5 ) * 0.1;');
  };
  return paint;
}

const PAINT = new Map([THREE.FrontSide, THREE.DoubleSide].map((side) => [side as THREE.Side, gloss(side)]));

/** The paint for it, if it is only paint: no pattern, no glow, nothing you can see through. */
function plain(m: THREE.Material): THREE.Material | undefined {
  if (!(m instanceof THREE.MeshStandardMaterial) || m.map || m.transparent || m.emissive.getHex()) return undefined;
  return PAINT.get(m.side);
}

function coat(g: THREE.BufferGeometry, { color, roughness, metalness }: THREE.MeshStandardMaterial): void {
  const { count } = g.attributes['position']!;
  const all = new Float32Array(count * 4);
  // Never quite on the line between one metal and the next.
  const finish = Math.round(metalness * 10) * 2 + Math.min(Math.max(roughness, 0.01), 1);
  const rgba = [color.r, color.g, color.b, finish];
  for (let i = 0; i < count; i++) all.set(rgba, i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(all, 4));
}

/** One geometry out of many: position, normal, uv, paint if it is painted, and an index. */
function weld(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertices = 0;
  let corners = 0;
  for (const g of parts) {
    const { count } = g.attributes['position']!;
    vertices += count;
    corners += g.index?.count ?? count;
  }
  const out = new THREE.BufferGeometry();
  const index = vertices > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4]] as const) {
    if (name === 'color' && !parts[0]!.attributes[name]) continue;
    const all = new Float32Array(vertices * size);
    let at = 0;
    for (const g of parts) {
      const from = g.attributes[name];
      if (!from) throw new Error(`a part has no ${name}`);
      all.set(from.array, at);
      at += from.array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  let at = 0;
  let base = 0;
  for (const g of parts) {
    const { count } = g.attributes['position']!;
    const n = g.index?.count ?? count;
    for (let i = 0; i < n; i++) index[at++] = base + (g.index ? g.index.array[i]! : i);
    base += count;
  }
  return out.setIndex(new THREE.BufferAttribute(index, 1));
}

/** Collects parts, then merges everything that can be drawn at once. Parts are used up: never add one twice. */
export class Kit {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(geometry: THREE.BufferGeometry, material: THREE.Material, opts: PartOpts = {}): this {
    if (opts.at || opts.rot || opts.scale) geometry.applyMatrix4(transform(opts));
    const list = this.parts.get(material);
    if (list) list.push(geometry);
    else this.parts.set(material, [geometry]);
    return this;
  }

  /** Take everything out of another kit, to be drawn with this one. */
  join(other: Kit): this {
    for (const [material, parts] of other.parts) for (const g of parts) this.add(g, material);
    other.parts.clear();
    return this;
  }

  build(shadows: { cast?: boolean; receive?: boolean } = {}): THREE.Group {
    const group = new THREE.Group();
    const lots = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const [material, parts] of this.parts) {
      const paint = plain(material);
      if (paint) for (const g of parts) coat(g, material as THREE.MeshStandardMaterial);
      const lot = lots.get(paint ?? material);
      if (lot) lot.push(...parts);
      else lots.set(paint ?? material, [...parts]);
    }
    for (const [material, parts] of lots) {
      const mesh = new THREE.Mesh(weld(parts), material);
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
