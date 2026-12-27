/**
 * Mike's bedroom, October 2004, ten to six. West-facing sort of light,
 * pine-effect everything, and a computer with its own gravity.
 */
import * as THREE from 'three';
import type { ExamineId } from '../dialogue/examine';
import { ball, box, capsule, cylinder, Kit, lathe, mat, tube, upright, type Vec3 } from './kit';
import { drySocks, football } from './kitbag';
import { FLOOR, type Collider } from './path';
import * as tex from './textures';
import { buildOutside, gust, WEEK_WEATHER, type Outside } from './weather';

export const ROOM = { ...FLOOR, h: 2.42 } as const;
export const DOOR = { x: -0.8, z: 2, w: 0.82, h: 2.02 } as const;
export const DESK_TOP = 0.76;
export const CRT_AT: Vec3 = [0.9, 1.045, -1.5];
export const HALL_Z = 3.5;

/** Something the crosshair can land on. */
export interface Hotspot {
  id: string;
  name: string;
  examine: ExamineId;
  proxy: THREE.Mesh;
}

export interface RoomWorld {
  root: THREE.Group;
  colliders: Collider[];
  hotspots: Hotspot[];
  door: THREE.Group;
  chair: THREE.Group;
  mouse: THREE.Group;
  /** Each side 0 = burrow, 1 = daylight. */
  curtains: { set(left: number, right: number): void; target(side: 0 | 1): THREE.Mesh };
  /** 0 = made, 1 = lost an argument. */
  setBedMess(m: number): void;
  sun: THREE.DirectionalLight;
  hall: THREE.SpotLight;
  bigLight: THREE.PointLight;
  deskLamp: THREE.SpotLight;
  setTime(dusk: number, curtainOpen: number): void;
  setBigLight(on: number): void;
  setDeskLamp(on: number): void;
  setHall(on: number): void;
  setClock(text: string): void;
  phone: THREE.Group | null;
  outside: Outside;
  tick(timeS: number, dt: number): void;
}

const invisible = new THREE.MeshBasicMaterial({ visible: false });

export function proxyBox(w: number, h: number, d: number, at: Vec3): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), invisible);
  m.position.set(...at);
  return m;
}

export function buildCurtains(root: THREE.Group, centre: number, fabric: THREE.Material): RoomWorld['curtains'] {
  const drop = 1.31, width = 0.81;
  const curtain = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(1, drop, 56, 8);
    const p = geo.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5;
      const fold = Math.sin(u * Math.PI * 12);
      p.setZ(i, fold * (0.023 - p.getY(i) * 0.009));
      p.setX(i, side * u);
      p.setY(i, p.getY(i) - 0.014 * fold * fold * (0.67 - p.getY(i)));
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, fabric);
    m.rotation.y = -Math.PI / 2;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    // Each panel runs inwards from the end of the rail, in front of the plant and the mug.
    g.position.set(2.296 + side * 0.004, 1.52, centre - side * 0.8);
    root.add(g);
    return g;
  };
  const leftCurtain = curtain(1);
  const rightCurtain = curtain(-1);
  return {
    set: (left: number, right: number): void => {
      leftCurtain.scale.z = width - 0.59 * left;
      rightCurtain.scale.z = width - 0.59 * right;
    },
    target(side) {
      const { x, y, z } = (side ? rightCurtain : leftCurtain).position;
      return proxyBox(0.08, drop, width, [x, y, (z + centre) / 2]);
    },
  };
}

/** Stops to breathe before each piece of furniture. */
export function* buildRoom(opts: { night: number; phone: boolean; curtainsClosed: boolean; bedUnmade: boolean; day?: number }): Generator<void, RoomWorld> {
  const root = new THREE.Group();
  const colliders: Collider[] = [];
  const hotspots: Hotspot[] = [];
  const spot = (id: string, name: string, examine: ExamineId, size: Vec3, at: Vec3): Hotspot => {
    const proxy = proxyBox(...size, at);
    root.add(proxy);
    const h: Hotspot = { id, name, examine, proxy };
    hotspots.push(h);
    return h;
  };
  const solid = (x: number, z: number, w: number, d: number): void => {
    colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  };

  // ----- materials
  const M = {
    wall: mat('#ffffff', { map: tex.wall(), roughness: 0.95 }),
    ceiling: mat('#efe8d8', { roughness: 1 }),
    carpet: mat('#ffffff', { map: tex.carpet(), roughness: 1 }),
    gloss: mat('#efeadd', { roughness: 0.48 }),
    pine: mat('#ffffff', { map: tex.wood('#c89059', '#754127', [1, 1]), roughness: 0.48 }),
    pineDark: mat('#ffffff', { map: tex.wood('#a86e38', '#5f3818', [1, 1]), roughness: 0.55 }),
    black: mat('#1b1b1e', { roughness: 0.5 }),
    chrome: mat('#c8d0dc', { roughness: 0.27, metalness: 0.54 }),
    cream: mat('#cfc5ae', { roughness: 0.6 }),
    fabricBlue: mat('#34486e', { roughness: 1 }),
    white: mat('#f3efe6', { roughness: 0.9 }),
    red: mat('#c7412f', { roughness: 0.31 }),
    brass: mat('#c8a040', { roughness: 0.35, metalness: 0.7 }),
    leaf: mat('#4a8f3c', { roughness: 0.9, side: THREE.DoubleSide }),
    terracotta: mat('#a8583a', { roughness: 0.9 }),
    wicker: mat('#b08850', { roughness: 0.95 }),
  };

  yield;
  // ----- shell. Walls have thickness, so the sun can only come in the window.
  // Everything nailed down is one piece of furniture, as far as the graphics
  // card is concerned. Anything that ever moves gets its own kit.
  const still = new Kit();
  const shell = new Kit();
  const T = 0.12;
  const { x: X, z: Z, h: H } = ROOM;
  shell.add(box(X * 2 + T * 2, H + 0.2, T, 0), M.wall, { at: [0, H / 2, -Z - T / 2] });
  shell.add(box(T, H + 0.2, Z * 2 + T * 2, 0), M.wall, { at: [-X - T / 2, H / 2, 0] });
  const win = { z: 0.4, w: 1.34, y0: 0.98, y1: 2.1 };
  const wz0 = win.z - win.w / 2;
  const wz1 = win.z + win.w / 2;
  shell.add(box(T, win.y0 + 0.1, Z * 2 + T * 2, 0), M.wall, { at: [X + T / 2, win.y0 / 2 - 0.05, 0] });
  shell.add(box(T, H - win.y1 + 0.1, Z * 2 + T * 2, 0), M.wall, { at: [X + T / 2, (H + win.y1) / 2 + 0.05, 0] });
  shell.add(box(T - 0.004, win.y1 - win.y0 + 0.04, wz0 + Z, 0), M.wall, { at: [X + T / 2, (win.y0 + win.y1) / 2, (wz0 - Z) / 2] });
  shell.add(box(T - 0.004, win.y1 - win.y0 + 0.04, Z - wz1, 0), M.wall, { at: [X + T / 2, (win.y0 + win.y1) / 2, (wz1 + Z) / 2] });
  const dx0 = DOOR.x - DOOR.w / 2;
  const dx1 = DOOR.x + DOOR.w / 2;
  shell.add(box(dx0 + X, H + 0.2, T, 0), M.wall, { at: [(dx0 - X) / 2, H / 2, Z + T / 2] });
  shell.add(box(X - dx1, H + 0.2, T, 0), M.wall, { at: [(dx1 + X) / 2, H / 2, Z + T / 2] });
  shell.add(box(DOOR.w + 0.04, H - DOOR.h + 0.1, T - 0.004, 0), M.wall, { at: [DOOR.x, (H + DOOR.h) / 2 + 0.05, Z + T / 2] });
  still.join(shell);
  // Shadow maps leak a hairline of sunset into the corners, where one wall's
  // shadow starts exactly where the next wall does. A lining inside the
  // sunny wall starts it early.
  const lining = new Kit();
  const dark = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const lx = X + T * 0.6;
  for (const [h, d, y, z] of [
    [win.y0 + 0.1, Z * 2 + T * 2, win.y0 / 2 - 0.05, 0], [H - win.y1 + 0.1, Z * 2 + T * 2, (H + win.y1) / 2 + 0.05, 0],
    [win.y1 - win.y0 + 0.04, wz0 + Z + T, (win.y0 + win.y1) / 2, (wz0 - Z - T) / 2], [win.y1 - win.y0 + 0.04, Z + T - wz1, (win.y0 + win.y1) / 2, (wz1 + Z + T) / 2],
  ] as const) lining.add(box(0.02, h, d, 0), dark, { at: [lx, y, z] });
  still.join(lining);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(X * 2 + 0.2, Z * 2 + 0.2), M.carpet);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(X * 2 + 0.4, 0.1, Z * 2 + 0.4), M.ceiling);
  lid.position.y = H + 0.05;
  lid.castShadow = lid.receiveShadow = true;
  root.add(lid);

  const trim = new Kit();
  const skirt = (w: number, d: number, x: number, z: number): void => void trim.add(box(w, 0.11, d, 0.006), M.gloss, { at: [x, 0.055, z] });
  skirt(X * 2, 0.02, 0, -Z + 0.01);
  skirt(0.02, Z * 2, -X + 0.01, 0);
  skirt(0.02, Z * 2, X - 0.01, 0);
  skirt(dx0 + X - 0.06, 0.02, (dx0 - 0.06 - X) / 2, Z - 0.01);
  skirt(X - dx1 - 0.06, 0.02, (dx1 + 0.06 + X) / 2, Z - 0.01);
  for (const [w, d, x, z] of [[X * 2, 0.05, 0, -Z + 0.025], [X * 2, 0.05, 0, Z - 0.025], [0.05, Z * 2, -X + 0.025, 0], [0.05, Z * 2, X - 0.025, 0]] as const) {
    trim.add(box(w, 0.05, d, 0.02), M.gloss, { at: [x, H - 0.021, z] });
  }
  // door frame
  trim.add(box(0.07, DOOR.h + 0.07, 0.17, 0.008), M.gloss, { at: [dx0 - 0.03, DOOR.h / 2 + 0.03, Z + 0.05] });
  trim.add(box(0.07, DOOR.h + 0.07, 0.17, 0.008), M.gloss, { at: [dx1 + 0.03, DOOR.h / 2 + 0.03, Z + 0.05] });
  trim.add(box(DOOR.w + 0.13, 0.07, 0.17, 0.008), M.gloss, { at: [DOOR.x, DOOR.h + 0.035, Z + 0.05] });
  // window frame, glazing bars and sill
  const wx = X + 0.03;
  for (const [h, d, y, z] of [
    [0.06, win.w, win.y0 + 0.03, win.z], [0.06, win.w, win.y1 - 0.03, win.z],
    [win.y1 - win.y0, 0.06, (win.y0 + win.y1) / 2, wz0 + 0.03], [win.y1 - win.y0, 0.06, (win.y0 + win.y1) / 2, wz1 - 0.03],
  ] as const) trim.add(box(0.13, h, d, 0.006), M.gloss, { at: [X + T / 2, y, z] });
  for (const [h, d, y, z] of [
    [win.y1 - win.y0, 0.045, (win.y0 + win.y1) / 2, win.z], [0.035, win.w, win.y1 - 0.34, win.z],
  ] as const) trim.add(box(0.05, h, d, 0.006), M.gloss, { at: [wx, y, z] });
  trim.add(box(0.2, 0.035, win.w + 0.16, 0.01), M.gloss, { at: [X - 0.06, win.y0 - 0.017, win.z] });
  still.join(trim);

  yield;
  // ----- outside
  const weather = WEEK_WEATHER[opts.day ?? opts.night]!;
  const outside = buildOutside(weather, { w: win.w, h: win.y1 - win.y0 });
  const { sky, pane } = outside;
  sky.position.set(X + 0.06, (win.y0 + win.y1) / 2, win.z);
  root.add(sky);
  if (pane) {
    pane.position.set(X + 0.045, (win.y0 + win.y1) / 2, win.z);
    pane.rotation.y = -Math.PI / 2;
    root.add(pane);
  }

  // ----- landing
  const hallKit = new Kit();
  const hallWall = mat('#e7cfa2', { roughness: 0.95 });
  hallKit.add(box(3, H + 0.2, 0.1, 0), hallWall, { at: [DOOR.x, H / 2, HALL_Z + 0.05] });
  hallKit.add(box(0.1, H + 0.2, 1.6, 0), hallWall, { at: [DOOR.x - 1.3, H / 2, 2.9] });
  hallKit.add(box(0.1, H + 0.2, 1.6, 0), hallWall, { at: [DOOR.x + 1.3, H / 2, 2.9] });
  hallKit.add(box(3, 0.1, 1.7, 0), mat('#8c5a48', { roughness: 1 }), { at: [DOOR.x, -0.05, 2.85] });
  hallKit.add(box(3, 0.1, 1.7, 0), M.ceiling, { at: [DOOR.x, H + 0.05, 2.85] });
  hallKit.add(box(2.6, 0.06, 0.05, 0.02), M.gloss, { at: [DOOR.x, 0.9, HALL_Z - 0.03] });
  // Him, mostly. Look at which way he is facing.
  const gallery = [[-1.17, 1.55, 0.3, 0.38], [-0.62, 1.62, 0.24, 0.24], [-0.27, 1.47, 0.2, 0.28]] as const;
  for (const [x, y, w, h] of gallery) hallKit.add(box(w + 0.05, h + 0.05, 0.02, 0.004), M.pineDark, { at: [x, y, HALL_Z - 0.02] });
  still.join(hallKit);

  yield;
  // ----- the door itself, hinged on the right
  const door = new THREE.Group();
  door.position.set(dx1 - 0.005, 0, Z + 0.075);
  const doorKit = new Kit();
  const dw = DOOR.w - 0.02;
  doorKit.add(box(dw, DOOR.h - 0.02, 0.04, 0.004), M.gloss, { at: [-dw / 2, DOOR.h / 2, 0] });
  for (const [px, py, pw, ph] of [[-0.22, 1.42, 0.27, 0.86], [-0.58, 1.42, 0.27, 0.86], [-0.22, 0.5, 0.27, 0.62], [-0.58, 0.5, 0.27, 0.62]] as const) {
    for (const side of [-1, 1]) {
      doorKit.add(box(pw, ph, 0.012, 0.005), M.gloss, { at: [px, py, side * 0.021] });
      doorKit.add(box(pw - 0.07, ph - 0.07, 0.012, 0.005), M.gloss, { at: [px, py, side * 0.026] });
    }
  }
  for (const side of [-1, 1]) {
    doorKit.add(ball(0.026), M.brass, { at: [-dw + 0.06, 1, side * 0.062], scale: [1, 1, 0.8] });
    doorKit.add(cylinder(0.011, 0.011, 0.05), M.brass, { at: [-dw + 0.06, 1, side * 0.035], rot: [Math.PI / 2, 0, 0] });
  }
  door.add(doorKit.build());
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.22), mat('#fff', { map: tex.keepOut(), roughness: 0.6 }));
  sign.position.set(-dw / 2, 1.62, 0.034);
  sign.rotation.z = 0.04;
  door.add(sign);
  // His dressing gown hangs on the inside, haunting everyone equally.
  const gown = new Kit();
  gown.add(lathe([[0.02, 0.2], [0.08, 0.17], [0.13, 0.05], [0.15, -0.3], [0.17, -0.62], [0, -0.62]], 14), mat('#7a3a46', { roughness: 1 }), { scale: [1, 1, 0.42] });
  gown.add(capsule(0.04, 0.38), mat('#7a3a46', { roughness: 1 }), { at: [-0.14, -0.1, 0.01], rot: [0, 0, -0.16] });
  gown.add(capsule(0.04, 0.38), mat('#7a3a46', { roughness: 1 }), { at: [0.14, -0.1, 0.01], rot: [0, 0, 0.16] });
  gown.add(box(0.27, 0.03, 0.03, 0.01), mat('#d8b8a0', { roughness: 1 }), { at: [0, -0.16, -0.055] });
  gown.add(cylinder(0.008, 0.008, 0.06), M.brass, { at: [0, 0.2, 0.03], rot: [Math.PI / 2, 0, 0] });
  const gownG = gown.build();
  gownG.position.set(-dw / 2 + 0.1, 1.52, -0.112);
  door.add(gownG);
  root.add(door);
  spot('door', 'Door', 'door', [DOOR.w, DOOR.h, 0.1], [DOOR.x, DOOR.h / 2, Z + 0.05]);
  solid(DOOR.x, Z + 0.2, 1.2, 0.4);

  yield;
  // ----- desk
  const desk = new Kit();
  desk.add(box(1.66, 0.035, 0.74, 0.008), M.pine, { at: [0.9, DESK_TOP - 0.018, -1.6] });
  for (const x of [0.09, 1.71]) desk.add(box(0.03, DESK_TOP - 0.03, 0.68, 0.004), M.pine, { at: [x, (DESK_TOP - 0.03) / 2, -1.6] });
  desk.add(box(1.6, 0.3, 0.02, 0.003), M.pineDark, { at: [0.9, DESK_TOP - 0.19, -1.9] });
  desk.add(box(0.42, 0.62, 0.62, 0.006), M.pine, { at: [1.47, 0.36, -1.62] });
  desk.add(box(1.64, .008, .006, 0), M.brass, { at: [.9, .741, -1.23] });
  for (const y of [0.55, 0.36, 0.17]) {
    for (const side of [-1, 1]) {
      desk.add(box(.329, .008, .006, 0), M.pine, { at: [1.47, y + side * .062, -1.294] });
      desk.add(box(.008, .122, .006, 0), M.pine, { at: [1.47 + side * .16, y, -1.294] });
    }
    desk.add(cylinder(.023, .023, .004, 14), M.brass, { at: [1.47, y, -1.294], rot: [Math.PI / 2, 0, 0] });
    desk.add(box(0.37, 0.165, 0.02, 0.006), M.pineDark, { at: [1.47, y, -1.305] });
    desk.add(ball(0.014), M.brass, { at: [1.47, y, -1.285] });
  }
  still.join(desk);
  solid(0.9, -1.62, 1.68, 0.72);
  spot('desk', 'Desk', 'desk', [1.66, 0.76, 0.7], [0.9, 0.37, -1.62]);

  // PC tower, on the floor, slowly inhaling the carpet
  const tower = new Kit();
  tower.add(box(0.19, 0.43, 0.44, 0.012), M.cream, { at: [0.26, 0.225, -1.6] });
  tower.add(box(0.15, 0.035, 0.01, 0.003), mat('#a99f88'), { at: [0.26, 0.38, -1.377] });
  tower.add(box(0.15, 0.035, 0.01, 0.003), mat('#a99f88'), { at: [0.26, 0.33, -1.377] });
  tower.add(box(0.138, 0.017, 0.003, 0), M.cream, { at: [0.26, 0.385, -1.371] });
  tower.add(box(0.095, 0.005, 0.003, 0), M.black, { at: [0.26, 0.334, -1.371] });
  for (const y of [0.32, 0.37]) tower.add(box(0.017, 0.005, 0.004, 0), M.gloss, { at: [0.32, y, -1.37] });
  tower.add(new THREE.TorusGeometry(0.018, 0.0035, 6, 24), M.chrome, { at: [0.26, 0.21, -1.378] });
  for (let i = 0; i < 11; i++) tower.add(box(0.002, 0.14, 0.006, 0), M.black, { at: [0.165, 0.15, -1.55 - i * 0.015] });
  tower.add(cylinder(0.014, 0.014, 0.012), M.cream, { at: [0.26, 0.21, -1.376], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 5; i++) tower.add(box(0.13, 0.004, 0.004, 0), M.black, { at: [0.26, 0.08 + i * 0.014, -1.378] });
  still.join(tower);
  const sticker = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.03), mat('#fff', { map: tex.plate('INTERNET READY', '#2f4a8a', '#ffe48a', 200, 56, 2) }));
  sticker.position.set(0.26, 0.275, -1.3765);
  root.add(sticker);
  const hdd = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.005, 0.004), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.9, 0.1) }));
  hdd.position.set(0.225, 0.245, -1.377);
  const pwr = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.005, 0.004), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.2, 0.4) }));
  pwr.position.set(0.295, 0.245, -1.377);
  root.add(hdd, pwr);
  spot('tower', 'Computer Tower', 'tower', [0.22, 0.46, 0.46], [0.26, 0.23, -1.6]);

  // keyboard, mouse, mat, modem, speakers
  const bits = new Kit();
  bits.add(box(0.43, 0.02, 0.15, 0.006), M.cream, { at: [0.86, DESK_TOP + 0.0145, -1.32], rot: [0.06, 0, 0] });
  bits.add(box(0.21, 0.004, 0.18, 0.002), M.fabricBlue, { at: [1.26, DESK_TOP + 0.002, -1.33] });
  bits.add(new THREE.PlaneGeometry(0.209, 0.179), mat('#fff', { map: tex.matPrint() }), { at: [1.26, DESK_TOP + 0.0044, -1.33], rot: [-Math.PI / 2, 0, 0] });
  bits.add(box(0.15, 0.035, 0.12, 0.008), M.black, { at: [0.3, DESK_TOP + 0.018, -1.8] });
  for (let i = 0; i < 9; i++) bits.add(box(0.005, 0.002, 0.066, 0), M.fabricBlue, { at: [0.252 + i * 0.012, DESK_TOP + 0.035, -1.8] });
  bits.add(tube([[1.26, DESK_TOP + 0.006, -1.38], [1.21, DESK_TOP + 0.003, -1.5], [1.16, DESK_TOP + 0.003, -1.66], [1.02, DESK_TOP + 0.003, -1.85]], 0.0022), M.black);
  bits.add(tube([[0.86, DESK_TOP + 0.006, -1.4], [0.83, DESK_TOP + 0.003, -1.52], [0.9, DESK_TOP + 0.003, -1.8]], 0.0022), M.black);
  bits.add(tube([[0.3, DESK_TOP + 0.02, -1.86], [0.1, 0.5, -1.96], [-0.4, 0.07, -1.965], [-1.2, 0.08, -1.965]], 0.003, 40), M.white);
  // homework: one sheet, one sentence, one doodle of a goblin
  bits.add(box(0.21, 0.004, 0.29, 0.001), M.white, { at: [1.52, DESK_TOP + 0.003, -1.45], rot: [0, 0.3, 0] });
  bits.add(new THREE.PlaneGeometry(0.209, 0.289), mat('#fff', { map: tex.homework() }), { at: [1.52, DESK_TOP + 0.0054, -1.45], rot: [-Math.PI / 2, 0, 0.3] });
  bits.add(cylinder(0.004, 0.004, 0.14, 8), mat('#2f4a8a', { roughness: 0.4 }), { at: [1.49, DESK_TOP + 0.01, -1.42], rot: [Math.PI / 2, 0, 0.9] });
  // Open top, rolled lip, and recessed base behind the pencils.
  bits.add(lathe([[0, -.05], [.036, -.05], [.04, .05], [.037, .05], [.033, -.045], [0, -.045]], 18), mat('#3a5fa8', { roughness: 0.5 }), { at: [1.63, DESK_TOP + 0.05, -1.76] });
  for (const y of [.018, .089]) bits.add(cylinder(.041, .041, .006, 18, true), M.cream, { at: [1.63, DESK_TOP + y, -1.76] });
  for (const [i, c] of ['#c02818', '#e8c33f', '#2f8a4a', '#1c1c22'].entries()) {
    bits.add(cylinder(0.004, 0.004, 0.16, 6), mat(c), { at: [1.615 + (i % 2) * 0.03, DESK_TOP + 0.11, -1.77 + (i >> 1) * 0.02], rot: [0.12 * (i - 1.5), 0, 0.15 * (i % 2 ? 1 : -1)] });
  }
  // Recessed paper cones with a silver cap and a brass volume knob.
  for (const x of [0.52, 1.28]) {
    bits.add(box(0.085, 0.19, 0.1, 0.012), M.cream, { at: [x, DESK_TOP + 0.095, -1.63] });
    bits.add(box(0.07, 0.137, 0.01, 0.004), mat('#393b46'), { at: [x, DESK_TOP + 0.109, -1.582] });
    bits.add(cylinder(0.031, 0.031, 0.006), M.black, { at: [x, DESK_TOP + 0.075, -1.577], rot: [Math.PI / 2, 0, 0] });
    bits.add(cylinder(0.015, 0.015, 0.006), M.black, { at: [x, DESK_TOP + 0.145, -1.577], rot: [Math.PI / 2, 0, 0] });
    bits.add(new THREE.TorusGeometry(0.016, 0.0015, 5, 16), M.brass, { at: [x, DESK_TOP + 0.145, -1.574] });
    bits.add(new THREE.TorusGeometry(0.024, 0.003, 5, 16), M.chrome, { at: [x, DESK_TOP + 0.075, -1.574] });
    bits.add(ball(0.011, 10, 6), M.chrome, { at: [x, DESK_TOP + 0.075, -1.575], scale: [1, 1, 0.5] });
    bits.add(cylinder(0.008, 0.008, 0.008, 10), M.brass, { at: [x, DESK_TOP + 0.023, -1.577], rot: [Math.PI / 2, 0, 0] });
  }
  // The caps and the well share one print and one draw. Map the labels
  // onto the raised faces in keyboard space before tilting the whole board.
  const keyboard = mat('#fff', { roughness: 0.65 });
  const keyPose = { at: [0.86, DESK_TOP + 0.0255, -1.32], rot: [-Math.PI / 2 + 0.06, 0, 0] } as const;
  bits.add(new THREE.PlaneGeometry(0.42, 0.142), keyboard, keyPose);
  keyboard.map = tex.keyboard((x, y, w) => {
    const cap = box(0.42 * w / 512, 0.142 * 26 / 176, 0.007, 0);
    const p = cap.attributes.position!;
    const uv = cap.attributes.uv!;
    for (let i = 0; i < p.count; i++) {
      const bevel = p.getZ(i) > 0 ? 0.001 : 0;
      const u = (x + (p.getX(i) > 0 ? w : 0)) / 512;
      const v = 1 - (y + (p.getY(i) > 0 ? 0 : 26)) / 176;
      uv.setXY(i, u, v);
      p.setXYZ(i, (u - 0.5) * 0.42 - Math.sign(p.getX(i)) * bevel, (v - 0.5) * 0.142 - Math.sign(p.getY(i)) * bevel, p.getZ(i) + 0.0035);
    }
    cap.computeVertexNormals();
    bits.add(cap, keyboard, keyPose);
  });
  still.join(bits);
  const link = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.8, 0.3) });
  for (let i = 0; i < 4; i++) still.add(box(0.006, 0.004, 0.003, 0), i === 3 ? M.leaf : link, { at: [0.255 + i * 0.022, DESK_TOP + 0.022, -1.739] });
  const mouse = new THREE.Group();
  const mouseKit = new Kit();
  // The mat supports the mouse. The lower half used to pass through the desk.
  mouseKit.add(cylinder(0.029, 0.027, 0.006), M.black, { scale: [1, 1, 1.68], at: [0, 0.001, 0] });
  mouseKit.add(new THREE.SphereGeometry(0.031, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2), M.cream, { scale: [0.95, 0.7, 1.6], at: [0, 0.004, 0] });
  mouseKit.add(tube([[0, 0.0259, 0], [0, 0.024, -0.02], [0, 0.017, -0.04], [0, 0.006, -0.049]], 0.001, 10), M.black);
  mouse.add(mouseKit.build());
  mouse.position.set(1.26, DESK_TOP + 0.006, -1.33);
  root.add(mouse);
  spot('keyboard', 'Keyboard', 'keyboard', [0.44, 0.04, 0.17], [0.86, DESK_TOP + 0.02, -1.32]);
  spot('mouse', 'Mouse', 'mouse', [0.2, 0.05, 0.18], [1.26, DESK_TOP + 0.02, -1.33]);
  spot('modem', 'Modem', 'modem', [0.17, 0.05, 0.14], [0.3, DESK_TOP + 0.02, -1.8]);

  // Wedge clock with the wrong time in the right colour.
  const clock = new Kit();
  clock.add(box(0.17, 0.065, 0.08, 0.01), M.black, { rot: [-0.15, 0, 0] });
  const clockG = clock.build();
  const clockCanvas = document.createElement('canvas');
  clockCanvas.width = 160;
  clockCanvas.height = 56;
  const clockTex = tex.toTexture(clockCanvas);
  const clockFace = new THREE.Mesh(new THREE.PlaneGeometry(0.145, 0.05), new THREE.MeshBasicMaterial({ map: clockTex, color: new THREE.Color(2.2, 2.2, 2.2) }));
  clockFace.position.set(0, 0.006, 0.0415);
  clockFace.rotation.x = -0.15;
  clockG.add(clockFace);
  const clockAt: Vec3 = [1.46, DESK_TOP + 0.036, -1.68];
  clockG.position.set(...clockAt);
  clockG.rotation.y = -0.5;
  root.add(clockG);
  spot('clock', 'Alarm Clock', 'clock', [0.19, 0.09, 0.12], clockAt).proxy.rotation.y = clockG.rotation.y;

  // The desk light has a spring-balanced arm and a brass collar on its base.
  const lampKit = new Kit();
  lampKit.add(cylinder(0.065, 0.072, 0.018), M.red, { at: [0, 0.009, 0] });
  lampKit.add(cylinder(.021, .023, .027, 14), M.brass, { at: [0, .03, -.004] });
  lampKit.add(cylinder(.006, .006, .258, 8), M.red, { at: [0, .14, -.006], rot: [-.24, 0, 0] });
  lampKit.add(cylinder(.005, .005, .194, 8), M.red, { at: [0, .345, .018], rot: [.95, 0, 0] });
  for (let i = 0; i < 11; i++) lampKit.add(cylinder(.011, .011, .004, 10), M.chrome, { at: [0, .067 + i * .007, .012 - i * .0017], rot: [-.24, 0, 0] });
  lampKit.add(cylinder(0.007, 0.007, 0.27, 10), M.chrome, { at: [0, 0.14, -0.03], rot: [-0.24, 0, 0] });
  lampKit.add(cylinder(0.007, 0.007, 0.22, 10), M.chrome, { at: [0, 0.32, 0.02], rot: [0.95, 0, 0] });
  lampKit.add(cylinder(0.016, 0.016, 0.028, 16), M.red, { at: [0, 0.264, -0.066], rot: [0, 0, Math.PI / 2] });
  lampKit.add(cylinder(0.008, 0.008, 0.032, 12), M.chrome, { at: [0, 0.264, -0.066], rot: [0, 0, Math.PI / 2] });
  lampKit.add(box(0.02, 0.012, 0.029, 0.003), M.black, { at: [0, 0.019, 0.026], rot: [0.17, 0, 0] });
  lampKit.add(new THREE.TorusGeometry(0.066, 0.003, 6, 32), M.brass, { at: [0, 0.337, 0.139], rot: [Math.PI / 2 - 0.35, 0, 0] });
  lampKit.add(lathe([[0.018, 0.05], [0.03, 0.045], [0.068, -0.04], [0.064, -0.04], [0.026, 0.04]], 24), M.red, { at: [0, 0.375, 0.125], rot: [-0.35, 0, 0] });
  const lampG = lampKit.build();
  lampG.position.set(0.24, DESK_TOP, -1.62);
  lampG.rotation.y = 0.6;
  root.add(lampG);
  const bulb = new THREE.Mesh(ball(0.024, 12, 8), new THREE.MeshBasicMaterial({ color: '#000' }));
  bulb.position.set(0, 0.354, 0.132);
  lampG.add(bulb);
  spot('lamp', 'Desk Lamp', 'lamp', [0.18, 0.44, 0.22], [0.29, DESK_TOP + 0.2, -1.56]);

  yield;
  // ----- north wall: shelf, corkboard, calendar, band
  const shelf = new Kit();
  shelf.add(box(1.3, 0.025, 0.21, 0.004), M.pine, { at: [0.95, 1.66, -1.89] });
  for (const x of [0.45, 1.45]) shelf.add(box(0.02, 0.12, 0.17, 0.003), M.pineDark, { at: [x, 1.59, -1.9] });
  let bx = 0.36;
  const spines = ['#8f3c50', '#2f5a7a', '#c8a040', '#4a8f3c', '#6e4a8c', '#b86a50', '#26221e', '#d8d0c0', '#2f7a7a'];
  spines.forEach((c, i) => {
    const w = 0.024 + ((i * 7) % 4) * 0.008;
    const h = 0.18 + ((i * 5) % 4) * 0.016;
    const lean = i === spines.length - 1 ? 0.3 : 0;
    shelf.add(box(w, h, 0.14, 0.003), mat(c, { roughness: 0.75 }), { at: [bx + w / 2 + (lean ? 0.035 : 0), 1.674 + h / 2 - (lean ? 0.004 : 0), -1.9], rot: [0, 0, lean] });
    if (!lean) for (const y of [0.02, h - 0.03]) shelf.add(box(w * 0.82, 0.006, 0.002, 0), M.cream, { at: [bx + w / 2, 1.674 + y, -1.83] });
    bx += w + 0.003;
  });
  // trophy, dinosaur-shaped something, football
  shelf.add(cylinder(0.03, 0.036, 0.03), M.black, { at: [0.86, 1.69, -1.88] });
  shelf.add(lathe([[0.006, 0], [0.006, 0.03], [0.03, 0.05], [0.036, 0.09], [0.03, 0.09], [0.022, 0.055]], 20), M.brass, { at: [0.86, 1.705, -1.88] });
  for (const s of [-1, 1]) shelf.add(new THREE.TorusGeometry(0.016, 0.0035, 6, 12), M.brass, { at: [0.86 + s * 0.043, 1.775, -1.88] });
  // A plastic stegosaurus, minus the spike that came off in the bath.
  shelf.add(ball(0.055, 12, 8), M.leaf, { at: [1.14, 1.745, -1.86], scale: [1.55, 1, 0.7] });
  shelf.add(ball(0.033, 10, 7), M.leaf, { at: [1.053, 1.726, -1.86], scale: [1.35, 0.8, 1] });
  shelf.add(cylinder(0.003, 0.022, 0.13, 8), M.leaf, { at: [1.26, 1.74, -1.86], rot: [0, 0, -1.42] });
  for (const z of [-1.84, -1.88]) {
    shelf.add(ball(0.005, 6, 4), M.black, { at: [1.04, 1.735, z === -1.84 ? -1.831 : -1.889] });
    for (const x of [1.1, 1.18]) shelf.add(cylinder(0.015, 0.018, 0.055, 8), M.leaf, { at: [x, 1.7, z] });
  }
  for (let i = -2; i <= 2; i++) shelf.add(box(0.03, 0.03, 0.008, 0), M.red, { at: [1.14 + 0.029 * i, 1.807 - 0.006 * i * i, -1.86], rot: [0, 0, 0.78] });
  for (let i = 0; i < 7; i++) shelf.add(box(0.13, 0.0105, 0.12, 0.001), mat(['#e8e4da', '#2f4a8a', '#c02818', '#e8c33f', '#1c1c22'][i % 5]!, { roughness: 0.3 }), { at: [1.44 + ((i % 3) - 1) * 0.004, 1.679 + i * 0.0115, -1.88], rot: [0, ((i * 5) % 7) * 0.03 - 0.08, 0] });
  // Amber bulbs share a single batch, with no extra light passes.
  const amber = mat('#fdd69a', { emissive: new THREE.Color(4, 1.65, .43) });
  const spill = new THREE.MeshBasicMaterial({ map: tex.softDot(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffae58', opacity: 0.11 });
  // A small string of home-made pennants tacked to the shelf. The scallops
  // rise clear of the screen and the whole string shares the room batches.
  for (const x of [0.32, 0.95]) {
    shelf.add(tube([[x, 1.66, -1.78], [x + 0.315, 1.57, -1.78], [x + 0.63, 1.66, -1.78]], 0.003, 12), M.cream);
    for (let i = 0; i < 5; i++) {
      const t = (i + 1) / 6;
      shelf.add(ball(.012, 8, 6), amber, { at: [x + .63 * t, 1.577 + .09 * (2 * t - 1) ** 2, -1.766] });
      // Ten pools on the map, drawn together without ten extra point lights.
      shelf.add(new THREE.PlaneGeometry(0.43, 0.48), spill, { at: [x + 0.63 * t, 1.55 + 0.09 * (2 * t - 1) ** 2, -1.988] });
      const pennant = new THREE.CylinderGeometry(0.055, 0, 0.116, 4, 1, false, 0);
      shelf.add(pennant, [M.red, M.fabricBlue, M.cream, M.leaf, M.terracotta][i]!, {
        at: [x + 0.63 * t, 1.517 + 0.09 * (2 * t - 1) ** 2, -1.78],
        scale: [0.87, 1, 0.11], rot: [0.12, 0, (t - 0.5) * 0.94],
      });
    }
  }
  // A model brig under the castle print. Bow the sails between the spars.
  // Every piece shares a material batch with the furniture.
  const keelX = 2.38;
  shelf.add(box(.22, .024, .89, .004), M.pine, { at: [2.39, .682, -1.22] });
  for (const z of [-1.54, -.9]) {
    shelf.add(box(.15, .018, .024, 0), M.brass, { at: [2.41, .67, z] });
    shelf.add(box(.018, .176, .024, 0), M.pineDark, { at: [2.43, .595, z], rot: [0, 0, .7] });
  }
  shelf.add(box(.118, .02, .48, .004), M.black, { at: [keelX, .704, -1.22] });
  for (const z of [-1.39, -1.05]) shelf.add(box(.083, .04, .016, 0), M.brass, { at: [keelX, .73, z] });
  for (const [y, r, h, colour] of [[.755, .23, .04, M.red], [.787, .308, .052, M.fabricBlue], [.815, .317, .009, M.brass]] as const)
    shelf.add(cylinder(r, r * .8, h, 14), colour, { at: [keelX, y, -1.22], scale: [.19, 1, 1] });
  for (let i = -4; i <= 4; i++) shelf.add(ball(.007, 6, 4), amber, { at: [keelX - .055 * Math.sqrt(1 - (i / 5) ** 2), .792, -1.22 + i * .055] });
  const sailcloth = mat('#fff2cb', { side: THREE.DoubleSide });
  for (const [z, mast] of [[-1.35, .234], [-1.111, .193]] as const) {
    shelf.add(cylinder(.004, .008, mast, 8), M.pineDark, { at: [keelX, .813 + mast / 2, z] });
    shelf.add(box(.007, .026, .085, 0), M.red, { at: [keelX, .803 + mast, z - .042] });
    for (let i = 0; i < 2; i++) {
      const w = .205 - i * .051, h = mast * .34, y = .843 + (i + .5) * (h + .012);
      const sail = new THREE.PlaneGeometry(w, h, 6, 5);
      const p = sail.attributes.position!;
      for (let v = 0; v < p.count; v++) {
        const u = p.getX(v) / w, t = p.getY(v) / h;
        p.setXYZ(v, u * w * (1 - t * .24), t * h + .009 * (1 - 4 * u * u), .037 * (1 - 4 * t * t));
      }
      sail.computeVertexNormals();
      shelf.add(sail, sailcloth, { at: [keelX - .006, y, z], rot: [0, -1.35, 0] });
      shelf.add(box(.009, .008, w, 0), M.pineDark, { at: [keelX - .006, y + h / 2 + .004, z], rot: [0, .22, 0] });
    }
    shelf.add(tube([[keelX, .805 + mast, z], [keelX, .817, z + (z < -1.22 ? -.179 : .196)]], .0018, 2), M.black);
  }
  still.join(shelf);
  spot('shelf', 'Bookshelf', 'shelf', [0.45, 0.28, 0.22], [0.56, 1.76, -1.89]);
  spot('trophy', 'Trophy', 'trophy', [0.12, 0.16, 0.14], [0.86, 1.75, -1.88]);
  spot('cds', 'CDs', 'cds', [0.18, 0.13, 0.16], [1.45, 1.73, -1.88]);

  const pin = (texture: THREE.Texture, w: number, h: number, at: Vec3, ry: number, rz = 0, frame?: THREE.Material): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat('#fff', { map: texture, roughness: 0.85 }));
    m.position.set(...at);
    m.rotation.set(0, ry, rz);
    m.receiveShadow = true;
    root.add(m);
    if (frame) {
      const k = new Kit();
      for (const [fw, fh, fx, fy] of [[w + 0.04, 0.025, 0, h / 2], [w + 0.04, 0.025, 0, -h / 2], [0.025, h, w / 2, 0], [0.025, h, -w / 2, 0]] as const) k.add(box(fw, fh, 0.022, 0.004), frame, { at: [fx, fy, 0.005] });
      m.add(k.build());
    }
  };
  // Folded map pinned behind the monitor. Leave the wall bare until it loads.
  const map = new Image();
  map.onload = () => {
    const texture = new THREE.Texture(map);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    pin(texture, 1.34, .586, [.9, 1.245, -1.991], 0, -.014);
  };
  map.src = new URL('./mudwick.svg', import.meta.url).href;
  gallery.forEach(([x, y, w, h], i) => {
    pin(tex.family(i as 0 | 1 | 2), w, h, [x, y, HALL_Z - 0.032], Math.PI);
    spot(`photo-${i}`, 'Photograph', (['photoBeach', 'photoTelly', 'photoSchool'] as const)[i]!, [w, h, 0.04], [x, y, HALL_Z - 0.03]);
  });
  const chart = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.853), mat('#fff', { map: tex.heights(), transparent: true, roughness: 1 }));
  chart.position.set(-1.42, 1.2, 1.994);
  chart.rotation.y = Math.PI;
  root.add(chart);
  spot('heights', 'Height Chart', 'heights', [0.3, 0.86, 0.04], [-1.42, 1.2, 1.98]);
  pin(tex.keep(), 1.02, 0.68, [2.48, 1.41, -1.21], -Math.PI / 2, 0, M.pineDark);
  pin(tex.corkboard(), 0.84, 0.63, [-0.42, 1.52, -1.985], 0, 0, M.pine);
  spot('corkboard', 'Corkboard', 'corkboard', [0.88, 0.66, 0.05], [-0.42, 1.52, -1.98]);
  pin(tex.calendar(opts.day ?? opts.night), 0.235, 0.303, [1.86, 1.42, -1.99], 0, -0.02);
  spot('calendar', 'Calendar', 'calendar', [0.26, 0.32, 0.05], [1.86, 1.42, -1.98]);
  pin(tex.bandPoster(), 0.62, 0.62, [-1.6, 1.62, -1.99], 0, 0.025);
  spot('bandPoster', 'Poster', 'bandPoster', [0.64, 0.64, 0.05], [-1.6, 1.62, -1.98]);
  pin(tex.goblinPoster(), 0.68, 0.99, [-2.49, 1.52, -0.25], Math.PI / 2, -0.012);
  spot('poster', 'Mudwick Poster', 'poster', [0.05, 1, 0.7], [-2.48, 1.52, -0.25]);

  yield;
  // ----- bed along the west wall, head to the north
  const bed = new Kit();
  const bedX = -1.96;
  bed.add(box(1.02, 0.2, 2.04, 0.012), M.pine, { at: [bedX, 0.24, -0.78] });
  bed.add(box(1.06, 0.92, 0.05, 0.02), M.pine, { at: [bedX, 0.46, -1.86] });
  bed.add(box(1.06, 0.54, 0.05, 0.02), M.pine, { at: [bedX, 0.27, 0.28] });
  for (const x of [-0.36, -0.12, 0.12, 0.36]) bed.add(box(0.03, 0.62, 0.06, 0.008), M.pineDark, { at: [bedX + x, 0.52, -1.845] });
  bed.add(box(0.96, 0.16, 1.98, 0.05), M.white, { at: [bedX, 0.4, -0.79] });
  bed.add(box(0.66, 0.13, 0.38, 0.06), M.white, { at: [bedX, 0.53, -1.58], rot: [0.12, 0.04, 0] });
  still.join(bed);
  const duvetMat = mat('#fff', { map: tex.duvet(), roughness: 1 });
  const duvetGeo = new THREE.PlaneGeometry(1.2, 1.5, 48, 60);
  duvetGeo.rotateX(-Math.PI / 2);
  const flat = (duvetGeo.attributes['position'] as THREE.BufferAttribute).clone();
  const duvet = new THREE.Mesh(duvetGeo, duvetMat);
  duvet.position.set(bedX + 0.03, 0.5, -0.5);
  duvet.castShadow = duvet.receiveShadow = true;
  root.add(duvet);
  const setBedMess = (m: number): void => {
    const p = duvetGeo.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = flat.getX(i);
      const z = flat.getZ(i);
      const lump = Math.sin(x * 7 + z * 3) * 0.035 + Math.sin(z * 9 - x * 4) * 0.03 + Math.sin(x * 3.1 + 1) * Math.cos(z * 2.6) * 0.07;
      const puff = 0.035 * (1 - Math.min(1, Math.abs(x) / 0.6) ** 4) + Math.sin(x * 11) * Math.sin(z * 10) * 0.005;
      const over = Math.max(0, x - 0.47);
      const foot = Math.max(0, z - 0.69);
      let y = puff + lump * m - over * over * 14 * (1 - m * 0.3) - over * 0.8 - foot * 1.1;
      let nx = x - over * 0.62;
      let nz = z;
      if (m > 0) {
        // Dragged towards the pillow on one side; kicked off on the other.
        const drag = m * (0.5 + 0.5 * Math.sin(x * 2.4 + 0.6));
        nz -= drag * 0.4 * (z + 0.75) * 0.5;
        nx += m * 0.1 * Math.sin(z * 2.2);
        y += m * 0.06 * Math.max(0, 1 - Math.hypot(x + 0.1, z + 0.3) * 1.6);
      }
      if (nx < -0.5) nx = -0.5;
      p.setXYZ(i, nx, Math.max(-0.22, y), nz);
    }
    p.needsUpdate = true;
    duvetGeo.computeVertexNormals();
  };
  setBedMess(opts.bedUnmade ? 1 : 0.12);
  solid(bedX, -0.78, 1.06, 2.16);
  spot('bed', 'Bed', 'bed', [1.05, 0.55, 2.1], [bedX, 0.28, -0.78]);

  // ----- bedside crate + slippers
  const crate = new Kit();
  crate.add(box(0.36, 0.42, 0.36, 0.008), M.pineDark, { at: [-1.17, 0.21, -1.76] });
  crate.add(box(0.3, 0.15, 0.02, 0.004), M.pine, { at: [-1.17, 0.29, -1.575] });
  crate.add(ball(0.013), M.brass, { at: [-1.17, 0.29, -1.56] });
  crate.add(box(0.17, 0.03, 0.12, 0.004), mat('#2f7a5a'), { at: [-1.24, 0.435, -1.79], rot: [0, 0.3, 0] });
  crate.add(box(0.16, 0.026, 0.115, 0.004), mat('#c86a3a'), { at: [-1.235, 0.463, -1.79], rot: [0, -0.1, 0] });
  still.join(crate);
  solid(-1.17, -1.76, 0.36, 0.36);
  const slip = new Kit();
  for (const [x, z, r] of [[-1.24, 0.42, 0.25], [-1.08, 0.52, -0.5]] as const) {
    slip.add(box(0.09, 0.02, 0.24, 0.01), mat('#5a2a22'), { at: [x, 0.01, z], rot: [0, r, 0] });
    slip.add(ball(0.052), mat('#8c4a3c', { roughness: 1 }), { at: [x + Math.sin(r) * 0.05, 0.02, z + Math.cos(r) * 0.05], rot: [0, r, 0], scale: [0.92, 0.8, 1.3] });
  }
  still.join(slip);
  spot('slippers', 'Slippers', 'slippers', [0.36, 0.12, 0.38], [-1.16, 0.05, 0.47]);

  yield;
  // ----- rug, beanbag, football
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.16), mat('#fff', { map: tex.rug(), roughness: 1 }));
  rug.rotation.set(-Math.PI / 2, 0, 0.08);
  rug.position.set(0.05, 0.006, 0.5);
  rug.receiveShadow = true;
  root.add(rug);
  spot('rug', 'Rug', 'rug', [1.7, 0.02, 1.1], [0.05, 0, 0.5]);
  const bag = new Kit();
  bag.add(lathe([[0, 0], [0.34, 0.01], [0.4, 0.1], [0.37, 0.24], [0.26, 0.38], [0.1, 0.45], [0, 0.45]], 30), mat('#2f8a7a', { roughness: 0.95 }), { at: [1.72, 0, 1.18], rot: [0.06, 0, 0.09], scale: [1, 0.92, 1] });
  still.join(bag);
  solid(1.72, 1.18, 0.66, 0.66);
  spot('beanbag', 'Beanbag', 'beanbag', [0.76, 0.44, 0.76], [1.72, 0.22, 1.18]);
  still.join(football());
  spot('football', 'Football', 'football', [0.24, 0.24, 0.24], [2.2, 0.12, 0.62]);

  yield;
  // ----- radiator under the window, socks upon it
  const rad = new Kit();
  rad.add(box(0.05, 0.56, 1.1, 0.01), M.gloss, { at: [2.43, 0.45, 0.4] });
  for (let i = 0; i < 17; i++) rad.add(box(0.016, 0.5, 0.03, 0.006), M.gloss, { at: [2.4, 0.45, -0.1 + i * 0.0625] });
  rad.add(cylinder(0.01, 0.01, 0.17, 10), M.chrome, { at: [2.43, 0.09, -0.12] });
  rad.add(cylinder(0.02, 0.02, 0.05, 12), M.white, { at: [2.43, 0.2, -0.17], rot: [Math.PI / 2, 0, 0] });
  drySocks(rad);
  still.join(rad);
  spot('radiator', 'Radiator', 'radiator', [0.12, 0.6, 1.12], [2.42, 0.45, 0.4]);

  // window dressing
  const plant = new Kit();
  plant.add(lathe([[0, 0], [0.035, 0], [0.046, 0.075], [0.05, 0.075], [0.05, 0.088], [0.042, 0.088], [0.04, 0.07]], 18), M.terracotta, { at: [2.42, win.y0, 0.0] });
  plant.add(cylinder(0.043, 0.043, 0.01, 16), M.pineDark, { at: [2.42, win.y0 + 0.072, 0] });
  // A spider plant. Bow each leaf outwards, then down over the rim.
  const lime = mat('#acbd4c', { roughness: 0.85, side: THREE.DoubleSide });
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const reach = 0.038 + i * 0.006;
    const arch = 0.16 + 0.023 * Math.sin(i * 7);
    const leaf = new THREE.PlaneGeometry(1, 1, 2, 8);
    const p = leaf.attributes['position']!;
    for (let j = 0; j < p.count; j++) {
      const t = p.getY(j) + 0.5;
      const x = p.getX(j) * (0.004 + 0.022 * Math.sin(Math.PI * t));
      p.setXYZ(j, x, t * (2 * arch - (0.13 + 0.012 * i) * t) + Math.abs(x) * 0.4, t * reach);
    }
    leaf.computeVertexNormals();
    plant.add(leaf, i % 3 ? M.leaf : lime, { at: [2.42, win.y0 + 0.075, 0], rot: [0, a, 0] });
  }
  still.join(plant);

  // The little refractor that came with the solar system. The tripod and
  // eyepiece fit behind the innermost fold even with the curtains drawn.
  const scope = new Kit();
  const pivot: Vec3 = [2.424, win.y0 + 0.205, 0.69];
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3;
    const foot: Vec3 = [pivot[0] + 0.072 * Math.cos(a), win.y0 + 0.006, pivot[2] + 0.115 * Math.sin(a)];
    scope.add(tube([foot, pivot], 0.007, 2), M.chrome);
    scope.add(cylinder(0.009, 0.012, 0.012, 8), M.black, { at: foot });
  }
  scope.add(ball(0.026, 12, 8), M.brass, { at: pivot });
  const barrel = (r: number, length: number, along: number, finish: THREE.Material): void => {
    const g = cylinder(r, r, length, 16).translate(0, along, 0).rotateX(-1.08).rotateY(-0.3);
    scope.add(g, finish, { at: [pivot[0], pivot[1] + 0.049, pivot[2]] });
  };
  barrel(0.033, 0.256, 0.022, M.fabricBlue);
  barrel(0.038, 0.036, 0, M.brass);
  barrel(0.037, 0.022, -0.1, M.black);
  barrel(0.018, 0.06, -0.138, M.chrome);
  barrel(0.024, 0.032, -0.173, M.black);
  barrel(0.037, 0.015, 0.12, M.brass);
  barrel(0.042, 0.048, 0.158, M.black);
  barrel(0.035, 0.004, 0.182, M.chrome);
  scope.add(cylinder(0.017, 0.017, 0.084, 12), M.brass, { at: pivot, rot: [0, 0, Math.PI / 2] });
  still.join(scope);
  spot('window', 'Window', 'window', [0.1, 1.1, 1.3], [2.52, 1.55, 0.4]);
  // The curtains were bought to match the duvet. He was six.
  const cloth = mat('#cbc6dc', { map: duvetMat.map, emissiveMap: duvetMat.map, emissive: '#ff784a', roughness: 1, side: THREE.DoubleSide });
  const curtains = buildCurtains(root, win.z, cloth);
  const rail = new Kit();
  rail.add(cylinder(0.011, 0.011, 1.72, 12), M.brass, { at: [2.296, 2.18, win.z], rot: [Math.PI / 2, 0, 0] });
  for (const z of [-0.87, 0.87]) {
    rail.add(ball(0.024, 10, 8), M.brass, { at: [2.296, 2.18, win.z + z] });
    rail.add(box(0.22, 0.025, 0.024, 0), M.pineDark, { at: [2.39, 2.18, win.z + z] });
  }
  still.join(rail);
  curtains.set(opts.curtainsClosed ? 0 : 1, opts.curtainsClosed ? 0 : 1);

  yield;
  // ----- south-east: chest of drawers, tray and bin and basket live elsewhere
  const chest = new Kit();
  chest.add(box(0.86, 0.72, 0.4, 0.01), M.pine, { at: [0.28, 0.38, 1.77] });
  chest.add(box(0.9, 0.025, 0.43, 0.006), M.pineDark, { at: [0.28, 0.745, 1.765] });
  for (const y of [0.6, 0.38, 0.16]) for (const x of [0.07, 0.49]) {
    chest.add(box(0.39, 0.19, 0.018, 0.006), M.pine, { at: [x, y, 1.565] });
    chest.add(ball(0.013), M.brass, { at: [x, y, 1.55] });
  }
  // One drawer is always slightly open, with a sleeve trying to leave.
  chest.add(box(0.39, 0.19, 0.05, 0.006), M.pine, { at: [0.49, 0.6, 1.545] });
  chest.add(box(0.1, 0.012, 0.09, 0.005), M.red, { at: [0.42, 0.7, 1.52], rot: [0.5, 0.1, 0.05] });
  still.join(chest);
  solid(0.28, 1.78, 0.9, 0.44);
  const wardrobe = new Kit();
  wardrobe.add(upright(box(0.98, 1.98, 0.52, 0.012)), M.pine, { at: [1.95, 0.99, 1.76] });
  for (const s of [-1, 1]) {
    wardrobe.add(upright(box(0.46, 1.84, 0.018, 0.006)), M.pine, { at: [1.95 + s * 0.24, 1, 1.495] });
    wardrobe.add(upright(box(0.32, 1.66, 0.012, 0.006)), M.pineDark, { at: [1.95 + s * 0.24, 1, 1.488] });
    wardrobe.add(ball(0.016), M.brass, { at: [1.95 + s * 0.04, 1, 1.472] });
  }
  still.join(wardrobe);
  solid(1.95, 1.77, 1, 0.56);
  spot('wall-w', 'Wardrobe', 'wall', [0.98, 1.98, 0.52], [1.95, 0.99, 1.76]);

  // ----- the landline
  let phone: THREE.Group | null = null;
  if (opts.phone) {
    const k = new Kit();
    k.add(box(0.15, 0.2, 0.05, 0.012), M.white, { at: [0, 0, 0] });
    // The cradle stays on the wall. The receiver goes wherever Mum is.
    k.add(box(0.045, 0.05, 0.02, 0.006), mat('#8a8276'), { at: [-0.035, 0.065, -0.028] });
    const receiver = new Kit();
    receiver.add(box(0.05, 0.23, 0.045, 0.018), M.white, { at: [-0.035, 0.01, -0.045] });
    for (let i = 0; i < 12; i++) k.add(box(0.014, 0.012, 0.006, 0.002), mat('#8a8276'), { at: [0.02 + (i % 3) * 0.018, 0.02 - Math.floor(i / 3) * 0.018, -0.027] });
    const cradle = k.build();
    phone = receiver.build();
    for (const part of [cradle, phone]) {
      part.position.set(-0.14, 1.35, 1.965);
      root.add(part);
    }
    spot('phone', 'Landline', 'phone', [0.18, 0.24, 0.1], [-0.14, 1.35, 1.95]);
  }

  yield;
  // ----- chair
  const chair = new THREE.Group();
  const ck = new Kit();
  ck.add(box(0.46, 0.075, 0.44, 0.035), M.fabricBlue, { at: [0, 0.47, 0] });
  ck.add(box(0.42, 0.46, 0.065, 0.032), M.fabricBlue, { at: [0, 0.83, 0.235], rot: [0.12, 0, 0] });
  ck.add(box(0.06, 0.34, 0.02, 0.008), M.black, { at: [0, 0.6, 0.255], rot: [0.08, 0, 0] });
  ck.add(cylinder(0.024, 0.024, 0.3, 14), M.chrome, { at: [0, 0.29, 0] });
  ck.add(cylinder(0.05, 0.06, 0.07, 16), M.black, { at: [0, 0.13, 0] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ck.add(box(0.27, 0.026, 0.045, 0.01), M.black, { at: [Math.cos(a) * 0.14, 0.095, Math.sin(a) * 0.14], rot: [0, -a, -0.08] });
    ck.add(ball(0.026, 10, 8), M.black, { at: [Math.cos(a) * 0.265, 0.03, Math.sin(a) * 0.265] });
  }
  chair.add(ck.build());
  chair.position.set(0.9, 0, -0.86);
  root.add(chair);
  spot('chair', 'Chair', 'chair', [0.5, 1.05, 0.52], [0.9, 0.55, -0.84]);
  solid(0.9, -0.85, 0.42, 0.42);

  // ----- stars
  const stars = new THREE.BufferGeometry();
  const sp: number[] = [];
  const sword: [number, number][] = [];
  for (let i = 0; i < 9; i++) sword.push([-1.9 + i * 0.12, -0.6 + i * 0.1]);
  for (let i = -2; i <= 2; i++) sword.push([-1.66 - i * 0.075, -0.4 + i * 0.09]);
  for (const [x, z] of sword) sp.push(x, H - 0.012, z);
  for (let i = 0; i < 26; i++) sp.push(Math.sin(i * 12.9) * 2.2, H - 0.012, Math.cos(i * 7.7) * 1.7);
  stars.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: new THREE.Color(0.75, 1.1, 0.62), map: tex.star(), size: 0.055, transparent: true, opacity: 0.4, depthWrite: false });
  root.add(new THREE.Points(stars, starMat));

  // The science project is still up. Its fishing line hangs straight as the cradle turns.
  const model = new Kit();
  model.add(cylinder(0.003, 0.003, 0.18, 6), M.chrome, { at: [0, 0.09, 0] });
  model.add(cylinder(0.006, 0.006, 0.95, 6), M.brass, { rot: [0, 0, Math.PI / 2] });
  for (const [x, h, r, colour] of [[-0.46, 0.2, 0.05, '#64b9ba'], [-0.23, 0.34, 0.062, '#cf5c43'], [0.11, 0.19, 0.115, '#e9a148'], [0.46, 0.31, 0.075, '#578ed6']] as const) {
    model.add(cylinder(0.002, 0.002, h, 5), M.black, { at: [x, -h / 2, 0] });
    model.add(ball(r, 18, 12), mat(colour), { at: [x, -h, 0] });
    if (r > 0.1) for (const scale of [1.4, 1.65]) {
      model.add(new THREE.TorusGeometry(r * scale, 0.008, 5, 36), M.cream, { at: [x, -h, 0], rot: [1.17, 0.35, 0] });
    }
  }
  const planets = model.build({ cast: false });
  planets.position.set(1.53, H - 0.18, -1.14);
  root.add(planets);

  // ceiling lampshade
  const shadeMat = mat('#e8dcc0', { roughness: 1, side: THREE.DoubleSide, emissive: new THREE.Color('#ffb868'), emissiveIntensity: 0 });
  const shade = new THREE.Mesh(cylinder(0.12, 0.2, 0.2, 28, true), shadeMat);
  shade.position.set(-0.2, 2.06, 0.1);
  root.add(shade);
  const cord = new Kit();
  for (const [r, y] of [[0.2, 1.962], [0.12, 2.158]] as const) cord.add(new THREE.TorusGeometry(r, 0.006, 6, 36), M.pineDark, { at: [-0.2, y, 0.1], rot: [Math.PI / 2, 0, 0] });
  cord.add(cylinder(0.005, 0.005, 0.3, 6), M.white, { at: [-0.2, 2.27, 0.1] });
  cord.add(cylinder(0.04, 0.045, 0.03, 16), M.white, { at: [-0.2, H - 0.015, 0.1] });
  root.add(cord.build({ cast: false }));

  // The things that never move can share one draw, even with shadows turned off.
  const shadows = new Kit();
  const blobMat = new THREE.MeshBasicMaterial({ map: tex.blobShadow(), transparent: true, depthWrite: false, opacity: 0.8, color: '#120d20' });
  const contact = (x: number, z: number, w: number, d: number, y = 0.002): void => {
    shadows.add(new THREE.PlaneGeometry(w, d), blobMat, { at: [x, y, z], rot: [-Math.PI / 2, 0, 0] });
  };
  contact(bedX + 0.05, -0.78, 1.75, 2.95);
  contact(-1.17, -1.76, 0.76, 0.74);
  contact(-1.16, 0.46, 0.54, 0.56);
  contact(2.14, -1.22, .57, .55);
  shadows.add(new THREE.PlaneGeometry(1.32, .46), blobMat, { at: [2.486, .64, -1.22], rot: [0, -Math.PI / 2, 0] });
  contact(0.9, -1.62, 2.3, 1.36);
  contact(0.26, -1.6, 0.54, 0.84);
  contact(0.9, -0.85, 0.85, 0.85);
  contact(1.72, 1.18, 1.32, 1.32);
  contact(2.2, 0.62, 0.38, 0.38);
  contact(2.4, 0.4, 0.52, 1.68);
  contact(0.28, 1.74, 1.55, 1);
  contact(1.95, 1.72, 1.72, 1.12);
  contact(2.42, 0, 0.15, 0.17, win.y0 + 0.001);
  const top = DESK_TOP + 0.001;
  contact(0.9, -1.66, 0.84, 0.61, top);
  contact(0.9, -1.61, 0.5, 0.46, top);
  contact(0.3, -1.8, 0.3, 0.24, top);
  contact(1.63, -1.76, 0.18, 0.18, top);
  for (const x of [0.52, 1.28]) contact(x, -1.63, 0.23, 0.24, top);
  contact(0.24, -1.62, 0.29, 0.29, top);
  contact(clockAt[0], clockAt[2], 0.34, 0.25, top);
  for (const x of [0.73, 0.86, 0.99]) contact(x, -1.335, 0.38, 0.29, top);
  // Soft shadows on the plaster sit behind the shelf, the monitor and the bed.
  for (const [x, y, w, h] of [[0.95, 1.61, 1.94, 0.38], [0.9, 1, 1.16, 1.16], [bedX, 0.57, 1.65, 1.44], [-0.42, 1.48, 1.53, 1.12]] as const) {
    shadows.add(new THREE.PlaneGeometry(w, h), blobMat, { at: [x, y, -Z + 0.012] });
  }
  if (opts.phone) shadows.add(new THREE.PlaneGeometry(0.32, 0.36), blobMat, { at: [-0.14, 1.34, Z - 0.012], rot: [0, Math.PI, 0] });
  root.add(shadows.build({ cast: false, receive: false }));

  // Nearest things first, walls last: no use painting what is about to be
  // stood in front of.
  const fixtures = still.build();
  for (const m of fixtures.children) if ((m as THREE.Mesh).material === M.wall) m.renderOrder = 2;
  root.add(fixtures);
  floor.renderOrder = lid.renderOrder = 2;
  sky.renderOrder = 3;

  yield;
  // ----- light
  const hemi = new THREE.HemisphereLight('#ffe2c4', '#777699', 0.55);
  root.add(hemi);
  const sun = new THREE.DirectionalLight('#ff9a4a', 4.6);
  sun.position.set(6.4, 3.05, 2.0);
  sun.target.position.set(-1.1, 0.35, -0.35);
  sun.castShadow = true;
  sun.shadow.autoUpdate = false;
  sun.shadow.mapSize.set(3072, 3072);
  Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 3.1, bottom: -3.1, near: 0.5, far: 13 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 5;
  root.add(sun, sun.target);
  // What the bright patch on the wall gives back.
  const bounce = new THREE.PointLight('#ff9a58', 1.2, 5, 1.6);
  bounce.position.set(-1.4, 1.1, 0.1);
  root.add(bounce);
  const windowFill = new THREE.PointLight('#ffb890', 1.4, 5.4, 1.6);
  windowFill.position.set(1.72, 1.68, 0.4);
  root.add(windowFill);
  const hall = new THREE.SpotLight('#ffcf90', 0, 7, 0.72, 0.6, 1.3);
  hall.position.set(DOOR.x - 0.12, 2.25, 3.35);
  hall.target.position.set(DOOR.x + 0.62, 0, -0.6);
  hall.castShadow = true;
  hall.shadow.autoUpdate = false;
  hall.shadow.mapSize.set(1024, 1024);
  hall.shadow.bias = -0.0008;
  hall.shadow.normalBias = 0.02;
  hall.shadow.radius = 4;
  root.add(hall, hall.target);
  const hallGlow = new THREE.PointLight('#ffc880', 0, 3.5, 1.5);
  hallGlow.position.set(DOOR.x - 0.1, 2.05, 2.75);
  root.add(hallGlow);
  // The bit of evening that lands on whoever is standing in the doorway.
  const doorway = new THREE.PointLight('#ffe4c4', 0, 2.8, 1.25);
  doorway.position.set(DOOR.x + 0.22, 1.55, 1.25);
  root.add(doorway);
  const bigLight = new THREE.PointLight('#ffc98a', 0, 8, 1.35);
  bigLight.position.set(-0.2, 1.98, 0.1);
  root.add(bigLight);
  const deskLamp = new THREE.SpotLight('#ffcb80', 0, 3.2, 0.96, 0.78, 1.35);
  deskLamp.position.set(0.31, DESK_TOP + 0.36, -1.51);
  deskLamp.target.position.set(0.72, DESK_TOP - 0.1, -1.2);
  root.add(deskLamp, deskLamp.target);

  // dust, going about its business in the sunbeam
  const motes = new THREE.BufferGeometry();
  const mp = new Float32Array(170 * 3);
  for (let i = 0; i < 170; i++) {
    // Along the beam, from the glass to the bed.
    const along = (i * 0.618) % 1;
    mp[i * 3] = 2.3 - along * 3.6;
    mp[i * 3 + 1] = 1.55 - along * 1.05 + Math.sin(i * 78.2) * 0.5;
    mp[i * 3 + 2] = 0.42 - along * 0.95 + Math.cos(i * 31.7) * 0.62;
  }
  motes.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const moteMat = new THREE.PointsMaterial({ color: new THREE.Color(3, 1.9, 1.1), map: tex.softDot(), size: 0.0055, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const moteCloud = new THREE.Points(motes, moteMat);
  root.add(moteCloud);

  const sunHot = new THREE.Color('#ffa256').lerp(new THREE.Color('#ff6a34'), weather.red);
  const sunLow = new THREE.Color('#e2502a');
  /** Everything the sun was going to do, on an evening without one. */
  const dull = weather.sun ? 0 : 1;
  let bigOn = 0;
  let seconds = 0;
  let lastClock = '';
  return {
    root, colliders, hotspots, door, chair, mouse, curtains, setBedMess, sun, hall, bigLight, deskLamp, phone, outside,
    setTime(dusk, curtainOpen) {
      const day = 1 - dusk;
      const through = 0.06 + 0.94 * curtainOpen;
      outside.setDusk(dusk);
      sun.color.lerpColors(sunHot, sunLow, dusk);
      const shine = weather.sun * (1 - Math.min(0.75, weather.grey * 1.9) * gust(seconds));
      sun.intensity = 5.6 * Math.max(0, day) ** 0.9 * shine * curtainOpen;
      cloth.emissiveIntensity = day * shine * (0.12 + (1 - curtainOpen) * 0.57);
      sun.position.y = 3.05 - dusk * 0.75;
      hemi.intensity = (1.04 - 0.54 * dusk) * (0.5 + 0.5 * curtainOpen);
      if (dull) hemi.color.setRGB(0.8 - dusk * 0.1, 0.86 - dusk * 0.12, 0.95);
      else hemi.color.setRGB(0.74 - dusk * 0.27, 0.8 - dusk * 0.2, 1.02 + dusk * 0.08);
      bounce.intensity = 2.25 * day * through * shine;
      windowFill.intensity = (3.5 * day + 0.25) * through * (1 + dull * 0.3);
      if (dull) windowFill.color.setRGB(0.68, 0.8, 1);
      else windowFill.color.setRGB(1, 0.66 + dusk * 0.05 - weather.red * 0.14, 0.48 + dusk * 0.5 - weather.red * 0.12);
      moteMat.opacity = 0.6 * day * through * (1 - bigOn * 0.6) * shine;
      starMat.opacity = 0.2 + dusk * 0.7;
    },
    setBigLight(on) {
      // The last glimmer of a light still costs a whole light.
      bigOn = on < 0.003 ? 0 : on;
      bigLight.intensity = 5.2 * bigOn;
      shadeMat.emissiveIntensity = 1.5 * bigOn;
    },
    setDeskLamp(on) {
      deskLamp.intensity = on < 0.003 ? 0 : 4.4 * on;
      (bulb.material as THREE.MeshBasicMaterial).color.setRGB(5.8 * on, 4.0 * on, 2.0 * on);
    },
    setHall(on) {
      hall.intensity = 7.5 * on;
      doorway.intensity = 1.45 * on;
      hallGlow.intensity = 1.0 * on;
    },
    setClock(text) {
      if (text === lastClock) return;
      lastClock = text;
      const c = clockCanvas.getContext('2d')!;
      c.fillStyle = '#120404';
      c.fillRect(0, 0, 160, 56);
      const seg = (x: number, d: string): void => {
        const on: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };
        const bars: Record<string, [number, number, number, number]> = { a: [4, 6, 18, 4], b: [21, 9, 4, 17], c: [21, 29, 4, 17], d: [4, 45, 18, 4], e: [1, 29, 4, 17], f: [1, 9, 4, 17], g: [4, 26, 18, 4] };
        for (const [k, r] of Object.entries(bars)) {
          c.fillStyle = (on[d] ?? '').includes(k) ? '#ff3a20' : '#2a0a06';
          c.fillRect(x + r[0], r[1], r[2], r[3]);
        }
      };
      const [h = '0', m = '00'] = text.split(':');
      const digits = h.padStart(2, '0') + m;
      seg(12, digits[0]!);
      seg(45, digits[1]!);
      seg(90, digits[2]!);
      seg(123, digits[3]!);
      c.fillStyle = '#ff3a20';
      c.fillRect(77, 18, 5, 5);
      c.fillRect(77, 34, 5, 5);
      clockTex.needsUpdate = true;
    },
    tick(timeS, dt) {
      seconds = timeS;
      planets.rotation.y = -0.54 + 0.19 * Math.sin(timeS * 0.43);
      windowFill.intensity += outside.tick(timeS, dt) * 1.6;
      moteCloud.position.set(Math.sin(timeS * 0.11) * 0.08, Math.sin(timeS * 0.07) * 0.09, Math.cos(timeS * 0.09) * 0.08);
      hdd.visible = Math.sin(timeS * 23) + Math.sin(timeS * 7.3) > 0.9;
    },
  };
}
