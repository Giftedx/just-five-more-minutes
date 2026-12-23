/**
 * The spinning-polygon portraits beside the words, just as the dialogue
 * boxes of the era intended: rendered small, read back, drawn as pixels.
 */
import * as THREE from 'three';
import { makeCanvas } from '../mmo/client/art';
import type { Mood } from './head';
import { MikeBust, Mum } from './mum';

const SIZE = 56;

export class ChatHeads {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 5);
  private readonly target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: true });
  private readonly mum = new Mum();
  private readonly mike = new MikeBust();
  private readonly pixels = new Uint8Array(SIZE * SIZE * 4);
  private readonly curve = new Uint8ClampedArray(256);
  private busy = false;
  private who: 'mum' | 'mike' | null = null;
  private since = 1;
  private disposed = false;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    [this.canvas, this.ctx] = makeCanvas(SIZE, SIZE);
    this.scene.add(new THREE.HemisphereLight('#fff4e0', '#a08878', 2.1));
    const key = new THREE.DirectionalLight('#fff0d8', 2.4);
    key.position.set(-1, 1.2, 2);
    this.scene.add(key, this.mum.root, this.mike.root);
    this.mum.pose = 'hips';
    this.mum.root.position.y = -1.56;
    this.mum.head.root.position.z = 0.02;
    this.camera.position.set(0, -0.012, 1.02);
    for (let i = 0; i < 256; i++) {
      const c = i / 255;
      this.curve[i] = 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
    }
  }

  /** Draws the speaker at a chatty fifteen frames a second. */
  update(dt: number, who: 'mum' | 'mike', mood: Mood, mouth: number, timeS: number): void {
    const head = who === 'mum' ? this.mum.head : this.mike.head;
    head.mood = mood;
    head.mouth = mouth;
    this.mum.root.visible = who === 'mum';
    this.mike.root.visible = who === 'mike';
    const turn = (who === 'mum' ? 0.32 : -0.32) + Math.sin(timeS * 1.6) * 0.09;
    this.mum.root.rotation.y = this.mike.root.rotation.y = turn;
    this.mike.root.rotation.x = Math.sin(timeS * 6) * 0.03 * mouth;
    if (who === 'mum') this.mum.update(dt);
    else head.update(dt);
    this.since += dt;
    if (who !== this.who) {
      // Better no face than somebody else's.
      this.who = who;
      this.since = 1;
      this.ctx.clearRect(0, 0, SIZE, SIZE);
    }
    if (this.busy || this.since < 1 / 15) return;
    this.since = 0;
    const { renderer } = this;
    const before = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target);
    renderer.setClearAlpha(0);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
    renderer.setClearAlpha(alpha);
    this.busy = true;
    void renderer.readRenderTargetPixelsAsync(this.target, 0, 0, SIZE, SIZE, this.pixels).then(() => {
      if (who === this.who) this.blit();
    }, () => undefined).finally(() => {
      this.busy = false;
    });
  }

  private blit(): void {
    if (this.disposed) return;
    const image = this.ctx.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const from = ((SIZE - 1 - y) * SIZE + x) * 4;
        const to = (y * SIZE + x) * 4;
        for (let c = 0; c < 3; c++) image.data[to + c] = this.curve[this.pixels[from + c]!]!;
        image.data[to + 3] = this.pixels[from + 3]! > 90 ? 255 : 0;
      }
    }
    this.ctx.putImageData(image, 0, 0);
  }

  dispose(): void {
    this.disposed = true;
    this.target.dispose();
  }
}
