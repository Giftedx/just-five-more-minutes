/**
 * Whatever he buys in Mudwick, he has made by the following evening. The
 * materials are not his.
 */
import * as THREE from 'three';
import type { GearId } from '../mmo/sim/types';
import { box, cylinder, Kit, lathe, mat } from './kit';
import { proxyBox, type Hotspot, type RoomWorld } from './room';

/** Tissue paper, one size, fits nobody. */
export function paperHat(): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(0.112, 0.104, 0.085, 32, 1, true);
  const p = geo.attributes['position'] as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i));
    const crease = 1 + Math.sin(a * 5) * 0.012;
    // Points, for authority.
    if (p.getY(i) > 0) p.setY(i, p.getY(i) + (Math.round((a / Math.PI) * 16) % 2 ? 0.034 : -0.012));
    p.setX(i, p.getX(i) * crease);
    p.setZ(i, p.getZ(i) * crease);
  }
  geo.computeVertexNormals();
  const hat = new THREE.Mesh(geo, mat('#7b3fae', { roughness: 0.85, side: THREE.DoubleSide }));
  hat.castShadow = true;
  return hat;
}

export function buildKeepsakes(room: RoomWorld, crt: THREE.Group, gear: readonly GearId[]): { spots: Hotspot[]; hat: THREE.Object3D | null } {
  const spots: Hotspot[] = [];
  let hat: THREE.Object3D | null = null;
  const spot = (id: GearId, name: string, size: readonly [number, number, number], at: readonly [number, number, number], parent: THREE.Object3D = room.root): void => {
    const proxy = proxyBox(...size, at);
    parent.add(proxy);
    spots.push({ id: `keep-${id}`, name, examine: `${id}Prop`, proxy });
  };
  const foil = mat('#cdd2d6', { roughness: 0.3, metalness: 0.12 });
  const card = mat('#b98d58', { roughness: 1 });
  const string = mat('#e6dcc4', { roughness: 1 });
  const stand = (kit: Kit, x: number, lean: number, twist: number): void => {
    const g = kit.build();
    g.position.set(x, 0.012, -1.86);
    g.rotation.set(-0.13, twist, lean);
    room.root.add(g);
  };

  if (gear.includes('sword')) {
    const k = new Kit();
    k.add(box(0.058, 0.56, 0.01, 0.003), foil, { at: [0, 0.37, 0] });
    k.add(box(0.041, 0.041, 0.0098, 0.002), foil, { at: [0, 0.09, 0], rot: [0, 0, Math.PI / 4] });
    k.add(box(0.2, 0.045, 0.022, 0.004), card, { at: [0, 0.68, 0] });
    k.add(box(0.034, 0.15, 0.02, 0.004), card, { at: [0, 0.77, 0] });
    for (let i = 0; i < 4; i++) k.add(box(0.038, 0.012, 0.024, 0.004), string, { at: [0, 0.725 + i * 0.03, 0], rot: [0, 0, 0.12] });
    // He ran out of foil near the middle and carried on in spirit.
    k.add(box(0.0585, 0.07, 0.0104, 0.002), card, { at: [0, 0.44, 0] });
    stand(k, -0.8, 0.07, 0.1);
    spot('sword', 'Bronze Sword', [0.24, 0.86, 0.14], [-0.82, 0.43, -1.88]);
  }
  if (gear.includes('axe')) {
    const k = new Kit();
    for (const [x, y] of [[-0.006, 0.12], [0.006, 0.23], [-0.004, 0.34], [0.004, 0.45]] as const) k.add(box(0.017, 0.15, 0.005, 0.002), card, { at: [x, y, (y * 10) % 1 > 0.4 ? 0.004 : 0], rot: [0, 0, x * 4] });
    for (const y of [0.18, 0.29, 0.4]) k.add(box(0.024, 0.02, 0.014, 0.003), string, { at: [0, y, 0.002] });
    k.add(box(0.12, 0.1, 0.009, 0.003), foil, { at: [0.05, 0.47, 0.004], rot: [0, 0, 0.06] });
    k.add(cylinder(0.075, 0.075, 0.0085, 24), foil, { at: [0.09, 0.473, 0.004], rot: [Math.PI / 2, 0, 0], scale: [0.6, 1, 1] });
    stand(k, -0.52, -0.05, -0.15);
    spot('axe', 'Iron Hatchet', [0.24, 0.58, 0.14], [-0.47, 0.29, -1.88]);
  }
  if (gear.includes('shield')) {
    const k = new Kit();
    const gloss = mat('#e9f0ee', { roughness: 0.3 });
    k.add(box(0.36, 0.5, 0.018, 0.004), gloss, { at: [0, 0.25, 0] });
    k.add(box(0.27, 0.41, 0.018, 0.004), gloss, { at: [0, 0.25, 0.006] });
    k.add(cylinder(0.014, 0.014, 0.02), mat('#c8a040', { roughness: 0.35, metalness: 0.7 }), { at: [0.155, 0.27, 0.018], rot: [Math.PI / 2, 0, 0] });
    for (const y of [0.1, 0.4]) k.add(box(0.02, 0.05, 0.022, 0.002), foil, { at: [-0.175, y, 0] });
    // The crest is a goblin, or a frog, or a self-portrait.
    const ink = mat('#3f7a34', { roughness: 0.9 });
    k.add(cylinder(0.062, 0.062, 0.003, 28), ink, { at: [0, 0.27, 0.0165], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.86] });
    for (const s of [-1, 1]) {
      k.add(box(0.07, 0.022, 0.003, 0.001), ink, { at: [s * 0.075, 0.285, 0.0163], rot: [0, 0, s * 0.35] });
      k.add(cylinder(0.011, 0.011, 0.004, 14), mat('#f4e24a'), { at: [s * 0.024, 0.283, 0.018], rot: [Math.PI / 2, 0, 0] });
    }
    stand(k, -0.16, 0, -0.06);
    spot('shield', 'Wooden Shield', [0.38, 0.54, 0.12], [-0.16, 0.27, -1.87]);
  }
  if (gear.includes('cape')) {
    // Draped over the back of the chair, where a hero would leave it.
    const geo = new THREE.PlaneGeometry(0.39, 1, 24, 30);
    const p = geo.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const s = (0.5 - p.getY(i)) * 0.8;
      const over = 0.16;
      const wave = Math.sin(x * 34) * 0.007 * Math.min(1, Math.abs(s - over) * 5);
      if (s < over) p.setXYZ(i, x, 1.072 - (over - s), 0.222 + (over - s) * -0.12 + wave - 0.03);
      else p.setXYZ(i, x * (1 + (s - over) * 0.16), 1.072 - (s - over) * 0.97, 0.292 + (s - over) * 0.02 + wave);
    }
    geo.computeVertexNormals();
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#e9e2d2';
    ctx.fillRect(0, 0, 64, 160);
    ctx.fillStyle = '#a8324a';
    for (const [y, h] of [[128, 4], [136, 10], [150, 4]] as const) ctx.fillRect(0, y, 64, h);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const towel = new THREE.Mesh(geo, mat('#ffffff', { map, roughness: 1, side: THREE.DoubleSide }));
    towel.castShadow = towel.receiveShadow = true;
    room.chair.add(towel);
    // A nappy pin. Not to be discussed.
    const pin = new Kit();
    pin.add(lathe([[0, 0], [0.009, 0.002], [0.009, 0.006], [0, 0.008]], 14), mat('#5a9ad0', { roughness: 0.4 }), { at: [0.13, 0.98, 0.3], rot: [Math.PI / 2, 0, 0] });
    room.chair.add(pin.build());
    spot('cape', 'Cape of Mild Renown', [0.42, 0.66, 0.05], [0, 0.78, 0.33], room.chair);
  }
  if (gear.includes('hat')) {
    hat = paperHat();
    hat.position.set(0.085, 0.215, -0.13);
    hat.rotation.set(0.06, 0.4, -0.12);
    crt.add(hat);
    spot('hat', 'Purple Paper Hat', [0.23, 0.12, 0.22], [0.085, 0.22, -0.13], crt);
  }
  return { spots, hat };
}
