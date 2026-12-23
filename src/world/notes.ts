/**
 * Mum's side of the interface. A Post-it is seventy-six millimetres across.
 * So, by a coincidence she did not plan and does not regret, is the minimap.
 */
import * as THREE from 'three';
import type { ChoreId } from '../director/director';
import { SCREEN_W } from '../mmo/client/screens';
import { GLASS_W, type Crt } from './crt';
import { mat } from './kit';
import { DESK_TOP, proxyBox, type Hotspot } from './room';

const SIZE = 0.074;
const PX = (SIZE / GLASS_W) * SCREEN_W;
/** Right over the map; then right over the interesting bit. */
const PLACES = [{ x: 452, y: 60, tilt: -0.05 }, { x: 306, y: 62, tilt: 0.09 }] as const;
const PAPER = ['#f6e465', '#f59ab4'] as const;
const PRESS = 0.22;
const FALL = 1.05;

export interface Note {
  chore: ChoreId;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  spot: Hotspot;
  stuck: boolean;
  place: (typeof PLACES)[number];
  t: number;
  from: THREE.Vector3 | null;
}

function paper(lines: readonly string[], color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 256);
  const shade = ctx.createLinearGradient(0, 0, 0, 256);
  shade.addColorStop(0, 'rgba(90,60,0,0.2)');
  shade.addColorStop(0.16, 'rgba(90,60,0,0)');
  shade.addColorStop(1, 'rgba(255,255,255,0.18)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#1f3f8a';
  ctx.textAlign = 'center';
  ctx.translate(128, 0);
  ctx.rotate(-0.03);
  const [head = '', ...rest] = lines;
  const fit = (text: string, size: number): void => {
    ctx.font = `${size}px 'Patrick Hand', 'Comic Sans MS', cursive`;
    const w = ctx.measureText(text).width;
    if (w > 226) ctx.font = `${Math.floor((size * 226) / w)}px 'Patrick Hand', 'Comic Sans MS', cursive`;
  };
  fit(head, 74);
  ctx.fillText(head, 0, 88);
  ctx.fillRect(-ctx.measureText(head).width / 2, 98, ctx.measureText(head).width, 4);
  rest.forEach((line, i) => {
    fit(line, 45);
    ctx.fillText(line, 0, 152 + i * 50);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Notes {
  readonly list: Note[] = [];

  constructor(private readonly crt: Crt, private readonly room: THREE.Object3D) {
    // Her handwriting has to be here before she is.
    void document.fonts?.load("40px 'Patrick Hand'").catch(() => undefined);
  }

  stick(chore: ChoreId, lines: readonly string[]): Note {
    const i = this.list.length;
    const place = PLACES[i % PLACES.length]!;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, 10, 10);
    const p = geo.attributes['position'] as THREE.BufferAttribute;
    for (let v = 0; v < p.count; v++) {
      const down = 0.5 - p.getY(v) / SIZE;
      // Only the top edge is sticky. The bottom has ideas.
      p.setZ(v, 0.0012 + Math.max(0, down - 0.3) ** 2 * (0.018 + (p.getX(v) / SIZE) * 0.012));
    }
    geo.computeVertexNormals();
    const map = paper(lines, PAPER[i % PAPER.length]!);
    // Backlit by a goblin. The low alpha keeps it mostly out of the film
    // grade, so it stays legible however little bedroom he can see.
    const mesh = new THREE.Mesh(geo, mat('#ffffff', {
      map, roughness: 0.95, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.3,
      transparent: true, blending: THREE.NoBlending, opacity: 0.3,
    }));
    this.crt.pointAt(place.x, place.y, mesh.position);
    mesh.rotation.z = place.tilt;
    const proxy = proxyBox(SIZE, SIZE, 0.012, [0, 0, 0.006]);
    mesh.add(proxy);
    this.crt.glass.add(mesh);
    const note: Note = { chore, mesh, place, stuck: true, t: 0, from: null, spot: { id: `note-${i}`, name: 'Note', examine: 'note', proxy } };
    this.list.push(note);
    return note;
  }

  /** Where the next one is going, in the world. */
  next(): THREE.Vector3 {
    const { x, y } = PLACES[this.list.length % PLACES.length]!;
    return this.crt.glass.localToWorld(this.crt.pointAt(x, y, new THREE.Vector3()));
  }

  /** Whatever is stuck to the glass in front of this pixel. */
  over(p: { x: number; y: number }): Note | null {
    return this.list.find((n) => n.stuck && Math.abs(p.x - n.place.x) < PX / 2 && Math.abs(p.y - n.place.y) < PX / 2) ?? null;
  }

  peel(note: Note): void {
    if (!note.stuck) return;
    note.stuck = false;
    note.t = 0;
    this.room.attach(note.mesh);
    note.from = note.mesh.position.clone();
    note.mesh.material.emissiveIntensity = 0;
    note.mesh.material.opacity = 1;
  }

  /** `power` is how much monitor there is behind the paper. */
  update(dt: number, power: number): void {
    this.list.forEach((n, i) => {
      n.t += dt;
      const { mesh, from } = n;
      if (n.stuck) {
        const k = Math.min(1, n.t / PRESS);
        this.crt.pointAt(n.place.x, n.place.y, mesh.position).z += (1 - k) ** 2 * 0.05;
        mesh.material.emissiveIntensity = 0.3 * power;
        return;
      }
      if (!from || n.t > FALL + 0.1) return;
      // Leaves, notes and excuses all come down the same way.
      const k = Math.min(1, n.t / FALL);
      const swing = Math.sin(k * 9) * (1 - k);
      mesh.position.set(
        from.x + (0.7 + i * 0.3 - from.x) * k + swing * 0.05,
        from.y + (DESK_TOP + 0.03 - from.y) * k * k,
        from.z + (-1.24 + i * 0.03 - from.z) * Math.min(1, k * 1.6),
      );
      mesh.rotation.set((-Math.PI / 2) * Math.min(1, k * 1.4) + swing * 0.5, 0, n.place.tilt + (0.5 - i) * k + swing * 0.4);
    });
  }
}
