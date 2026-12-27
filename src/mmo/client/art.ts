/** Everything in Mudwick, drawn by hand, one rectangle at a time. */
import { MAP_H, MAP_W, tileChar } from '../sim/map';
import type { GearId, GoblinTier, ItemKind, SkillName } from '../sim/types';

export const TILE_PX = 24;

type Ctx = CanvasRenderingContext2D;

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

const cache = new Map<string, HTMLCanvasElement>();
function cached(key: string, w: number, h: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const hit = cache.get(key);
  if (hit) return hit;
  const [canvas, ctx] = makeCanvas(w, h);
  draw(ctx);
  cache.set(key, canvas);
  return canvas;
}

/** Stable noise in 0..1, with no visible opinions about direction. */
export function hash(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed + 11, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(x: number, y: number, cell: number, seed: number): number {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = x / cell - gx;
  const fy = y / cell - gy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ul = hash(gx, gy, seed);
  const ll = hash(gx, gy + 1, seed);
  const a = ul + (hash(gx + 1, gy, seed) - ul) * sx;
  const b = ll + (hash(gx + 1, gy + 1, seed) - ll) * sx;
  return a + (b - a) * sy;
}

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

export function shade(color: string, k: number): string {
  const f = (v: number): string => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))).toString(16).padStart(2, '0');
  const [r, g, b] = hex(color);
  return `#${f(r)}${f(g)}${f(b)}`;
}

const px = (ctx: Ctx, color: string, x: number, y: number, w = 1, h = 1): void => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

// ----- terrain ---------------------------------------------------------------

const GRASS = ['#32683a', '#427f3c', '#5d963f', '#82aa48'].map(hex);
const DIRT = ['#916335', '#a77542', '#bb9157', '#c99f65'].map(hex);
const WATER = ['#16456c', '#1a5b7b', '#24718d', '#38889b'].map(hex);
const SAND = ['#a8925a', '#b39d64', '#bda870', '#c6b27a'].map(hex);

/** One canvas for the whole world: organic edges, no visible grid. */
export function paintTerrain(): HTMLCanvasElement {
  const W = MAP_W * TILE_PX;
  const H = MAP_H * TILE_PX;
  const [canvas, ctx] = makeCanvas(W, H);
  const image = ctx.createImageData(W, H);
  const isWater = (tx: number, ty: number): boolean => 'wpB'.includes(tileChar(tx, ty));
  const isDirt = (tx: number, ty: number): boolean => {
    const c = tileChar(tx, ty);
    if ('=+csbRlYW'.includes(c)) return true;
    // The pen is bare earth: goblins are hard on a lawn.
    return tx >= 13 && tx <= 16 && ty >= 8 && ty <= 11;
  };
  // Classify a tile once, including the one-tile border used by interpolation.
  const stride = MAP_W + 2;
  const layer = (test: (x: number, y: number) => boolean) => Uint8Array.from(
    { length: stride * (MAP_H + 2) }, (_, i) => Number(test(i % stride - 1, Math.floor(i / stride) - 1)));
  const river = layer(isWater);
  const paths = layer(isDirt);
  const coverage = (mask: Uint8Array, x: number, y: number): number => {
    const fx = x / TILE_PX - 0.5;
    const fy = y / TILE_PX - 0.5;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const ux = fx - ix;
    const uy = fy - iy;
    const i = (iy + 1) * stride + ix + 1;
    return (mask[i]! * (1 - ux) + mask[i + 1]! * ux) * (1 - uy) + (mask[i + stride]! * (1 - ux) + mask[i + stride + 1]! * ux) * uy;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const wobble = (smooth(x, y, 7, 3) - 0.5) * 0.5;
      const water = coverage(river, x, y) + wobble;
      const dirt = coverage(paths, x, y) + wobble;
      const n = smooth(x, y, 33, 1) * 0.61 + smooth(x, y, 7, 2) * 0.3 + hash(x, y, 5) * 0.14;
      let ramp = GRASS;
      let k = 1;
      if (water > 0.52) {
        ramp = WATER;
        if (water < 0.58) k = 1.55;
      } else if (water > 0.34) {
        ramp = SAND;
      } else if (dirt > 0.5) {
        ramp = DIRT;
        if (dirt < 0.56) k = 0.86;
      } else if (dirt > 0.44) {
        k = 0.9;
      }
      const c = ramp[Math.min(3, Math.floor(n * 4))]!;
      const i = (y * W + x) * 4;
      image.data[i] = c[0]! * k;
      image.data[i + 1] = c[1]! * k;
      image.data[i + 2] = c[2]! * k;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  // Long late-afternoon shadows. Only permanent scenery belongs in the ground layer.
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const c = tileChar(x, y);
    const X = x * TILE_PX + 12;
    const Y = y * TILE_PX + 18;
    if ('#HFsY'.includes(c)) {
      const tall = c === '#' || c === 'H';
      blob(ctx, '#14253e42', X + (tall ? 13 : 6), Y + (tall ? 6 : 3), tall ? 19 : 10, tall ? 9 : 4);
    }
    if (c === 'c') {
      const glow = ctx.createRadialGradient(X, Y, 2, X, Y, 42);
      glow.addColorStop(0, '#ffb22bd0');
      glow.addColorStop(1, '#ff852000');
      ctx.fillStyle = glow;
      ctx.fillRect(X - 42, Y - 42, 84, 84);
    }
  }
  // Tufts, pebbles, and the occasional daisy with no respect for the economy.
  for (let i = 0; i < 1500; i++) {
    const x = Math.floor(hash(i, 1, 9) * W);
    const y = Math.floor(hash(i, 2, 9) * H);
    const tx = Math.floor(x / TILE_PX);
    const ty = Math.floor(y / TILE_PX);
    const c = tileChar(tx, ty);
    const pick = hash(i, 3, 9);
    if (c === '=' || c === 'R') {
      if (pick < 0.5) {
        px(ctx, '#75592f', x, y + 1, 2, 1);
        px(ctx, '#bba06c', x, y, 2, 1);
      }
      continue;
    }
    if (c !== '.' && c !== 'T' && c !== 'h' && c !== 'O') continue;
    if (isDirt(tx, ty)) continue;
    if (pick < 0.72) {
      px(ctx, '#2e532e', x, y, 1, 3);
      px(ctx, '#aaca50', x + 1, y - 1, 1, 3);
      px(ctx, '#33681f', x + 2, y + 1, 1, 2);
    } else if (pick < 0.86) {
      const petal = pick < 0.78 ? '#f4f0e0' : pick < 0.82 ? '#e9c84a' : '#c98ad0';
      px(ctx, petal, x, y + 1, 3, 1);
      px(ctx, petal, x + 1, y, 1, 3);
      px(ctx, '#d99a28', x + 1, y + 1);
    }
  }
  return canvas;
}

/** Moving light on the river. */
export function drawWaterGlints(ctx: Ctx, camX: number, camY: number, w: number, h: number, now: number): void {
  const t = now / 700;
  for (let ty = Math.floor(camY / TILE_PX); ty <= (camY + h) / TILE_PX; ty++) {
    for (let tx = Math.floor(camX / TILE_PX); tx <= (camX + w) / TILE_PX; tx++) {
      if (!'wp'.includes(tileChar(tx, ty))) continue;
      for (let i = 0; i < 3; i++) {
        const phase = (t * (0.6 + hash(tx, ty, i) * 0.5) + hash(tx, ty, i + 9) * 7) % 3;
        if (phase > 1) continue;
        const gx = tx * TILE_PX + hash(tx, ty, i + 20) * 16 - camX;
        const gy = ty * TILE_PX + ((hash(tx, ty, i + 30) * 24 + t * 5) % 24) - camY;
        px(ctx, phase < 0.5 ? '#7fb4d8' : '#5b95c2', Math.round(gx), Math.round(gy), 3 + Math.round(phase * 3), 1);
      }
    }
  }
}

// ----- scenery ------------------------------------------------------------------

function blob(ctx: Ctx, color: string, cx: number, cy: number, rx: number, ry: number): void {
  ctx.fillStyle = color;
  for (let y = -ry; y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.5))));
    if (w > 0) ctx.fillRect(cx - w, cy + y, w * 2, 1);
  }
}

export type SceneryId =
  | 'tree' | 'oak' | 'pine' | 'stump' | 'rock' | 'rockEmpty' | 'rockStar' | 'flax' | 'stall' | 'campfire'
  | 'well' | 'sign' | 'grave' | 'fenceH' | 'fenceV' | 'gateway' | 'bridge';

interface Scenery { image: HTMLCanvasElement; ox: number; oy: number }

/** Sprites are anchored to their tile's top-left via ox/oy. */
export function scenery(id: SceneryId, variant = 0): Scenery {
  switch (id) {
    case 'tree':
    case 'oak': {
      const oak = id === 'oak';
      const image = cached(`${id}${variant}`, 44, 52, (ctx) => {
        ctx.globalAlpha = 0.28;
        blob(ctx, '#0a1a06', 22, 46, 15, 4);
        ctx.globalAlpha = 1;
        px(ctx, '#4a3018', 19, 30, 7, 16);
        px(ctx, '#6b4a26', 20, 30, 3, 15);
        px(ctx, '#35210f', 17, 44, 11, 2);
        const base = oak ? '#3c5f1e' : '#2c6424';
        const crowns: [number, number, number, number][] = oak
          ? [[22, 22, 19, 12], [13, 17, 10, 9], [31, 17, 10, 9], [22, 11, 12, 9]]
          : [[22, 24, 15, 9], [22, 17, 12, 9], [22, 9, 8, 7]];
        for (const [x, y, rx, ry] of crowns) blob(ctx, shade(base, -0.42), x, y + 2, rx + 1, ry + 1);
        for (const [x, y, rx, ry] of crowns) blob(ctx, base, x, y, rx, ry);
        for (const [x, y, rx, ry] of crowns) blob(ctx, shade(base, 0.14), x - 2, y - 2, Math.max(2, rx - 4), Math.max(2, ry - 3));
        const foliage = ctx.getImageData(0, 0, 44, 52).data;
        for (let i = 0; i < 90; i++) {
          const x = 4 + Math.floor(hash(i, variant, 41) * 36);
          const y = 3 + Math.floor(hash(i, variant, 42) * 30);
          if (foliage[(y * 44 + x) * 4 + 1]! < 60) continue;
          px(ctx, hash(i, variant, 43) > 0.5 ? shade(base, 0.32) : shade(base, -0.25), x, y, 2, 1);
        }
        if (oak) for (let i = 0; i < 6; i++) px(ctx, '#c08a3a', 8 + Math.floor(hash(i, 5, 44) * 28), 12 + Math.floor(hash(i, 6, 44) * 16), 2, 2);
      });
      return { image, ox: -10, oy: -26 };
    }
    case 'pine': {
      const image = cached(`pine${variant}`, 34, 48, (ctx) => {
        ctx.globalAlpha = 0.28;
        blob(ctx, '#0a1a06', 17, 43, 12, 3);
        ctx.globalAlpha = 1;
        px(ctx, '#4a3018', 15, 34, 5, 9);
        const base = ['#275236', '#2d633b', '#1d4933', '#346438'][variant % 4]!;
        const shadow = shade(base, -0.43);
        const sun = shade(base, 0.23);
        px(ctx, '#94683a', 15, 34, 2, 9);
        for (let tier = 0; tier < 4; tier++) {
          const top = 1 + tier * 8 + variant * (3 - tier);
          for (let r = 0; r < 13; r++) {
            const w = Math.round(1 + r * (0.55 + tier * 0.17) + hash(r, tier, variant) * 1.7);
            px(ctx, shadow, 17 - w, top + r, w * 2, 1);
            if (r > 10) continue;
            px(ctx, base, 17 - w, top + r, Math.round(w * 1.46), 1);
            px(ctx, sun, 17 - w, top + r, Math.max(1, Math.round(w * 0.48)), 1);
            if (r > 5) px(ctx, '#96b959', 16 - w, top + r, 2, 1);
            px(ctx, '#47783c', 18 + Math.floor(w / 3), top + r, 2, 1);
          }
        }
      });
      return { image, ox: -5 + [0, 3, -3, 1][variant % 4]!, oy: -22 };
    }
    case 'stump':
      return { ox: 0, oy: 0, image: cached('stump', 24, 24, (ctx) => {
        blob(ctx, '#2d5a1c', 12, 18, 9, 3);
        px(ctx, '#4a3018', 7, 12, 10, 7);
        blob(ctx, '#c79a5e', 12, 12, 5, 2);
        px(ctx, '#8a6234', 11, 12, 2, 1);
      }) };
    case 'rock':
    case 'rockEmpty':
    case 'rockStar':
      return { ox: -2, oy: -4, image: cached(`${id}${variant}`, 28, 28, (ctx) => {
        ctx.globalAlpha = 0.3;
        blob(ctx, '#1b1206', 14, 24, 12, 3);
        ctx.globalAlpha = 1;
        const base = id === 'rockEmpty' ? '#5f5a52' : '#77706a';
        blob(ctx, shade(base, -0.45), 14, 16, 12, 9);
        blob(ctx, base, 14, 15, 11, 8);
        blob(ctx, shade(base, 0.2), 11, 11, 6, 4);
        px(ctx, shade(base, -0.3), 16, 9, 1, 9);
        px(ctx, shade(base, -0.3), 9, 17, 6, 1);
        if (id !== 'rockEmpty') {
          const ore = id === 'rockStar' ? ['#fff6a8', '#ffe04d', '#ffffff'] : ['#c8743a', '#e09a5a', '#9c5122'];
          for (const [i, [x, y]] of ([[8, 10], [17, 12], [12, 18], [19, 18], [6, 16]] as const).entries()) {
            px(ctx, ore[2]!, x, y + 1, 4, 2);
            px(ctx, ore[i % 2]!, x, y, 3, 2);
          }
        }
      }) };
    case 'flax':
      return { ox: 0, oy: -6, image: cached(`flax${variant}`, 24, 30, (ctx) => {
        for (let i = 0; i < 9; i++) {
          const x = 2 + i * 2.3 + hash(i, variant, 61) * 2;
          const h = 11 + Math.floor(hash(i, variant, 62) * 11);
          const stem = Math.round(x);
          px(ctx, i % 2 ? '#376329' : '#254d31', stem, 28 - h, 1, h);
          px(ctx, '#94b04a', stem - 1, 32 - h, 2, 2);
          px(ctx, '#475eae', stem - 1, 26 - h, 3, 4);
          px(ctx, '#9fbfff', stem - 2, 26 - h, 5, 2);
          px(ctx, '#d4e6ff', stem - 1, 25 - h, 2, 3);
          px(ctx, '#ffdd78', stem, 27 - h);
        }
      }) };
    case 'stall':
      return { ox: -8, oy: -20, image: cached('stall', 44, 46, (ctx) => {
        ctx.globalAlpha = 0.28;
        blob(ctx, '#1b1206', 22, 43, 20, 3);
        ctx.globalAlpha = 1;
        px(ctx, '#5a3a1c', 2, 10, 3, 32);
        px(ctx, '#5a3a1c', 39, 10, 3, 32);
        px(ctx, '#7a5228', 2, 30, 40, 12);
        px(ctx, '#94683a', 2, 30, 40, 3);
        for (let i = 0; i < 5; i++) px(ctx, '#5f3e1c', 4 + i * 8, 34, 1, 8);
        for (let i = 0; i < 8; i++) {
          px(ctx, i % 2 ? '#e8dcc0' : '#b03a30', i * 5.5, 2, 6, 12);
          px(ctx, i % 2 ? '#cfc09c' : '#8c2a24', i * 5.5, 12, 6, 3);
        }
        px(ctx, '#c79a5e', 7, 26, 7, 4);
        px(ctx, '#7fa6e8', 29, 25, 4, 5);
        px(ctx, '#e09a5a', 34, 27, 4, 3);
      }) };
    case 'campfire':
      return { ox: 0, oy: -18, image: cached(`fire${variant}`, 24, 42, (ctx) => {
        ctx.translate(0, 12);
        blob(ctx, '#573f27', 12, 23, 11, 5);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          px(ctx, i % 2 ? '#6b665e' : '#837d74', Math.round(12 + Math.cos(a) * 9) - 2, Math.round(23 + Math.sin(a) * 5) - 1, 4, 3);
        }
        px(ctx, '#4a2e14', 6, 21, 12, 3);
        px(ctx, '#6b4420', 8, 19, 8, 3);
        const lean = [0, 1, 0, -1][variant % 4]!;
        blob(ctx, '#e2571d', 12, 15, 5, 7);
        blob(ctx, '#f7a02c', 12 + lean, 16, 3, 5);
        blob(ctx, '#ffe88a', 12 + lean, 18, 2, 3);
        px(ctx, '#e2571d', 11 + lean * 2, 5 + (variant % 2), 2, 4);
        px(ctx, '#f7a02c', 15 + lean, 8 - (variant % 3), 1, 2);
        for (let i = 0; i < 5; i++) {
          const age = (variant + i * 3) % 4;
          px(ctx, age < 3 ? '#fff7a4' : '#f69035', 6 + i * 2 + Math.round(Math.sin(age + i) * 3), 6 - age * 4 - i, 1, 2);
        }
      }) };
    case 'well':
      return { ox: -4, oy: -20, image: cached('well', 32, 44, (ctx) => {
        px(ctx, '#5a3a1c', 5, 10, 3, 22);
        px(ctx, '#5a3a1c', 24, 10, 3, 22);
        for (let i = 0; i < 9; i++) px(ctx, i % 2 ? '#8c4a30' : '#a35a3a', 16 - 4 - i * 1.4, 2 + i, 8 + i * 2.8, 1);
        px(ctx, '#c8b890', 15, 11, 1, 14);
        blob(ctx, '#57534c', 16, 34, 12, 7);
        blob(ctx, '#8c867c', 16, 30, 12, 5);
        blob(ctx, '#15202c', 16, 30, 8, 3);
        for (let i = 0; i < 5; i++) px(ctx, '#6e6960', 6 + i * 5, 35 + (i % 2) * 2, 3, 2);
      }) };
    case 'sign':
      return { ox: 0, oy: -4, image: cached('sign', 24, 28, (ctx) => {
        px(ctx, '#5a3a1c', 11, 12, 3, 14);
        px(ctx, '#3e2710', 2, 3, 20, 11);
        px(ctx, '#a57a44', 3, 4, 18, 9);
        px(ctx, '#f8e1ab', 7, 7, 9, 2);
        for (let i = 0; i < 3; i++) px(ctx, '#f8e1ab', 15 + i, 5 + i, 1, 6 - 2 * i);
      }) };
    case 'grave':
      return { ox: 0, oy: -4, image: cached('grave', 24, 28, (ctx) => {
        blob(ctx, '#5b4526', 12, 24, 10, 3);
        blob(ctx, '#6e6a66', 12, 9, 7, 6);
        px(ctx, '#6e6a66', 5, 9, 14, 14);
        px(ctx, '#918c86', 6, 8, 2, 14);
        px(ctx, '#3e3b38', 9, 10, 7, 1);
        px(ctx, '#3e3b38', 10, 13, 5, 1);
      }) };
    case 'fenceH':
      return { ox: 0, oy: -4, image: cached('fenceH', 24, 26, (ctx) => {
        px(ctx, '#8a6234', 0, 8, 24, 3);
        px(ctx, '#5f3e1c', 0, 11, 24, 1);
        px(ctx, '#8a6234', 0, 15, 24, 3);
        px(ctx, '#5f3e1c', 0, 18, 24, 1);
        for (const x of [2, 13]) {
          px(ctx, '#a57a44', x, 4, 4, 19);
          px(ctx, '#5f3e1c', x + 3, 5, 1, 18);
        }
      }) };
    case 'fenceV':
      return { ox: 0, oy: -4, image: cached('fenceV', 24, 28, (ctx) => {
        px(ctx, '#5f3e1c', 11, 2, 3, 26);
        px(ctx, '#8a6234', 11, 2, 2, 26);
        px(ctx, '#a57a44', 10, 4, 5, 15);
        px(ctx, '#5f3e1c', 14, 5, 1, 14);
      }) };
    case 'gateway':
      return { ox: 0, oy: -10, image: cached('gateway', 24, 34, (ctx) => {
        px(ctx, '#5a3a1c', 9, 0, 4, 16);
        px(ctx, '#e8dcc0', 6, 2, 10, 7);
        px(ctx, '#3f7a2c', 8, 3, 6, 4);
        px(ctx, '#a03020', 9, 5, 1, 1);
        px(ctx, '#a03020', 12, 5, 1, 1);
      }) };
    case 'bridge':
      return { ox: -6, oy: -2, image: cached('bridge', 36, 28, (ctx) => {
        for (let i = 0; i < 6; i++) {
          px(ctx, i % 2 ? '#94683a' : '#a57a44', i * 6, 3, 6, 21);
          px(ctx, '#5f3e1c', i * 6 + 5, 3, 1, 21);
        }
        px(ctx, '#6b4420', 0, 0, 36, 3);
        px(ctx, '#6b4420', 0, 24, 36, 3);
      }) };
  }
}

/** Houses are drawn whole over their 'H' footprint. */
export function house(w: number, h: number, variant: number): HTMLCanvasElement {
  return cached(`house${w}x${h}v${variant}`, w * TILE_PX + 8, h * TILE_PX + 26, (ctx) => {
    const W = w * TILE_PX;
    const H = h * TILE_PX;
    const wallTop = 26 + H - 34;
    px(ctx, '#cdbb94', 4, wallTop, W, 34);
    px(ctx, '#a08f6a', 4, wallTop + 31, W, 3);
    for (let i = 0; i <= w; i++) px(ctx, '#5a3a1c', 4 + Math.min(W - 3, i * TILE_PX), wallTop, 3, 34);
    px(ctx, '#5a3a1c', 4, wallTop + 12, W, 2);
    const roof = ['#8c4a30', '#5d6a78', '#7a6a34'][variant % 3]!;
    for (let y = 0; y < wallTop + 6; y++) {
      const inset = Math.max(0, Math.round((1 - y / wallTop) * 10));
      const course = y % 6;
      px(ctx, course === 5 ? shade(roof, -0.35) : shade(roof, 0.1 - (y / wallTop) * 0.2), inset, y, W + 8 - inset * 2, 1);
      if (course !== 5) for (let x = inset + (Math.floor(y / 6) % 2) * 5; x < W + 8 - inset; x += 10) px(ctx, shade(roof, -0.22), x, y, 1, 1);
    }
    const door = 4 + Math.floor(W / 2) - 6;
    px(ctx, '#3e2710', door, wallTop + 12, 13, 22);
    px(ctx, '#7a5228', door + 1, wallTop + 13, 11, 21);
    px(ctx, '#e8c33f', door + 9, wallTop + 23, 2, 2);
    for (const x of [12, W - 14]) {
      if (Math.abs(x - door) < 14) continue;
      px(ctx, '#3e2710', x, wallTop + 16, 11, 9);
      px(ctx, '#f2cf74', x + 1, wallTop + 17, 9, 7);
      px(ctx, '#3e2710', x + 5, wallTop + 17, 1, 7);
    }
    // Timber dormers with amber windowpanes and a shadow under the eaves.
    px(ctx, '#3e2710', 3, wallTop + 6, W + 2, 2);
    px(ctx, '#3e271059', 5, wallTop + 8, W - 2, 3);
    for (const x of [Math.round(W * 0.3), Math.round(W * 0.7)]) {
      px(ctx, '#27182766', x - 7, 23, 22, 14);
      px(ctx, '#4d3025', x - 8, 20, 17, 14);
      px(ctx, '#f4d8a0', x - 6, 20, 13, 12);
      px(ctx, '#5a392b', x - 5, 21, 11, 10);
      for (const u of [-4, 1]) {
        px(ctx, '#ffc45b', x + u, 22, 4, 8);
        px(ctx, '#ffe6ac', x + u, 26, 4, 4);
      }
      for (let i = 0; i <= 10; i++) {
        px(ctx, '#482c23', x - i, 10 + i, 2 * i + 1, 3);
        px(ctx, '#e1b372', x - i, 10 + i, 2, 2);
        if (i >= 3) px(ctx, '#d7bd8d', x - i + 3, 12 + i, 2 * i - 5, 1);
      }
      px(ctx, '#8c4a30', x, 16, 1, 7);
    }
    px(ctx, '#38251d66', W - 10, 9, 13, 8);
    px(ctx, '#69534a', W - 12, 4, 8, 12);
    px(ctx, '#ad8370', W - 12, 4, 5, 11);
    px(ctx, '#dac19c', W - 13, 2, 10, 1);
    px(ctx, '#57534c', W - 13, 3, 10, 3);
  });
}

// ----- people -------------------------------------------------------------------

export type Facing = 'down' | 'up' | 'left' | 'right';

export interface Outfit {
  skin: string;
  hair: string;
  top: string;
  legs: string;
  gear?: readonly GearId[];
  /** A bob, or a plait: anything that comes down past the ears. */
  long?: boolean;
  glasses?: boolean;
  /** Green, short, ambitious. */
  goblin?: GoblinTier;
}

export type Tool = 'none' | 'axe' | 'pick' | 'rod' | 'sword';

// Three front points and a darker glimpse of the paper behind them.
// The figure has five rows above its hair. Keep even the tips on canvas.
function partyhat(ctx: Ctx, x: number, y: number, width: number, height: number): void {
  const band = Math.floor(height / 2);
  for (let i = 0; i < width; i++) {
    const phase = ((i + 0.5) * 3) / width;
    const fold = Math.abs(phase - Math.round(phase)) * 2;
    const cut = Math.floor((height - band + 1) * (1 - fold));
    const back = Math.floor((height - band - 1) * fold) + 2;
    if (phase > 0.5 && phase < 2.5 && back < cut) px(ctx, '#111895', x + i, y + back, 1, cut - back);
    const blue = phase % 1 < 0.5 ? '#426bff' : '#1c39ea';
    px(ctx, blue, x + i, y + cut, 1, height - cut);
  }
}

export const PERSON_W = 34;
export const PERSON_H = 36;

/** One 34x36 figure; feet rest at y=33, centred on x=17. */
export function person(outfit: Outfit, facing: Facing, frame: number, tool: Tool, swing: number): HTMLCanvasElement {
  const key = `p${outfit.skin}${outfit.hair}${outfit.top}${outfit.legs}${(outfit.gear ?? []).join()}${outfit.goblin ?? ''}${outfit.long ? 'L' : ''}${outfit.glasses ? 'G' : ''}|${facing}${frame}${tool}${swing}`;
  return cached(key, PERSON_W, PERSON_H, (ctx) => {
    const flip = facing === 'left';
    if (flip) {
      ctx.translate(PERSON_W, 0);
      ctx.scale(-1, 1);
    }
    const side = facing === 'left' || facing === 'right';
    const back = facing === 'up';
    const gear = outfit.gear ?? [];
    const small = outfit.goblin === 'goblin';
    const top = small ? 11 : outfit.goblin === 'foreman' ? 6 : 5;
    const step = [0, 1, 0, -1][frame % 4]!;
    const cape = gear.includes('cape');
    const drawCape = (): void => {
      px(ctx, '#7a1f2c', 11, top + 11, 12, 15);
      px(ctx, '#a32c3c', 12, top + 11, 4, 14);
      px(ctx, '#e8c33f', 11, top + 25, 12, 1);
    };
    // legs
    const legY = 26;
    const legC = outfit.legs;
    if (side) {
      px(ctx, shade(legC, -0.3), 15 - step * 2, legY, 4, 6);
      px(ctx, legC, 15 + step * 2, legY, 4, 6);
      px(ctx, '#3a2612', 15 - step * 2, 31, 5, 2);
      px(ctx, '#4a3018', 15 + step * 2, 31, 5, 2);
    } else {
      px(ctx, legC, 13, legY - Math.max(0, step), 4, 6);
      px(ctx, shade(legC, -0.18), 18, legY + Math.min(0, step), 4, 6);
      px(ctx, '#4a3018', 12, 31 - Math.max(0, step), 5, 2);
      px(ctx, '#3a2612', 18, 31 + Math.min(0, step), 5, 2);
    }
    if (cape && !back) drawCape();
    // body
    const bodyTop = top + 10;
    const bodyH = legY - bodyTop + 1;
    px(ctx, shade(outfit.top, -0.35), 12, bodyTop, 11, bodyH);
    px(ctx, outfit.top, 12, bodyTop, side ? 8 : 9, bodyH - 1);
    px(ctx, shade(outfit.top, 0.2), 13, bodyTop, 3, 2);
    if (!small) {
      px(ctx, shade(outfit.top, -0.22), 12, bodyTop, 10, 2);
      px(ctx, shade(outfit.top, 0.28), 13, bodyTop + 2, 2, 5);
      if (!back) {
        px(ctx, '#e9dfbc', side ? 19 : 16, bodyTop, 3, 2);
        px(ctx, '#f4b439', side ? 19 : 17, bodyTop + 2, 1, 2);
      }
    }
    px(ctx, '#4a3018', 12, legY - 2, 11, 2);
    px(ctx, '#e8c33f', 16, legY - 2, 2, 2);
    // arms
    const reach = swing;
    const armC = shade(outfit.top, -0.12);
    if (!side) {
      px(ctx, armC, 9, bodyTop + 1 + step, 3, 7);
      px(ctx, outfit.skin, 9, bodyTop + 8 + step, 3, 2);
      px(ctx, armC, 23, bodyTop + 1 - step - reach * 2, 3, 7);
      px(ctx, outfit.skin, 23, bodyTop + 8 - step - reach * 2, 3, 2);
    } else {
      px(ctx, armC, 16 + reach * 2, bodyTop + 2, 4 + reach, 3 + (reach ? 0 : 4));
      px(ctx, outfit.skin, 19 + reach * 3, bodyTop + 2 + (reach ? 0 : 6), 3, 3);
    }
    // tool, in the leading hand
    const hx = side ? 21 + reach * 3 : 24;
    const hy = side ? bodyTop + 2 + (reach ? 0 : 6) : bodyTop + 7 - reach * 2;
    const drawTool = (): void => {
      if (tool === 'sword') {
        const blade = gear.includes('sword') ? ['#c98a3c', '#f0c078'] : ['#7a5a34', '#94703f'];
        if (reach) {
          px(ctx, '#4a3018', hx, hy - 1, 2, 4);
          px(ctx, blade[0]!, hx + 2, hy, side ? 10 : 3, 2);
          px(ctx, blade[1]!, hx + 2, hy, side ? 9 : 3, 1);
          if (!side) px(ctx, blade[0]!, hx, hy - 10, 2, 10);
        } else {
          px(ctx, blade[0]!, hx, hy - 11, 2, 11);
          px(ctx, blade[1]!, hx, hy - 11, 1, 10);
          px(ctx, '#4a3018', hx - 2, hy - 1, 6, 1);
        }
      } else if (tool === 'axe' || tool === 'pick') {
        const metal = tool === 'axe' ? (gear.includes('axe') ? '#c4ccd4' : '#a8784a') : '#8f969e';
        const ty = reach ? hy - 3 : hy - 12;
        px(ctx, '#7a5228', hx, ty, 2, 13);
        if (tool === 'axe') {
          px(ctx, metal, hx + 2, ty, 5, 5);
          px(ctx, shade(metal, 0.35), hx + 6, ty, 1, 5);
        } else {
          px(ctx, metal, hx - 4, ty, 10, 2);
          px(ctx, metal, hx - 5, ty + 2, 2, 2);
          px(ctx, metal, hx + 5, ty + 2, 2, 2);
        }
      } else if (tool === 'rod') {
        for (let i = 0; i < 10; i++) px(ctx, '#94683a', hx + i, hy - i, 2, 1);
        px(ctx, '#dfe6ec', hx + 10, hy - 9, 1, 12);
      }
    };
    if (back) drawTool();
    if (gear.includes('shield') && !back) {
      px(ctx, '#4a3018', 5, bodyTop, 8, 10);
      px(ctx, '#94683a', 6, bodyTop + 1, 6, 8);
      px(ctx, '#e8c33f', 8, bodyTop + 4, 2, 2);
    }
    // head
    const hw = outfit.goblin ? 13 : 11;
    const hx0 = 17 - Math.floor(hw / 2);
    px(ctx, shade(outfit.skin, -0.28), hx0, top + 1, hw, 10);
    px(ctx, outfit.skin, hx0, top, hw - 1, 10);
    px(ctx, shade(outfit.skin, -0.15), hx0 + 1, top + 9, hw - 2, 1);
    if (outfit.goblin) {
      px(ctx, outfit.skin, hx0 - 4, top + 3, 4, 3);
      px(ctx, shade(outfit.skin, -0.28), hx0 - 5, top + 2, 2, 2);
      px(ctx, outfit.skin, hx0 + hw, top + 3, 4, 3);
      px(ctx, shade(outfit.skin, -0.28), hx0 + hw + 3, top + 2, 2, 2);
      if (!back) {
        const ex = side ? 4 : 0;
        px(ctx, '#ffe96b', hx0 + 2 + ex, top + 4, 3, 2);
        px(ctx, '#ffe96b', hx0 + 8, top + 4, 3, 2);
        px(ctx, '#201408', hx0 + 3 + ex, top + 4, 1, 2);
        px(ctx, '#201408', hx0 + 9, top + 4, 1, 2);
        px(ctx, '#2a1a10', hx0 + 3 + ex, top + 8, 6 - ex / 2, 1);
        px(ctx, '#f4f0e0', hx0 + 4 + ex, top + 7, 1, 1);
      }
      if (outfit.goblin === 'foreman') {
        px(ctx, '#e8b020', hx0 - 1, top - 4, hw + 2, 5);
        px(ctx, '#ffd75a', hx0 + 1, top - 5, hw - 4, 3);
        px(ctx, '#b0841a', hx0 - 2, top, hw + 4, 1);
        if (!back) {
          px(ctx, '#7a5228', 5, bodyTop + 3, 7, 9);
          px(ctx, '#f4f0e0', 6, bodyTop + 4, 5, 7);
          px(ctx, '#8a8276', 7, bodyTop + 6, 3, 1);
          px(ctx, '#8a8276', 7, bodyTop + 8, 3, 1);
        }
      } else if (outfit.goblin === 'hobgoblin') {
        px(ctx, '#d8d0c0', hx0 + 1, top - 3, 2, 3);
        px(ctx, '#d8d0c0', hx0 + 9, top - 3, 2, 3);
      }
    } else {
      px(ctx, outfit.hair, hx0, top - 1, hw, back ? 10 : 3);
      px(ctx, shade(outfit.hair, 0.22), hx0 + 2, top - 1, 4, 1);
      px(ctx, outfit.hair, hx0 + 2, top - 2, 6, 1);
      px(ctx, outfit.hair, hx0 + 1, top - 3, 3, 1);
      px(ctx, outfit.hair, hx0 + 2, top + 2, 3, 1);
      if (!back) {
        px(ctx, outfit.hair, hx0, top + 2, 1, side ? 5 : 3);
        if (side) {
          px(ctx, outfit.hair, hx0, top + 2, 4, 5);
          px(ctx, '#201408', hx0 + 8, top + 4, 1, 2);
          px(ctx, shade(outfit.skin, -0.12), hx0 + hw, top + 5, 1, 2);
        } else {
          px(ctx, outfit.hair, hx0 + hw - 1, top + 2, 1, 3);
          px(ctx, '#201408', hx0 + 3, top + 4, 1, 2);
          px(ctx, '#201408', hx0 + 7, top + 4, 1, 2);
          px(ctx, shade(outfit.skin, -0.15), hx0 + 1, top + 6, 2);
          px(ctx, shade(outfit.skin, -0.15), hx0 + 8, top + 6, 2);
          px(ctx, shade(outfit.skin, -0.3), hx0 + 4, top + 8, 3, 1);
        }
      }
      if (outfit.long) {
        const under = shade(outfit.hair, -0.2);
        if (back) px(ctx, under, hx0 - 1, top + 2, hw + 2, 10);
        else if (side) px(ctx, under, hx0 - 1, top + 1, 5, 10);
        else for (const x of [hx0 - 1, hx0 + hw - 1]) px(ctx, x < 17 ? outfit.hair : under, x, top, 2, 10);
      }
      if (outfit.glasses && !back) {
        // Up there, where she can never find them.
        px(ctx, '#3a1a1c', hx0 + (side ? 6 : 2), top, side ? 5 : 7, 2);
        for (const x of side ? [8] : [2, 6]) px(ctx, '#cfe2ee', hx0 + x, top, side ? 2 : 3, 2);
      }
      if (gear.includes('hat')) partyhat(ctx, hx0 - 1, top - 5, hw + 2, 6);
    }
    if (cape && back) drawCape();
    if (!back) drawTool();
  });
}

export const GOBLIN_OUTFITS: Readonly<Record<GoblinTier, Outfit>> = {
  goblin: { skin: '#6f9a3e', hair: '#3a2612', top: '#7a5a34', legs: '#5f7f34', goblin: 'goblin' },
  hobgoblin: { skin: '#a5633c', hair: '#3a2612', top: '#4a4640', legs: '#6b3e24', goblin: 'hobgoblin' },
  foreman: { skin: '#6f9a3e', hair: '#3a2612', top: '#e06a1e', legs: '#39424e', goblin: 'foreman' },
};

export const PLAYER_OUTFIT: Outfit = { skin: '#e8b48a', hair: '#5a3a1c', top: '#3a5fa8', legs: '#5a4a38' };
export const WYN_OUTFIT: Outfit = { skin: '#d49a6a', hair: '#d8d0c0', top: '#6a3a7a', legs: '#3a2a4a' };

// ----- items ---------------------------------------------------------------------

export type IconId = ItemKind | GearId | 'coins' | SkillName | 'eye';

export function icon(id: IconId): HTMLCanvasElement {
  return cached(`icon-${id}`, 18, 18, (ctx) => {
    switch (id) {
      case 'log':
      case 'oakLog': {
        const c = id === 'log' ? '#8a6234' : '#6b4a20';
        for (let i = 0; i < 11; i++) px(ctx, i % 3 ? c : shade(c, -0.25), 2 + i, 11 - i * 0.6, 3, 5);
        blob(ctx, id === 'log' ? '#d8b078' : '#c08a3a', 4, 13, 3, 3);
        px(ctx, shade(c, -0.2), 3, 13, 2, 1);
        break;
      }
      case 'flax':
        for (let i = 0; i < 5; i++) {
          px(ctx, '#4f8f3a', 4 + i * 2, 6 + (i % 2), 1, 9);
          px(ctx, '#7fa6e8', 3 + i * 2, 3 + (i % 2), 3, 3);
        }
        px(ctx, '#c8b890', 4, 11, 10, 2);
        break;
      case 'ore':
      case 'starOre':
        blob(ctx, '#5f5a52', 9, 10, 7, 5);
        blob(ctx, '#837d74', 8, 9, 5, 4);
        for (const [x, y] of [[5, 8], [10, 7], [9, 11], [12, 10]] as const) px(ctx, id === 'ore' ? '#e09a5a' : '#ffe96b', x, y, 3, 2);
        break;
      case 'shrimpRaw':
      case 'shrimpCooked':
      case 'shrimpBurnt': {
        const c = id === 'shrimpRaw' ? '#b9aaa8' : id === 'shrimpCooked' ? '#f08a5a' : '#2e2a28';
        blob(ctx, c, 8, 8, 5, 4);
        px(ctx, c, 9, 9, 6, 4);
        px(ctx, shade(c, -0.3), 7, 6, 1, 6);
        px(ctx, shade(c, -0.3), 10, 7, 1, 6);
        px(ctx, c, 13, 12, 3, 3);
        px(ctx, shade(c, 0.3), 5, 5, 3, 1);
        break;
      }
      case 'bread':
        blob(ctx, '#a86a2c', 9, 10, 7, 4);
        blob(ctx, '#d8985a', 9, 9, 6, 3);
        for (const x of [5, 9, 12]) px(ctx, '#f0c890', x, 7, 1, 3);
        break;
      case 'coins':
        for (const [x, y] of [[3, 11], [9, 12], [6, 8], [11, 8], [8, 4]] as const) {
          px(ctx, '#8a5c10', x, y + 1, 5, 3);
          px(ctx, '#ffd23c', x, y, 5, 3);
          px(ctx, '#fff0a0', x + 1, y, 2, 1);
        }
        break;
      case 'sword':
      case 'attack':
        for (let i = 0; i < 10; i++) {
          px(ctx, id === 'sword' ? '#c98a3c' : '#a8b0b8', 6 + i, 11 - i, 2, 2);
          px(ctx, id === 'sword' ? '#f0c078' : '#e4e8ec', 6 + i, 11 - i, 1, 1);
        }
        px(ctx, '#4a3018', 4, 9, 2, 2);
        px(ctx, '#4a3018', 7, 12, 2, 2);
        px(ctx, '#7a5228', 2, 13, 4, 3);
        break;
      case 'axe':
      case 'woodcutting':
        for (let i = 0; i < 10; i++) px(ctx, '#7a5228', 3 + i, 14 - i, 2, 2);
        px(ctx, id === 'axe' ? '#c4ccd4' : '#a8784a', 9, 2, 7, 6);
        px(ctx, '#e4e8ec', 14, 2, 2, 6);
        break;
      case 'mining':
        for (let i = 0; i < 10; i++) px(ctx, '#7a5228', 3 + i, 14 - i, 2, 2);
        px(ctx, '#8f969e', 6, 2, 9, 2);
        px(ctx, '#8f969e', 14, 3, 2, 8);
        break;
      case 'shield':
        px(ctx, '#4a3018', 3, 2, 12, 9);
        px(ctx, '#94683a', 4, 3, 10, 8);
        px(ctx, '#4a3018', 5, 11, 8, 3);
        px(ctx, '#94683a', 6, 11, 6, 2);
        px(ctx, '#e8c33f', 8, 5, 2, 4);
        break;
      case 'cape':
        px(ctx, '#7a1f2c', 4, 3, 10, 13);
        px(ctx, '#a32c3c', 5, 3, 4, 12);
        px(ctx, '#e8c33f', 6, 2, 6, 2);
        break;
      case 'hat':
        partyhat(ctx, 1, 4, 15, 10);
        break;
      case 'foraging':
        px(ctx, '#4f8f3a', 8, 7, 1, 9);
        blob(ctx, '#7fa6e8', 8, 5, 4, 3);
        blob(ctx, '#ffe96b', 8, 5, 1, 1);
        blob(ctx, '#4f8f3a', 12, 11, 3, 1);
        break;
      case 'fishing':
        blob(ctx, '#6fa8c8', 8, 9, 6, 3);
        px(ctx, '#6fa8c8', 13, 6, 3, 7);
        px(ctx, '#d8ecf4', 4, 10, 7, 1);
        px(ctx, '#142028', 4, 8, 1, 1);
        break;
      case 'eye':
        blob(ctx, '#f4f0e0', 9, 9, 7, 4);
        blob(ctx, '#3a5fa8', 9, 9, 3, 3);
        blob(ctx, '#101010', 9, 9, 1, 1);
        break;
    }
  });
}

/** The arrow every person your age can still feel in their wrist. */
export function cursorSprite(): HTMLCanvasElement {
  return cached('cursor', 13, 19, (ctx) => {
    const rows = ['#', '##', '#o#', '#oo#', '#ooo#', '#oooo#', '#ooooo#', '#oooooo#', '#ooooooo#', '#oooo#####', '#oo#oo#', '#o##oo#', '##  #oo#', '#   #oo#', '     #oo#', '     ###'];
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '#') px(ctx, '#14100a', x, y);
      else if (c === 'o') px(ctx, y < 6 ? '#fff6c8' : '#ffe06a', x, y);
    }));
  });
}
