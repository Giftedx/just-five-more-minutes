/**
 * Shaders are lines, and the graphics card has to learn them. Left alone it learns
 * each one as the thing walks on, with the whole page waiting. Handed the script
 * beforehand it learns them all at once, in its own time, and the page can get on.
 */
import * as THREE from 'three';

/** Milliseconds. After that it can read from the script, as it always used to. */
const PATIENCE = 20_000;
/** Which side of a thing throws the shadow, for the side anybody sees. */
const BACK = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide } as const;

/** Everything in `cast`, lit as in `scene`. A shader for the screen is no good for a picture, so `into` says which. */
export async function learn(renderer: THREE.WebGLRenderer, cast: THREE.Object3D, camera: THREE.Camera, into: THREE.WebGLRenderTarget | null, scene: THREE.Scene | null = null): Promise<void> {
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(into);
  // All of it is asked for before the first wait.
  let learnt: Promise<unknown>;
  try {
    if (!renderer.extensions.has('KHR_parallel_shader_compile')) {
      renderer.compile(cast, camera, scene);
      return;
    }
    learnt = renderer.compileAsync(cast, camera, scene);
  } finally {
    renderer.setRenderTarget(before);
  }
  let bell = 0;
  try {
    await Promise.race([learnt, new Promise((done) => { bell = window.setTimeout(done, PATIENCE); })]);
  } finally {
    window.clearTimeout(bell);
  }
}

/** And their shadows, which three.js forgets to mention. */
export async function learnShadows(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Promise<void> {
  const cast = new THREE.Group();
  const met = new Set<string>();
  scene.traverse((o) => {
    if (!o.castShadow || !(o instanceof THREE.Mesh)) return;
    for (const m of [o.material].flat() as THREE.Material[]) {
      const side = m.shadowSide ?? BACK[m.side];
      const kind = `${side} ${o instanceof THREE.InstancedMesh}`;
      if (met.has(kind)) continue;
      met.add(kind);
      // The same thing, dressed for its shadow, and on its own.
      cast.children.push(Object.create(o, { material: { value: new THREE.MeshDepthMaterial({ side }) }, children: { value: [] } }) as THREE.Mesh);
    }
  });
  const wall = new THREE.WebGLRenderTarget(1, 1);
  try {
    await learn(renderer, cast, camera, wall, scene);
  } finally {
    wall.dispose();
  }
}
