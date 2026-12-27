import * as THREE from 'three';
import { ball, box, Kit, lathe, mat } from './kit';

/** Cut each corner off an icosahedron. The twenty faces become white
 * hexagons and five cuts meet to form each of the twelve black patches. */
export function football(): Kit {
  const kit = new Kit();
  const white = mat('#f6edd9', { roughness: 0.62 });
  const black = mat('#1c1c25', { roughness: 0.58 });
  const thread = mat('#726b61');
  const shell = new THREE.IcosahedronGeometry(1);
  const p = shell.attributes.position!;
  const cut = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().lerp(b, 1 / 3).normalize();
  const pieces = new Map<THREE.Material, number[]>();
  // The outside edge is shared exactly. Recess it slightly under the padded leather.
  const wedge = (centre: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, leather: THREE.Material) => {
    const v = (t: number, u: number) => centre.clone().lerp(a.clone().lerp(b, t).normalize(), u)
      .setLength(u === 1 ? 0.1088 : 0.11);
    for (let i = 0; i < 4; i++) {
      let left = v(0, 0);
      let right = left;
      for (const u of [0.48, 0.96, 1]) {
        const l = v(i / 4, u), r = v((i + 1) / 4, u);
        const material = u === 1 ? thread : leather;
        const points = pieces.get(material) ?? [];
        points.push(...left.toArray(), ...l.toArray(), ...r.toArray());
        if (right !== left) points.push(...left.toArray(), ...r.toArray(), ...right.toArray());
        pieces.set(material, points);
        left = l;
        right = r;
      }
    }
  };
  for (let i = 0; i < p.count; i += 3) {
    const corners = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(p, i + j));
    const centre = corners.reduce((sum, v) => sum.add(v), new THREE.Vector3()).normalize();
    for (let j = 0; j < 3; j++) {
      const a = corners[j]!, b = corners[(j + 1) % 3]!, c = corners[(j + 2) % 3]!;
      wedge(a, cut(a, b), cut(a, c), black);
      wedge(centre, cut(a, c), cut(a, b), white);
      wedge(centre, cut(a, b), cut(b, a), white);
    }
  }
  shell.dispose();
  const n = new THREE.Vector3();
  for (const [material, points] of pieces) {
    const g = new THREE.BufferGeometry();
    const pos = new THREE.Float32BufferAttribute(points, 3);
    const normal = pos.clone();
    for (let i = 0; i < normal.count; i++) {
      n.fromBufferAttribute(pos, i).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
    g.setAttribute('position', pos);
    g.setAttribute('normal', normal);
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    kit.add(g, material, { at: [2.2, 0.11, 0.62], rot: [0.2, -0.24, 0.35] });
  }
  return kit;
}

/** The cuff hangs behind the radiator, the heel and toe fall forward. */
export function drySocks(rad: Kit): void {
  const cream = mat('#fff1cf');
  const navy = mat('#25385c');
  for (const [z, colour, tilt, length, dir] of [
    [0.15, '#b91f32', -0.14, 1.08, 1],
    [0.46, '#304d9a', 0.1, 0.86, -1],
    [0.70, '#dfd4b8', -0.07, 1, -1],
  ] as const) {
    const wool = mat(colour, { roughness: 1 });
    const trim = colour === '#dfd4b8' ? navy : cream;
    // Bend the flattened rings of wool round the heel and along the foot.
    const rings = [
      [0.001, -0.187, 0.115, 1.28], [0.021, -0.184, 0.106, 1.28],
      [0.027, -0.179, 0.09, 1.28], [0.028, -0.167, 0.054, 1.26],
      [0.032, -0.156, 0.023, 1.07], [0.042, -0.142, 0.007, 0.59],
      [0.038, -0.127, 0, 0.22], [0.035, -0.099, 0, 0],
      [0.038, -0.084, 0.002, -0.06], [0.036, -0.079, 0.002, -0.06],
      [0.037, -0.041, 0, 0], [0.038, 0, 0, 0],
    ] as const;
    const segments = 16;
    const sock = lathe(rings.map(([r, y]) => [r, y]), segments);
    const p = sock.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const [, y, offset, bend] = rings[i % rings.length]!;
      const across = p.getZ(i);
      p.setXYZ(i, p.getX(i) * 0.38, y + dir * across * Math.sin(bend), dir * offset + across * Math.cos(bend));
    }
    sock.computeVertexNormals();
    const rot = [tilt, 0, -0.08] as const;
    rad.add(sock, wool, { at: [2.367, 0.734, z], rot, scale: [1, length, 1] });
    rad.add(box(0.093, 0.028, 0.076, 0.013), wool, { at: [2.405, 0.741, z] });
    rad.add(box(0.017, 0.062, 0.076), wool, { at: [2.442, 0.72, z] });
    for (const dy of [0.023, 0.041]) {
      rad.add(box(0.031, 0.009, 0.076, 0.004), trim, { at: [2.365 - dy * 0.08, 0.734 - dy, z - dy * tilt], rot });
    }
    rad.add(ball(1, 14, 10), trim, {
      at: [2.352, 0.734 - 0.184 * length - dir * 0.106 * tilt, z + dir * 0.106 - 0.184 * length * tilt],
      scale: [0.011, 0.025 * length, 0.019], rot: [tilt + dir * 0.3, 0, 0],
    });
  }
}
