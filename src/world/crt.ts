/**
 * The monitor. Mudwick is a texture on a piece of curved glass, and this is
 * the glass. It has to look like a television from the door and like a crisp
 * 2D game from the chair, with no moment in between where it becomes either.
 */
import * as THREE from 'three';
import { box, cylinder, Kit, lathe, mat } from './kit';
import { plate } from './textures';
import { SCREEN_H, SCREEN_W } from '../mmo/client/screens';

export const GLASS_W = 0.38;
export const GLASS_H = 0.285;
/** How far the middle of the glass sticks out, in metres. */
const BULGE = 0.011;

const bulge = (u: number, v: number): number => {
  const x = u * 2 - 1;
  const y = v * 2 - 1;
  return BULGE * (1 - (x * x * 0.55 + y * y * 0.45));
};

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vView;
  varying vec3 vNormalV;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = mv.xyz;
    vNormalV = normalMatrix * normal;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uSize;
  uniform float uTime;
  uniform float uPower;
  uniform sampler2D uMirror;
  uniform float uSilver;
  uniform sampler2D uCompany;
  uniform float uGhost;
  varying vec2 vUv;
  varying vec3 vView;
  varying vec3 vNormalV;

  // Crisp pixels with one-pixel soft edges at any distance. Close up this is
  // nearest-neighbour without the shimmer; far away it falls through to mips.
  vec3 picture(vec2 uv) {
    vec2 px = uv * uSize;
    vec2 dx = dFdx(px);
    vec2 dy = dFdy(px);
    vec2 w = max(sqrt(dx * dx + dy * dy), vec2(1e-4));
    vec2 seam = floor(px + 0.5);
    vec2 sharp = seam + clamp((px - seam) / w, -0.5, 0.5);
    float blend = smoothstep(0.7, 1.1, max(w.x, w.y));
    vec2 at = mix(sharp, px, blend) / uSize;
    return textureGrad(uMap, at, dx / uSize, dy / uSize).rgb;
  }

  void main() {
    vec2 c = vUv * 2.0 - 1.0;
    // Tube corners.
    vec2 q = abs(c) - vec2(0.955, 0.94);
    float corner = length(max(q, 0.0) * vec2(1.0, 0.9));
    float aa = fwidth(corner) + 0.004;
    float face = 1.0 - smoothstep(0.047 - aa, 0.047, corner);

    // Switching off: the picture folds to a line, then to a dot.
    float open = smoothstep(0.0, 0.62, uPower);
    vec2 folded = vec2(c.x / max(0.02, mix(0.02, 1.0, min(1.0, uPower * 3.0))), c.y / max(0.004, open));
    float inside = step(abs(folded.x), 1.0) * step(abs(folded.y), 1.0) * step(0.001, uPower);
    vec2 uv = folded * 0.5 + 0.5;

    vec3 col = picture(uv);
    float density = fwidth(vUv.y) * uSize.y;

    // Phosphor bloom: the neighbours leak a little light.
    vec3 glow = textureLod(uMap, uv, 3.4).rgb;
    col = col * 1.02 + glow * glow * 0.16;

    // Scanlines and faint phosphor triads, only when there are enough real pixels to draw them with.
    float close = 1.0 - smoothstep(0.32, 0.62, density);
    float lines = 0.5 + 0.5 * cos(uv.y * uSize.y * 6.2831853);
    col *= 1.0 - close * 0.13 * (1.0 - lines);
    col *= 1.0 + close * 0.032 * cos(uv.x * uSize.x * 6.2831853 + vec3(0.0, 2.094, 4.189));
    // From across the room you can see it refreshing.
    float roll = fract(uv.y * 0.9 + uTime * 0.31);
    col *= 1.0 + 0.035 * smoothstep(0.35, 0.7, density) * smoothstep(0.86, 1.0, roll);

    col += vec3(1.0, 1.1, 1.0) * (1.0 - open) * uPower * 2.0;
    col *= inside * step(0.001, uPower);
    col *= 1.0 - dot(c, c) * 0.072;

    vec2 back = vec2(-c.x, c.y) * (0.9 + 0.1 * dot(c, c)) * 0.5 + 0.5;
    // Somebody behind him, seen the way you see anybody in a lit window.
    if (uGhost > 0.002) {
      vec4 company = texture2D(uCompany, back) * uGhost;
      col = col * (1.0 - company.a) + company.rgb;
    }

    // The glass itself. It has been watching the room this whole time.
    vec3 n = normalize(vNormalV);
    float graze = 1.0 - max(0.0, dot(n, -normalize(vView)));
    graze *= graze * graze;
    vec3 room = min(texture2D(uMirror, back, 0.5).rgb, vec3(3.0));
    // Over a bright picture only the bright things survive: a lit doorway,
    // a face in it. Over nothing at all, everything does.
    room = mix(room, room * room * 1.8, uPower);
    vec3 glass = room * (uSilver + 0.3 * graze);
    vec3 off = vec3(0.012, 0.015, 0.014);

    // The lip shades the very edge. A thin highlight catches on the curved tube.
    float rim = min(1.0 - abs(c.x), 0.75 * (1.0 - abs(c.y)));
    vec3 outc = off + col + glass;
    outc *= 0.62 + 0.38 * smoothstep(0.0, 0.032, rim);
    outc += vec3(0.065, 0.08, 0.1) * (1.0 - smoothstep(0.0, 0.006 + aa, abs(rim - 0.008))) * max(0.0, c.y);
    outc *= face;
    // Alpha 0 marks "already the right colour": the film grade leaves it be.
    gl_FragColor = vec4(outc, 1.0 - face);
  }
`;

export interface Crt {
  root: THREE.Group;
  glass: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  light: THREE.PointLight;
  /** Local-space point on the glass for a canvas pixel. */
  pointAt(x: number, y: number, out: THREE.Vector3): THREE.Vector3;
  /** Canvas pixel where a world ray meets the glass, unclamped; null if it runs away. */
  pixelAt(ray: THREE.Ray): { x: number; y: number } | null;
  setPower(p: number): void;
  /** What the glass reflects. */
  setMirror(room: THREE.Texture, company: THREE.Texture): void;
  /** How much of the reflection makes it past the picture, 0..1. */
  setSilver(room: number, company: number): void;
  /** Whatever is on the screen is also, faintly, on the wallpaper. */
  shine(dt: number): void;
  tick(timeS: number): void;
  texture: THREE.CanvasTexture;
}

export function buildCrt(canvas: HTMLCanvasElement): Crt {
  const root = new THREE.Group();
  const shell = mat('#dbd3c1', { roughness: 0.47 });
  const shellDark = mat('#a99f88', { roughness: 0.7 });
  const bezel = mat('#55524d', { roughness: 0.48 });
  const black = mat('#15140f', { roughness: 0.5 });
  const kit = new Kit();
  const outW = GLASS_W + 0.075;
  const outH = GLASS_H + 0.088;
  const cy = -0.012;
  // A frame of four bars, so that the glass sits in a real hole.
  const bar = 0.04;
  kit.add(box(outW, bar + 0.006, 0.07, 0.012), shell, { at: [0, cy + outH / 2 - bar / 2 + 0.008, -0.028] });
  kit.add(box(outW, bar + 0.022, 0.07, 0.012), shell, { at: [0, cy - outH / 2 + bar / 2 - 0.002, -0.028] });
  kit.add(box(bar, outH, 0.07, 0.012), shell, { at: [-outW / 2 + bar / 2, cy, -0.028] });
  kit.add(box(bar, outH, 0.07, 0.012), shell, { at: [outW / 2 - bar / 2, cy, -0.028] });
  // Inner bezel, sloping in towards the glass.
  kit.add(box(0.407, 0.313, 0.02), black, { at: [0, 0, -0.023] });
  for (const [w, h, x, y, rx, ry] of [
    [GLASS_W + 0.012, 0.014, 0, GLASS_H / 2 + 0.004, 0.75, 0], [GLASS_W + 0.012, 0.014, 0, -GLASS_H / 2 - 0.004, -0.75, 0],
    [0.014, GLASS_H + 0.012, -GLASS_W / 2 - 0.004, 0, 0, 0.75], [0.014, GLASS_H + 0.012, GLASS_W / 2 + 0.004, 0, 0, -0.75],
  ] as const) kit.add(box(w, h, 0.006, 0.001), bezel, { at: [x, y, -0.004], rot: [rx, ry, 0] });
  // The back end, where they kept the 1990s.
  kit.add(box(outW - 0.03, outH - 0.03, 0.12, 0.02), shell, { at: [0, cy, -0.12] });
  kit.add(box(outW - 0.12, outH - 0.09, 0.2, 0.035), shellDark, { at: [0, cy + 0.01, -0.25] });
  // The vent slots sit flush on the two different heights of the casing.
  for (let i = 0; i < 7; i++) {
    for (const x of [-0.066, 0.066]) kit.add(box(0.11, 0.002, 0.006, 0), bezel, { at: [x, 0.1395, -0.193 - i * 0.018] });
    for (const side of [-1, 1]) {
      kit.add(box(0.002, 0.145, 0.006, 0), bezel, { at: [side * 0.2125, 0.045, -0.084 - i * 0.012] });
      kit.add(box(0.018, 0.0025, 0.002, 0), bezel, { at: [side * 0.207, -0.114 + i * 0.008, 0.007] });
    }
  }
  // The swivel stays level under the leaning tube. Its rubber sole rests on the desk.
  const foot = { at: [0, -0.28, -0.12], rot: [0.045, 0, 0] } as const;
  kit.add(cylinder(0.082, 0.092, 0.075), shellDark, { at: [0, -0.22, -0.12] });
  kit.add(cylinder(0.148, 0.148, 0.005).translate(0, 0.0025, 0), bezel, foot);
  kit.add(lathe([[0.148, 0.005], [0.15, 0.008], [0.149, 0.017], [0.142, 0.023], [0.1, 0.028], [0.08, 0.04], [0, 0.04]], 40), shell, foot);
  kit.add(box(0.14, 0.024, 0.004, 0.002), bezel, { at: [0.112, -0.18, 0.006] });
  for (let i = 0; i < 4; i++) kit.add(box(0.017, 0.009, 0.006, 0.002), shellDark, { at: [0.059 + i * 0.022, -0.18, 0.009] });
  kit.add(cylinder(0.009, 0.009, 0.006), shell, { at: [0.148, -0.18, 0.009], rot: [Math.PI / 2, 0, 0] });
  ['#ae3d35', '#d38632', '#e6bb43', '#389594', '#375885'].forEach((c, i) =>
    kit.add(box(0.006, 0.012, 0.002, 0), mat(c), { at: [-0.18 + i * 0.006, -0.18, 0.0075], rot: [0, 0, -0.24] }));
  root.add(kit.build());

  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.014), mat('#ffffff', { map: plate('VISIONMASTER 17', '#494741', '#ffefd4', 256, 32, 2), roughness: 0.6 }));
  badge.position.set(-0.09, -0.18, 0.0085);
  root.add(badge);
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.0032, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.6, 0.6) }));
  led.position.set(0.168, -0.18, 0.0086);
  root.add(led);

  const geometry = new THREE.PlaneGeometry(GLASS_W, GLASS_H, 40, 30);
  const pos = geometry.attributes['position'] as THREE.BufferAttribute;
  const uv = geometry.attributes['uv'] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, bulge(uv.getX(i), uv.getY(i)) - 0.006);
  geometry.computeVertexNormals();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uMap: { value: texture },
      uSize: { value: new THREE.Vector2(SCREEN_W, SCREEN_H) },
      uTime: { value: 0 },
      uPower: { value: 1 },
      uMirror: { value: null },
      uSilver: { value: 0 },
      uCompany: { value: null },
      uGhost: { value: 0 },
    },
    toneMapped: false,
  });
  const glass = new THREE.Mesh(geometry, material);
  root.add(glass);

  const light = new THREE.PointLight('#b8c8b0', 0.34, 3.4, 1.4);
  light.position.set(0, 0.03, 0.34);
  root.add(light);

  // The whole evening, averaged into a few pixels.
  const swatch = document.createElement('canvas');
  swatch.width = 8;
  swatch.height = 6;
  const dab = swatch.getContext('2d', { willReadFrequently: true })!;
  let power = 1;
  const glow = new THREE.Color();
  let level = 0;
  let shone = 0;
  let glowAge = Infinity;
  let first = true;

  // From the chair this is nearly all there is, so it goes down first and the
  // card can skip everything behind it.
  root.traverse((o) => {
    o.renderOrder = -1;
  });

  const inverse = new THREE.Matrix4();
  const local = new THREE.Ray();
  return {
    root, glass, light, texture,
    pointAt(x, y, out) {
      const u = x / SCREEN_W;
      const v = 1 - y / SCREEN_H;
      return out.set((u - 0.5) * GLASS_W, (v - 0.5) * GLASS_H, bulge(u, v) - 0.006);
    },
    pixelAt(ray) {
      inverse.copy(glass.matrixWorld).invert();
      local.copy(ray).applyMatrix4(inverse);
      if (local.direction.z >= -1e-4) return null;
      // Two rounds of refinement land on the bulge to well under a pixel.
      let z = 0;
      let u = 0.5;
      let v = 0.5;
      for (let i = 0; i < 4; i++) {
        const t = (z - local.origin.z) / local.direction.z;
        if (t < 0) return null;
        u = (local.origin.x + local.direction.x * t) / GLASS_W + 0.5;
        v = (local.origin.y + local.direction.y * t) / GLASS_H + 0.5;
        z = bulge(Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, v))) - 0.006;
      }
      return { x: u * SCREEN_W, y: (1 - v) * SCREEN_H };
    },
    setMirror(room, company) {
      material.uniforms['uMirror']!.value = room;
      material.uniforms['uCompany']!.value = company;
    },
    setSilver(room, company) {
      material.uniforms['uSilver']!.value = room;
      material.uniforms['uGhost']!.value = company;
    },
    shine(dt) {
      // Reading a picture back off the graphics card makes everybody wait, so
      // look twice in three seconds and drift towards what was seen.
      glowAge += dt;
      if (glowAge > 0.65 && power === 1) {
        glowAge = 0;
        dab.drawImage(canvas, 0, 0, 8, 6);
        const { data } = dab.getImageData(0, 0, 8, 6);
        const sum = [0, 0, 0];
        for (let i = 0; i < data.length; i++) if (i % 4 < 3) sum[i % 4]! += data[i]! / 48 / 255;
        const [r = 0, g = 0, b = 0] = sum;
        const top = Math.max(r, g, b, 0.02);
        glow.setRGB(0.26 + (0.64 * r) / top, 0.32 + (0.68 * g) / top, 0.56 + (0.54 * b) / top, THREE.SRGBColorSpace);
        level = 0.22 + 1.15 * top * top;
      }
      const k = first ? 1 : 1 - Math.exp(-dt * 7);
      first = false;
      light.color.lerp(glow, k);
      shone += (level - shone) * k;
      if (power === 1) light.intensity = shone;
    },
    setPower(p) {
      power = p;
      if (p < 1) light.intensity = Math.min(light.intensity, p * 0.4);
      material.uniforms['uPower']!.value = p;
      (led.material as THREE.MeshBasicMaterial).color.setRGB(p > 0.5 ? 0.3 : 2.4, p > 0.5 ? 2.6 : 1.1, p > 0.5 ? 0.6 : 0.1);
    },
    tick(timeS) {
      material.uniforms['uTime']!.value = timeS;
    },
  };
}
