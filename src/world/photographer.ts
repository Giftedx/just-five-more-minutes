/** Mum, with a camera. Decides where to stand, and hands back the prints. */
import * as THREE from 'three';
import { LAST_PRINT, PRINTS, SEEN, type Exposure } from '../dialogue/photographs';
import type { Snap } from '../score/fridge';
import { develop } from '../ui/print';
import type { Boy, Posture } from './boy';
import type { Mum } from './mum';
import type { PostChain } from './post';
import { MIRROR_LAYER } from './reflection';
import { DOOR, type RoomWorld } from './room';
import { snapshot, type Shot } from './snapshot';

/** Everything he is doing that a photograph would notice. */
export interface Subject {
  eye: THREE.Vector3;
  yaw: number;
  pitch: number;
  how: Posture;
  /** Whatever is in his right hand, if anything ever is. */
  held: THREE.Object3D | null;
}

export class Photographer {
  private film: { canvas: HTMLCanvasElement; of: Exposure | 'both' } | null = null;

  constructor(
    private readonly renderer: THREE.WebGLRenderer, private readonly post: PostChain, private readonly scene: THREE.Scene,
    private readonly room: RoomWorld, private readonly boy: Boy, private readonly mum: Mum,
    /** In the way, on Friday. */
    private readonly crt: THREE.Object3D,
    /** The renderer comes back the wrong size. */
    private readonly after: () => void,
  ) {}

  /** From the door, which is where she is always looking at him from. */
  mike(s: Subject, of: Exposure, flash: boolean): void {
    const from = new THREE.Vector3(DOOR.x + 0.06, 1.56, DOOR.z - 0.14);
    const near = s.how !== 'sit' && Math.hypot(from.x - s.eye.x, from.z - s.eye.z) < 1.3;
    // Right in front of her. She takes a step back on to the landing, and still only gets the top half.
    if (near) from.set(DOOR.x + 0.02, from.y, Math.min(2.95, Math.max(from.z, s.eye.z + 1.25)));
    const far = Math.hypot(from.x - s.eye.x, from.z - s.eye.z);
    const at = s.how === 'sit' ? new THREE.Vector3(0.78, 0.86, -1.1) : s.eye.clone().setY(s.eye.y - Math.min(0.56, Math.max(0.1, far * 0.42 - 0.2)));
    this.expose(s, of, { from, at, fov: s.how === 'sit' ? 37 : near ? 56 : 50, without: near ? [this.mum.root, this.room.door] : [this.mum.root], flash: flash ? 4.4 : 0 });
  }

  /** Hers, and she can point it where she likes. */
  view(camera: THREE.PerspectiveCamera, caption: string, alt: string): Snap {
    const from = camera.getWorldPosition(new THREE.Vector3());
    const canvas = snapshot(this.renderer, this.post, this.scene, this.room.bigLight, [], {
      from, at: camera.getWorldDirection(new THREE.Vector3()).add(from), fov: camera.fov * 0.72, without: [], flash: 2.6,
    });
    this.after();
    return { src: develop(canvas, 5, caption), caption, alt };
  }

  /** At arm's length, both of them, by the light of Mudwick. */
  both(s: Subject): void {
    // Eyes open, everybody. Up here.
    const faces = [this.mum.head, this.boy.head];
    for (const f of faces) {
      Object.assign(f, { staring: true, lookY: -0.5 });
      f.mood = 'amused';
      for (let i = 0; i < 8; i++) f.update(0.1);
    }
    this.expose(s, 'both', { from: new THREE.Vector3(0.62, 1.36, -1.72), at: new THREE.Vector3(0.68, 0.98, -0.86), fov: 58, without: [this.crt], flash: 0.75 });
    for (const f of faces) f.staring = false;
  }

  private expose(s: Subject, of: Exposure | 'both', shot: Shot): void {
    // He holds things right up to his eyes. From the outside it looks peculiar.
    const { held } = s;
    const was = held?.position.clone();
    const hand = held ? s.eye.clone().add(new THREE.Vector3(0.2, -0.52, -0.3).applyAxisAngle(held.up, s.yaw)) : null;
    if (held && hand) held.position.copy(held.parent!.worldToLocal(hand.clone()));
    this.boy.pose(s.eye, s.yaw, s.pitch, s.how, [null, hand]);
    this.scene.updateMatrixWorld();
    this.film = { canvas: snapshot(this.renderer, this.post, this.scene, this.room.bigLight, [MIRROR_LAYER], shot), of };
    if (held && was) held.position.copy(was);
    this.after();
  }

  /** One hour, or straight away if nobody is waiting. */
  collect(night: number): Snap | null {
    if (!this.film) return null;
    const { canvas, of } = this.film;
    this.film = null;
    const caption = of === 'both' ? LAST_PRINT : PRINTS[night]![of];
    return { src: develop(canvas, night, caption), caption, alt: SEEN[of] };
  }
}
