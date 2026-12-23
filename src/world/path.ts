/**
 * He has been clicking on places to walk to them for so long that it works
 * up here as well. The bedroom has tiles; they are ten centimetres across
 * and nobody else can see them.
 */
export interface Collider { x0: number; x1: number; z0: number; z1: number }
export interface Spot { x: number; z: number }

const TILE = 0.1;
/** How far the carpet goes, from the middle. */
export const FLOOR = { x: 2.5, z: 2 } as const;
const COLS = Math.round((FLOOR.x * 2) / TILE);
const ROWS = Math.round((FLOOR.z * 2) / TILE);
const RADIUS = 0.2;
/** Shoulders, and a bit for luck, so that he never has to brush past anything. */
const CLEAR = 0.215;

const tile = (i: number): Spot => ({ x: ((i % COLS) + 0.5) * TILE - FLOOR.x, z: (Math.floor(i / COLS) + 0.5) * TILE - FLOOR.z });

/** Where he ends up, having tried to stand there. */
export function pushOut(x: number, z: number, colliders: readonly Collider[]): { x: number; z: number } {
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      const nx = Math.max(c.x0, Math.min(c.x1, x));
      const nz = Math.max(c.z0, Math.min(c.z1, z));
      const dx = x - nx;
      const dz = z - nz;
      const d = Math.hypot(dx, dz);
      if (d >= RADIUS) continue;
      if (d > 1e-5) {
        x = nx + (dx / d) * RADIUS;
        z = nz + (dz / d) * RADIUS;
      } else {
        const exits = [x - c.x0 + RADIUS, c.x1 - x + RADIUS, z - c.z0 + RADIUS, c.z1 - z + RADIUS];
        const least = exits.indexOf(Math.min(...exits));
        if (least === 0) x = c.x0 - RADIUS;
        else if (least === 1) x = c.x1 + RADIUS;
        else if (least === 2) z = c.z0 - RADIUS;
        else z = c.z1 + RADIUS;
      }
    }
  }
  // Walls. There is a landing out there, and he is not to be on it.
  const wall = (v: number, half: number): number => Math.max(RADIUS - half, Math.min(half - RADIUS, v));
  return { x: wall(x, FLOOR.x), z: wall(z, FLOOR.z) };
}

const free = (x: number, z: number, colliders: readonly Collider[]): boolean =>
  Math.abs(x) <= FLOOR.x - CLEAR && Math.abs(z) <= FLOOR.z - CLEAR && colliders.every((c) => {
    const dx = x - Math.max(c.x0, Math.min(c.x1, x));
    const dz = z - Math.max(c.z0, Math.min(c.z1, z));
    return dx * dx + dz * dz >= CLEAR * CLEAR;
  });

/** Where a dropped thing ends up. Under the furniture is where they go, and nobody has ever got one back. */
export function rollOut(p: Spot, colliders: readonly Collider[]): Spot {
  const lost = colliders.some((c) => Math.hypot(p.x - Math.max(c.x0, Math.min(c.x1, p.x)), p.z - Math.max(c.z0, Math.min(c.z1, p.z))) < 0.16);
  let best = p;
  let least = Infinity;
  if (lost) for (let i = 0; i < COLS * ROWS; i++) {
    const q = tile(i);
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < least && free(q.x, q.z, colliders)) [best, least] = [q, d];
  }
  return best;
}

/** Could he walk it without looking? */
function clear(a: Spot, b: Spot, colliders: readonly Collider[]): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.04);
  for (let i = 1; i <= steps; i++) if (!free(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps, colliders)) return false;
  return true;
}

/**
 * The shortest way to anywhere within `reach` of a place, as a few straight
 * lines. Null is "I can't reach that!".
 */
export function wayTo(from: Spot, to: Spot, reach: number, colliders: readonly Collider[]): Spot[] | null {
  const close = (p: Spot): boolean => Math.hypot(p.x - to.x, p.z - to.z) <= reach;
  if (close(from)) return [];
  const cell = (v: number, half: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor((v + half) / TILE)));
  const start = cell(from.z, FLOOR.z, ROWS) * COLS + cell(from.x, FLOOR.x, COLS);
  const cost = new Float32Array(COLS * ROWS).fill(Infinity);
  const came = new Int32Array(COLS * ROWS).fill(-1);
  const open = [start];
  const roomy = new Map<number, boolean>();
  cost[start] = 0;
  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (cost[open[i]!]! < cost[open[best]!]!) best = i;
    const here = open.splice(best, 1)[0]!;
    const p = tile(here);
    if (here !== start && close(p)) {
      const steps: Spot[] = [];
      for (let i = here; i !== start; i = came[i]!) steps.unshift(tile(i));
      // Nobody walks in tiles. Cut every corner that can be cut.
      const way: Spot[] = [];
      for (let i = 0, last: Spot = from; i < steps.length;) {
        let far = steps.length - 1;
        while (far > i && !clear(last, steps[far]!, colliders)) far--;
        way.push((last = steps[far]!));
        i = far + 1;
      }
      return way;
    }
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const col = (here % COLS) + dx;
      const row = Math.floor(here / COLS) + dz;
      const next = row * COLS + col;
      if ((!dx && !dz) || col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
      const q = tile(next);
      // If somebody has backed him into a corner, he may squeeze out of it. He may not squeeze in.
      const tight = !free(q.x, q.z, colliders);
      if (tight && (roomy.get(here) ?? free(p.x, p.z, colliders))) continue;
      const c = cost[here]! + Math.hypot(dx, dz) * (tight ? 20 : 1);
      if (c >= cost[next]! - 1e-3) continue;
      roomy.set(next, !tight);
      if (cost[next] === Infinity) open.push(next);
      cost[next] = c;
      came[next] = here;
    }
  }
  return null;
}
