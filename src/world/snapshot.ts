/**
 * A disposable camera with a real flash in it. It uses the same renderer as
 * his eyes, for one frame, from where she is standing.
 */
import * as THREE from 'three';
import type { PostChain } from './post';
import { copyStill } from './present';

export interface Shot {
  from: THREE.Vector3;
  at: THREE.Vector3;
  fov: number;
  /** Whoever is behind the camera is not in front of it. */
  without: readonly THREE.Object3D[];
  /** How bright. None at all, and it comes out like the inside of a cupboard. */
  flash: number;
}

/** Big enough to stick on a fridge. */
const W = 720;
const H = 540;

/** Leaves the renderer the wrong size. Put it back before anybody looks. */
export function snapshot(renderer: THREE.WebGLRenderer, post: PostChain, scene: THREE.Scene, bulb: THREE.PointLight, layers: readonly number[], shot: Shot): HTMLCanvasElement {
  const camera = new THREE.PerspectiveCamera(shot.fov, W / H, 0.05, 20);
  camera.position.copy(shot.from);
  camera.lookAt(shot.at);
  camera.updateMatrixWorld();
  for (const l of layers) camera.layers.enable(l);

  const lit = { at: bulb.position.clone(), color: bulb.color.clone(), intensity: bulb.intensity, distance: bulb.distance, decay: bulb.decay };
  const { focus, fade, exposure } = post;
  const seen = shot.without.filter((o) => o.visible);
  for (const o of seen) o.visible = false;
  // One of the lights that is already here, borrowed, because a new one would mean mixing all the paint again.
  if (shot.flash > 0) {
    bulb.parent!.worldToLocal(bulb.position.copy(shot.from).add(new THREE.Vector3(0.05, 0.05, 0)));
    bulb.color.set('#f2f6ff');
    Object.assign(bulb, { intensity: shot.flash, distance: 9, decay: 0.9 });
  }
  Object.assign(post, { focus: 0, fade: 1, exposure: shot.flash > 2 ? 1.05 : 1.7 });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  post.resize();
  post.render(scene, camera, 0);

  const film = document.createElement('canvas');
  film.width = W;
  film.height = H;
  // In the same breath, before the browser wipes it.
  copyStill(renderer.domElement, film);

  bulb.position.copy(lit.at);
  bulb.color.copy(lit.color);
  Object.assign(bulb, { intensity: lit.intensity, distance: lit.distance, decay: lit.decay });
  Object.assign(post, { focus, fade, exposure });
  for (const o of seen) o.visible = true;
  return film;
}
