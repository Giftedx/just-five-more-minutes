/**
 * Faces, and the hair round them. Both of them are built on the same head,
 * because he has her eyes, and one day somebody will point it out.
 */
import * as THREE from 'three';
import type { MumMood } from '../dialogue/conversation';
import { hash, makeCanvas } from '../mmo/client/art';
import { ball, Kit, mat, type Vec3 } from './kit';
import { toTexture } from './textures';

export type Mood = MumMood;

interface FaceState { brow: number; angle: number; smile: number; lid: number }
const MOODS: Readonly<Record<Mood, FaceState>> = {
  warm: { brow: 0.3, angle: -0.12, smile: 0.8, lid: 1 },
  dry: { brow: 0.12, angle: 0, smile: 0.26, lid: 0.8 },
  stern: { brow: -0.2, angle: 0.34, smile: -0.32, lid: 0.86 },
  amused: { brow: 0.5, angle: -0.16, smile: 1, lid: 0.84 },
  shocked: { brow: 1, angle: -0.25, smile: -0.1, lid: 1.18 },
};

/** How much of the world the face is painted across. */
const FACE_W = 0.25;
const FACE_H = 0.32;

export interface HeadStyle { skin: string; blush: string; lips: string; brow: string; iris: string; lashes: boolean; freckles: boolean }

export class Head {
  readonly root = new THREE.Group();
  mood: Mood = 'warm';
  /** 0..1, driven by the voice. */
  mouth = 0;
  lookX = 0;
  lookY = 0;
  private readonly state: FaceState = { ...MOODS.warm };
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  /** Some screens are very interesting. */
  staring = false;
  private blinkAt = 2;
  private time = 0;
  private painted = '';

  constructor(private readonly style: HeadStyle, size: Vec3) {
    const [canvas, ctx] = makeCanvas(400, 512);
    this.ctx = ctx;
    this.texture = toTexture(canvas);
    const geo = new THREE.SphereGeometry(1, 40, 30);
    const p = geo.attributes['position'] as THREE.BufferAttribute;
    const uv = geo.attributes['uv'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const down = -p.getY(i);
      let x = p.getX(i) * size[0];
      const y = p.getY(i) * size[1];
      let z = p.getZ(i) * size[2];
      // Cheeks, and then a chin, rather than an egg.
      if (down > 0) x *= 1 + Math.sin(Math.min(1, down * 1.5) * Math.PI) * 0.035 - down * down * 0.12;
      if (down > 0.45 && z > 0) z += (down - 0.45) * 0.012;
      p.setXYZ(i, x, y, z);
      uv.setXY(i, x / FACE_W + 0.5, z < -0.01 ? 0.02 : y / FACE_H + 0.5);
    }
    geo.computeVertexNormals();
    const skull = new THREE.Mesh(geo, mat('#ffffff', { map: this.texture, roughness: 0.86 }));
    skull.castShadow = skull.receiveShadow = true;
    this.root.add(skull);
    const extras = new Kit();
    extras.add(ball(0.0125, 16, 12), mat(new THREE.Color(style.skin).lerp(new THREE.Color(style.blush), 0.16).getHex(), { roughness: 0.8 }), { at: [0, -0.021, size[2] * 0.972], scale: [1.08, 0.92, 0.95] });
    for (const s of [-1, 1]) extras.add(ball(0.022, 12, 8), mat(style.skin, { roughness: 0.8 }), { at: [s * size[0] * 0.985, -0.012, -0.005], scale: [0.45, 1.2, 0.8] });
    const built = extras.build();
    // A nose that casts a shadow is a nose with something to hide.
    built.traverse((o) => { o.castShadow = o.receiveShadow = false; });
    this.root.add(built);
    this.paint();
  }

  update(dt: number): void {
    this.time += dt;
    const want = MOODS[this.mood];
    const k = 1 - Math.exp(-dt * 9);
    for (const key of ['brow', 'angle', 'smile', 'lid'] as const) this.state[key] += (want[key] - this.state[key]) * k;
    if (this.staring) this.blinkAt = this.time + 0.4;
    if (this.time > this.blinkAt + 0.14) this.blinkAt = this.time + 1.6 + ((this.time * 7.31) % 1) * 3.4;
    this.paint();
  }

  private paint(): void {
    const { ctx, style, state } = this;
    const blink = this.time > this.blinkAt ? 0.06 : 1;
    const open = Math.max(0.05, state.lid * blink);
    const key = [state.brow, state.angle, state.smile, open, this.mouth, this.lookX, this.lookY].map((v) => Math.round(v * 24)).join();
    if (key === this.painted) return;
    this.painted = key;
    const cx = 200;
    ctx.fillStyle = style.skin;
    ctx.fillRect(0, 0, 400, 512);
    const glow = (x: number, y: number, r: number, color: string, k: number): void => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const a = (v: number): string => Math.round(v * 255).toString(16).padStart(2, '0');
      g.addColorStop(0, color + a(k));
      g.addColorStop(0.5, color + a(k * 0.6));
      g.addColorStop(1, `${color}00`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const line = (color: string, width: number, draw: () => void): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      draw();
      ctx.stroke();
    };
    ctx.lineCap = ctx.lineJoin = 'round';
    const lift = Math.max(0, state.smile) * 6;
    for (const s of [-1, 1]) glow(cx + s * 88, 306 - lift, 56, style.blush, 0.3);
    glow(cx, 304, 26, style.blush, 0.2);
    if (style.freckles) {
      ctx.fillStyle = 'rgba(150,84,48,0.42)';
      for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        ctx.arc(cx + Math.sin(i * 12.9) * 92, 292 + Math.cos(i * 7.3) * 20, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const dark = '#40241a';
    for (const s of [-1, 1]) {
      const ex = cx + s * 57;
      const ey = 250;
      const h = 24 * Math.min(1.25, open);
      // A lid, so that it has somewhere to come down from.
      glow(ex, ey - 20, 36, style.blush, 0.22);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, ey, 28, h, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#fdfaf4';
      ctx.fill();
      ctx.clip();
      const ix = ex + this.lookX * 11 - s * 1.5;
      const iy = ey + this.lookY * 8;
      const disc = (x: number, y: number, r: number, color: string): void => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      disc(ix, iy, 18, '#2c2a22');
      disc(ix, iy, 16, style.iris);
      ctx.save();
      ctx.globalAlpha = 0.35;
      disc(ix, iy + 6, 10, '#ffffff');
      ctx.restore();
      disc(ix, iy, 9, '#140c08');
      disc(ix + 6, iy - 6, 4.6, '#ffffff');
      disc(ix - 5, iy + 6, 2.2, '#ffffffb0');
      ctx.fillStyle = 'rgba(60,30,20,0.2)';
      ctx.fillRect(ex - 30, ey - h, 60, 6);
      ctx.restore();
      line(dark, style.lashes ? 5.5 : 4.5, () => ctx.ellipse(ex, ey, 29, h, 0, Math.PI * 1.03, Math.PI * 1.97));
      line('rgba(120,64,44,0.35)', 2.4, () => ctx.ellipse(ex, ey, 28, h, 0, Math.PI * 0.2, Math.PI * 0.8));
      if (style.lashes) {
        for (const [x, y, dx, dy] of [[22, -13, 11, -8], [27, -6, 12, -3]] as const) {
          line(dark, 3.6, () => {
            ctx.moveTo(ex + s * x, ey + y * open);
            ctx.lineTo(ex + s * (x + dx), ey + y * open + dy);
          });
        }
        // Earned.
        for (const d of [3, 9]) {
          line('rgba(150,84,62,0.3)', 2.2, () => {
            ctx.moveTo(ex + s * 39, ey + d - 2);
            ctx.lineTo(ex + s * 48, ey + d * 1.8);
          });
        }
      }
      const by = 206 - state.brow * 15;
      ctx.fillStyle = style.brow;
      ctx.beginPath();
      ctx.moveTo(ex - s * 25, by + state.angle * 19 - 1);
      ctx.quadraticCurveTo(ex + s * 6, by - 15 - state.angle * 4, ex + s * 33, by + 7 - state.angle * 9);
      ctx.quadraticCurveTo(ex + s * 6, by - 4 - state.angle * 4, ex - s * 25, by + state.angle * 19 + 7);
      ctx.fill();
      line(style.brow, 3, () => {
        ctx.moveTo(ex - s * 25, by + state.angle * 19 + 1);
        ctx.lineTo(ex - s * 25, by + state.angle * 19 + 5);
      });
    }

    const my = 352;
    const w = 40 + Math.max(0, state.smile) * 12 - this.mouth * 6;
    const curve = state.smile * 19;
    const corner = my - curve * 0.55;
    const talking = this.mouth > 0.08;
    const top = my + curve * (talking ? 0.25 : 0.9) - (talking ? 5 : 0);
    const foot = my + curve + 36 * this.mouth;
    glow(cx, my + 34, 30, style.blush, 0.16);
    if (talking) {
      ctx.fillStyle = '#6a201e';
      ctx.beginPath();
      ctx.moveTo(cx - w, corner);
      ctx.quadraticCurveTo(cx, top, cx + w, corner);
      ctx.quadraticCurveTo(cx, foot, cx - w, corner);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#fbf6ee';
      ctx.fillRect(cx - w * 0.7, corner, w * 1.4, (top - corner) / 2 + 7);
      ctx.fillStyle = '#d0685e';
      ctx.beginPath();
      ctx.ellipse(cx, (top + foot) / 2 + 12, w * 0.5, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Lips, top and bottom, thicker in the middle, like anybody's.
    const lip = (from: number, to: number): void => {
      ctx.fillStyle = style.lips;
      ctx.beginPath();
      ctx.moveTo(cx - w, corner);
      ctx.quadraticCurveTo(cx, from, cx + w, corner);
      ctx.quadraticCurveTo(cx, to, cx - w, corner);
      ctx.fill();
      line(style.lips, 3.2, () => {
        ctx.moveTo(cx - w, corner);
        ctx.quadraticCurveTo(cx, from, cx + w, corner);
      });
    };
    lip(top, top - 9);
    lip(talking ? foot : top, (talking ? foot : top) + 15);
    if (!talking) {
      line('#7a3430', 2.6, () => {
        ctx.moveTo(cx - w - 1, corner);
        ctx.quadraticCurveTo(cx, top, cx + w + 1, corner);
      });
    }
    if (state.smile > 0.3) {
      for (const s of [-1, 1]) line('rgba(168,92,72,0.34)', 3, () => ctx.arc(cx + s * (w + 7), corner, 11, s > 0 ? -0.9 : Math.PI - 0.9, s > 0 ? 0.9 : Math.PI + 0.9));
    }
    this.texture.needsUpdate = true;
  }
}

/** Combed. Or, in his case, present. */
function strands(base: string, light: string, dark: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 150; i++) {
    ctx.globalAlpha = 0.12 + hash(i, 1, 31) * 0.3;
    ctx.fillStyle = hash(i, 2, 31) > 0.52 ? light : dark;
    ctx.fillRect(Math.floor(hash(i, 3, 31) * 256), 0, 1 + Math.floor(hash(i, 4, 31) * 3), 128);
  }
  // Where the light lands on anybody's hair.
  ctx.globalAlpha = 1;
  const shine = ctx.createLinearGradient(0, 14, 0, 62);
  shine.addColorStop(0, '#fff0');
  shine.addColorStop(0.5, `${light}66`);
  shine.addColorStop(1, '#fff0');
  ctx.fillStyle = shine;
  ctx.fillRect(0, 14, 256, 48);
  return toTexture(canvas, [2, 1]);
}

export interface Haircut {
  colors: readonly [base: string, light: string, dark: string];
  /** Half-widths of the hair at its widest: across, up, and front to back. */
  size: Vec3;
  /** How low it comes at each angle round from the nose, -PI..PI. */
  line: (round: number) => number;
  /** How far the ends tuck in underneath. */
  tuck: number;
  /** Extra thickness, by angle and by how far down the strand. */
  lift?: (round: number, down: number) => number;
}

/** One continuous piece of hair, from the crown to wherever it was cut. */
export function hair({ colors, size, line, tuck, lift }: Haircut): THREE.Mesh {
  const ROUND = 72;
  const DOWN = 20;
  const at: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= DOWN; j++) {
    const v = j / DOWN;
    for (let i = 0; i <= ROUND; i++) {
      const a = (i / ROUND) * Math.PI * 2 - Math.PI;
      const end = line(a);
      // Close together at the crown, where it curves, and further apart on the way down.
      const y = size[1] + (end - size[1]) * (1 - Math.cos(v * Math.PI * 0.5));
      // Over the top it is a dome; below the ears it hangs.
      const dome = y > 0 ? Math.sqrt(Math.max(0, 1 - (y / size[1]) ** 2)) : 1;
      const hang = y < 0 ? 1 + Math.min(0.06, -y * 0.9) : 1;
      const under = v > 0.82 ? 1 - ((v - 0.82) / 0.18) ** 2 * tuck : 1;
      const r = dome * hang * under + (lift?.(a, v) ?? 0) * Math.min(1, v * 4);
      at.push(Math.sin(a) * size[0] * r, y, Math.cos(a) * size[2] * r);
      uv.push(i / ROUND, 1 - v);
      if (i < ROUND && j < DOWN) {
        const k = j * (ROUND + 1) + i;
        index.push(k, k + ROUND + 1, k + 1, k + 1, k + ROUND + 1, k + ROUND + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat('#ffffff', { map: strands(...colors), roughness: 0.66, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** 0 below a, 1 above b, and no corners in between. */
export const ramp = (a: number, b: number, v: number): number => {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
