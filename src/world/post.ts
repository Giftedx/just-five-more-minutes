/**
 * The film stock. One floating-point scene goes in; bloom, a warm grade, and
 * a teenager's tunnel vision come out. Pixels the CRT marked with alpha 0
 * bypass the grade, so the 2D game is exactly the colours it was drawn in.
 */
import * as THREE from 'three';
import { learn, learnShadows } from './learn';

const quadVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const downFragment = /* glsl */ `
  uniform sampler2D uMap; uniform vec2 uTexel; uniform float uThreshold;
  varying vec2 vUv;
  vec3 tap(vec2 o) {
    vec4 s = texture2D(uMap, vUv + o * uTexel);
    vec3 c = min(s.rgb, vec3(24.0));
    if (uThreshold > 0.0) {
      float l = max(c.r, max(c.g, c.b));
      float t = mix(1.15, uThreshold, step(0.5, s.a));
      c *= max(0.0, l - t) / max(l, 1e-4);
    }
    return c;
  }
  void main() {
    vec3 c = tap(vec2(0.0)) * 4.0;
    c += tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0));
    gl_FragColor = vec4(c / 8.0, 1.0);
  }
`;

const upFragment = /* glsl */ `
  uniform sampler2D uMap; uniform sampler2D uBase; uniform vec2 uTexel; uniform float uMix;
  varying vec2 vUv;
  void main() {
    vec3 c = vec3(0.0);
    c += texture2D(uMap, vUv + vec2(-2.0, 0.0) * uTexel).rgb + texture2D(uMap, vUv + vec2(2.0, 0.0) * uTexel).rgb;
    c += texture2D(uMap, vUv + vec2(0.0, -2.0) * uTexel).rgb + texture2D(uMap, vUv + vec2(0.0, 2.0) * uTexel).rgb;
    c += 2.0 * (texture2D(uMap, vUv + vec2(-1.0, 1.0) * uTexel).rgb + texture2D(uMap, vUv + vec2(1.0, 1.0) * uTexel).rgb);
    c += 2.0 * (texture2D(uMap, vUv + vec2(-1.0, -1.0) * uTexel).rgb + texture2D(uMap, vUv + vec2(1.0, -1.0) * uTexel).rgb);
    gl_FragColor = vec4(c / 12.0 * uMix + texture2D(uBase, vUv).rgb, 1.0);
  }
`;

const finalFragment = /* glsl */ `
  uniform sampler2D uScene; uniform sampler2D uBloom; uniform sampler2D uSoft;
  uniform float uFocus; uniform float uTime; uniform float uAspect; uniform float uFade; uniform float uExposure;
  varying vec2 vUv;

  // Khronos PBR Neutral keeps wallpaper the colour of wallpaper.
  vec3 neutral(vec3 color) {
    const float startCompression = 0.76;
    const float desaturation = 0.15;
    float x = min(color.r, min(color.g, color.b));
    float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
    color -= offset;
    float peak = max(color.r, max(color.g, color.b));
    if (peak < startCompression) return color;
    float d = 1.0 - startCompression;
    float newPeak = 1.0 - d * d / (peak + d - startCompression);
    color *= newPeak / peak;
    float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
    return mix(color, vec3(newPeak), g);
  }
  vec3 toSrgb(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }
  float rand(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  void main() {
    vec4 s = texture2D(uScene, vUv);
    float room = clamp(s.a, 0.0, 1.0);
    vec3 bloom = texture2D(uBloom, vUv).rgb;

    // The more he plays, the less bedroom there is.
    vec3 c = s.rgb;
    if (uFocus > 0.0) c = mix(c, texture2D(uSoft, vUv).rgb, uFocus * 0.85);
    c += bloom * 0.55;
    c *= uExposure;
    vec2 v = (vUv - 0.5) * vec2(min(uAspect, 1.8) / 1.5, 1.0);
    c *= 1.0 - dot(v, v) * mix(0.55, 1.5, uFocus);
    c *= mix(1.0, 0.42, uFocus);
    c = neutral(c);
    vec3 graded = toSrgb(c);
    graded = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.22);
    graded *= mix(vec3(0.985, 0.99, 1.03), vec3(1.02, 1.0, 0.965), smoothstep(0.1, 0.7, graded.g));
    graded += (rand(vUv * 913.0 + fract(uTime) * 61.0) - 0.5) * 0.022;

    vec3 glass = toSrgb(s.rgb + bloom * 0.1);
    gl_FragColor = vec4(mix(glass, graded, room) * uFade, 1.0);
  }
`;

const LEVELS = 4;

export class PostChain {
  /** 0 = the whole room, 1 = nothing exists but the screen. */
  focus = 0;
  /** 0 = black. */
  fade = 1;
  exposure = 1;

  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly down: THREE.ShaderMaterial;
  private readonly up: THREE.ShaderMaterial;
  private readonly final: THREE.ShaderMaterial;
  private main: THREE.WebGLRenderTarget;
  private chain: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private softA: THREE.WebGLRenderTarget;
  private softB: THREE.WebGLRenderTarget;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly samples: number) {
    const shader = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.down = shader(downFragment, { uMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0 } });
    this.up = shader(upFragment, { uMap: { value: null }, uBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: 1 } });
    this.final = shader(finalFragment, {
      uScene: { value: null }, uBloom: { value: null }, uSoft: { value: null }, uFocus: { value: 0 }, uTime: { value: 0 },
      uAspect: { value: 1 }, uFade: { value: 1 }, uExposure: { value: 1 },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.main = this.target(2, 2, true);
    this.softA = this.target(2, 2);
    this.softB = this.target(2, 2);
    this.resize();
  }

  private target(w: number, h: number, main = false): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(Math.max(2, Math.floor(w)), Math.max(2, Math.floor(h)), {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: main, samples: main ? this.samples : 0,
      // Nobody reads the depth afterwards, so do not carry it home.
      resolveDepthBuffer: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
  }

  resize(): void {
    this.releaseTargets();
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.main = this.target(size.x, size.y, true);
    this.softA = this.target(size.x / 2, size.y / 2);
    this.softB = this.target(size.x / 4, size.y / 4);
    this.chain = Array.from({ length: LEVELS }, (_, i) => this.target(size.x / 2 ** (i + 2), size.y / 2 ** (i + 2)));
    this.ups = Array.from({ length: LEVELS - 1 }, (_, i) => this.target(size.x / 2 ** (i + 2), size.y / 2 ** (i + 2)));
  }

  private pass(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.scene, this.camera);
  }

  private downTo(from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, threshold: number): void {
    const u = this.down.uniforms;
    u['uMap']!.value = from.texture;
    u['uTexel']!.value.set(1 / from.width, 1 / from.height);
    u['uThreshold']!.value = threshold;
    this.pass(this.down, to);
  }

  /** Everybody in the world, their shadows, and the film stock itself. */
  async learn(world: THREE.Scene, camera: THREE.Camera): Promise<void> {
    const { renderer } = this;
    const lab = new THREE.Group();
    // Compiled for this target: a program for the screen is a different program.
    lab.children = [this.down, this.up].map((m) => new THREE.Mesh(this.quad.geometry, m));
    await Promise.all([
      learn(renderer, world, camera, this.main),
      renderer.shadowMap.enabled && learnShadows(renderer, world, camera),
      learn(renderer, lab, this.camera, this.softA),
      learn(renderer, new THREE.Mesh(this.quad.geometry, this.final), this.camera, null),
    ]);
  }

  /**
   * Everything that will ever be drawn, drawn once, in the bottom corner, before
   * anybody is looking. Otherwise the graphics card meets Mum for the first
   * time when Mike does, and drops a frame out of fright.
   */
  rehearse(world: THREE.Scene, camera: THREE.Camera): void {
    const { renderer } = this;
    const hidden: THREE.Object3D[] = [];
    const strays: THREE.Object3D[] = [];
    world.traverse((o) => {
      if (!o.visible) hidden.push(o);
      if (o.frustumCulled) strays.push(o);
    });
    for (const o of hidden) o.visible = true;
    for (const o of strays) o.frustumCulled = false;
    this.main.scissorTest = true;
    this.main.scissor.set(0, 0, 1, 1);
    renderer.setRenderTarget(this.main);
    renderer.render(world, camera);
    this.main.scissorTest = false;
    for (const o of hidden) o.visible = false;
    for (const o of strays) o.frustumCulled = true;
    renderer.setRenderTarget(null);
  }

  render(world: THREE.Scene, camera: THREE.Camera, timeS: number): void {
    const { renderer } = this;
    renderer.setRenderTarget(this.main);
    renderer.clear();
    renderer.render(world, camera);
    // The room only goes soft when he stops noticing it.
    const soft = this.focus > 0.002;
    if (soft) {
      this.downTo(this.main, this.softA, 0);
      this.downTo(this.softA, this.softB, 0);
    }
    this.downTo(this.main, this.chain[0]!, 1.6);
    for (let i = 1; i < LEVELS; i++) this.downTo(this.chain[i - 1]!, this.chain[i]!, 0);
    let from = this.chain[LEVELS - 1]!;
    const u = this.up.uniforms;
    for (let i = LEVELS - 2; i >= 0; i--) {
      u['uMap']!.value = from.texture;
      u['uBase']!.value = this.chain[i]!.texture;
      u['uTexel']!.value.set(0.5 / from.width, 0.5 / from.height);
      this.pass(this.up, this.ups[i]!);
      from = this.ups[i]!;
    }
    const f = this.final.uniforms;
    f['uScene']!.value = this.main.texture;
    f['uBloom']!.value = from.texture;
    f['uSoft']!.value = this.softB.texture;
    f['uFocus']!.value = soft ? this.focus : 0;
    f['uTime']!.value = timeS;
    f['uAspect']!.value = this.main.width / this.main.height;
    f['uFade']!.value = this.fade;
    f['uExposure']!.value = this.exposure;
    this.pass(this.final, null);
  }

  releaseTargets(): void {
    this.main.dispose();
    this.softA.dispose();
    this.softB.dispose();
    for (const t of [...this.chain, ...this.ups]) t.dispose();
  }

  dispose(): void {
    this.releaseTargets();
    this.quad.geometry.dispose();
    for (const m of [this.down, this.up, this.final]) m.dispose();
  }
}
