/**
 * What Mike sees when he is not looking at the screen: exactly the same
 * interface, because by October 2004 it had stopped switching off.
 */
import { icon, makeCanvas, type IconId } from '../mmo/client/art';
import type { MumQuest } from '../mmo/client/client';
import { byHand, drawText, textWidth, wrapText } from '../mmo/client/font';
import { C, drawActionLabel, drawCross, drawOptionMenu, menuRowAt, optionMenuRect, type DialogueView, type Label, type Rect } from '../mmo/client/ui';
import { mixCorner, Sheet, SHEET_W, type Corner, type Quad } from './sheet';

/** `at`: where the finger was, in CSS pixels. Otherwise it goes in the middle. */
export interface RoomMenu { labels: readonly Label[]; hover: number; at?: Corner | undefined }

/** Where Mudwick's own copy of all this is, in CSS pixels of the window. */
export interface OnGlass { chat: Quad; label: Corner; clock: Corner; cursor: Corner }

export interface OverlayView {
  /** Null when the monitor is behind him. */
  glass: OnGlass | null;
  /** 0: the conversation is on the glass. 1: it is in the room. */
  lift: number;
  /** In the bedroom, as opposed to behind the glass. */
  inRoom: boolean;
  /** "Take Mug", and how many more things could be done to it. */
  action: (Label & { more: number }) | null;
  dialogue: DialogueView | null;
  menu: RoomMenu | null;
  dinnerIn: number | null;
  /** Dinner is ready. This is the bit after that. */
  overtime: boolean;
  quests: readonly MumQuest[];
  hint: readonly (readonly [key: string, what: string])[] | null;
  crosshair: boolean;
  /** Where he clicked, -1..1 each way, and how long ago out of 1. */
  cross: { x: number; y: number; k: number; red: boolean } | null;
}

interface Drop { icon: IconId | null; text: string; at: number; color: string }

// Ink behind the text when the edge of the picture could be a sunlit window.
const BACKING = 'rgba(13,9,17,0.85)';

export class Overlay {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  /** Read out, for anyone not looking. */
  private readonly live: HTMLElement;
  private w = 1;
  private h = 1;
  private drops: Drop[] = [];
  private note: { text: string; until: number; color: string } | null = null;
  private hintAlpha = 0;
  private lastHint: OverlayView['hint'] = null;
  private spoken = '';
  private readonly sheet: Sheet;
  private scale = 1;
  /** In the hand, rather than across a desk: bigger letters, and clear of the corners. */
  hand = false;
  inset = { left: 0, right: 0 };
  /** Saturday. Somebody else is looking, and she does not think in Mudwick. */
  hers = false;
  private rows: Rect | null = null;
  private paper = Infinity;
  /** 0 on the glass, 1 out here. Everything that was on it comes off it. */
  private out = 0;
  private lastAction: OverlayView['action'] = null;
  private glass: OnGlass | null = null;
  private noteAt: Corner | null = null;
  private noise: { text: string; until: number } | null = null;
  private now = 0;

  constructor(parent: HTMLElement) {
    [this.canvas, this.ctx] = makeCanvas(1, 1);
    this.canvas.className = 'overlay';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.live = document.createElement('div');
    this.live.className = 'live';
    this.live.setAttribute('aria-live', 'polite');
    parent.append(this.canvas);
    this.sheet = new Sheet(parent);
    parent.append(this.live);
    this.resize();
  }

  resize(): void {
    const tall = window.innerHeight;
    const scale = this.hand ? Math.max(1.5, Math.floor(Math.min(tall / 150, window.innerWidth / 200)) / 2) : Math.max(tall >= 560 ? 2 : 1, Math.floor(tall / 340));
    this.scale = scale;
    this.sheet.clear = this.hand ? this.inset.left + 80 : 0;
    this.w = Math.ceil(window.innerWidth / scale);
    this.h = Math.ceil(window.innerHeight / scale);
    const grain = this.hers ? scale * Math.min(2, window.devicePixelRatio || 1) : 1;
    this.canvas.width = Math.ceil(this.w * grain);
    this.canvas.height = Math.ceil(this.h * grain);
    this.ctx.setTransform(grain, 0, 0, grain, 0, 0);
    if (this.hers) this.sheet.grain = grain;
    this.canvas.classList.toggle('is-hers', this.hers);
    this.canvas.style.width = `${this.w * scale}px`;
    this.canvas.style.height = `${this.h * scale}px`;
  }

  /** Yellow text, bottom left. The narrator of his childhood. */
  say(text: string, color: string = C.yellow, seconds = 4.5): void {
    this.note = { text, until: this.now + seconds, color };
    this.announce(text);
  }

  /** What that was, for anybody who did not hear it. */
  caption(text: string): void {
    this.noise = { text: `[${text}]`, until: this.now + 2.6 };
  }

  /** Paperwork is read in silence. */
  hush(): void {
    this.note = this.noise = null;
    this.drops = [];
  }

  /** A new scene. Nothing has to come from anywhere. */
  settle(out: 0 | 1): void {
    this.out = out;
  }

  drop(text: string, id: IconId | null = null, color = '#ffffff'): void {
    const last = this.drops[this.drops.length - 1];
    this.drops.push({ icon: id, text, color, at: Math.max(this.now, last ? last.at + 0.28 : 0) });
  }

  announce(text: string): void {
    if (text === this.spoken) return;
    this.spoken = text;
    this.live.textContent = text;
  }

  draw(dt: number, view: OverlayView): void {
    byHand(this.hers, () => this.compose(dt, view));
  }

  private compose(dt: number, view: OverlayView): void {
    this.now += dt;
    const { ctx, w, h } = this;
    ctx.clearRect(0, 0, w, h);
    const left = 8 + Math.ceil(this.inset.left / this.scale);
    const right = w - 8 - Math.ceil(this.inset.right / this.scale);
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    // The glass goes past quickly. Remember where it was.
    if (view.glass) this.glass = view.glass;
    const { glass, scale } = this;
    const step = dt / 0.38;
    this.out = Math.max(0, Math.min(1, this.out + (view.inRoom ? step : -step)));
    if (view.inRoom) this.lastAction = view.action;
    const k = this.out * this.out * (3 - 2 * this.out);
    const from = (corner: Corner | undefined, x: number, y: number): Corner => {
      if (!corner || k >= 1) return { x, y };
      const at = mixCorner({ x: corner.x / scale, y: corner.y / scale }, { x, y }, k);
      return { x: Math.round(at.x), y: Math.round(at.y) };
    };
    if (k > 0) {
      const x = view.cross;
      if (x) drawCross(ctx, Math.round((x.x * 0.5 + 0.5) * w), Math.round((0.5 - x.y * 0.5) * h), x.k, x.red);
      if (view.crosshair && !view.menu) {
        const dot = from(glass?.cursor, cx, cy);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(dot.x - 2, dot.y - 2, 4, 4);
        ctx.fillStyle = view.action ? C.yellow : '#ffffff';
        ctx.fillRect(dot.x - 1, dot.y - 1, 2, 2);
      }
      ctx.globalAlpha = Math.min(1, k * 1.6);
      if (this.lastAction && !view.menu) {
        const at = from(glass?.label, left + (this.hand ? Math.ceil(50 / scale) : 0), 8);
        drawActionLabel(ctx, this.lastAction, this.lastAction.more, at.x, at.y, BACKING);
      }
      if (view.dinnerIn !== null) this.drawList(view.overtime ? 'Extra' : 'Dinner', view.dinnerIn, view.quests, from(glass?.clock, right, 8));
      ctx.globalAlpha = 1;
    }
    this.drawDrops(cx, cy);
    this.paper = view.dialogue && view.lift > 0.5 ? h - Sheet.height(view.dialogue) - 6 : Infinity;
    this.sheet.draw(view.dialogue, view.lift, view.lift < 1 ? glass?.chat ?? null : null, view.glass !== null, scale, w, h);
    if (this.note && this.now < this.note.until) {
      const lines = wrapText(this.note.text, Math.min(SHEET_W, w - 24));
      // Above the paper if there is paper, and on its way there if there was not.
      const to = view.dialogue && view.lift > 0 ? { x: this.sheet.left(scale, w) + 2, y: h - Sheet.height(view.dialogue) - 12 } : { x: left + (this.hand ? Math.ceil(84 / scale) : 0), y: h - (this.hintAlpha > 0.03 ? 26 : 8) };
      this.noteAt = this.noteAt ? mixCorner(this.noteAt, to, 1 - Math.exp(-dt * 12)) : to;
      const { x, y } = this.noteAt;
      ctx.globalAlpha = Math.min(1, (this.note.until - this.now) * 3);
      lines.forEach((l, i) => drawText(ctx, l, Math.round(x), Math.round(y) - (lines.length - i) * 11, { color: this.note!.color }));
      ctx.globalAlpha = 1;
    } else this.noteAt = null;
    if (this.noise && this.now < this.noise.until) {
      const { text } = this.noise;
      const wide = textWidth(text);
      ctx.fillStyle = 'rgba(12,9,6,0.78)';
      ctx.fillRect(Math.round(cx - wide / 2) - 6, 5, wide + 12, 16);
      drawText(ctx, text, cx, 9, { align: 'center' });
    }
    this.drawHint(dt, view.dialogue ? null : view.hint, cx, h - 3);
    // The conversation sheet is a separate layer above this canvas.
    if (view.menu) {
      const { at } = view.menu;
      const title = this.hers ? 'What to do' : 'Choose Option';
      const bottom = Math.min(h, this.paper);
      this.rows = optionMenuRect(view.menu.labels, title, at ? at.x / scale : cx, at ? at.y / scale : cy + 6, w, bottom);
      drawOptionMenu(ctx, this.rows, title, view.menu.labels, view.menu.hover);
    } else this.rows = null;
  }

  /** The line of the menu under a point on the window. */
  rowAt(x: number, y: number): number {
    return this.rows ? menuRowAt(this.rows, x / this.scale, y / this.scale) : -1;
  }

  /** CSS pixels of the bottom of the window that are paper. */
  get papered(): number {
    return Math.max(0, Math.round((this.h - this.paper + 6) * this.scale)) || 0;
  }

  /** Whether a point on the window is on the paper. */
  onPaper(x: number, y: number): boolean {
    const across = x / this.scale - this.sheet.left(this.scale, this.w);
    return y / this.scale > this.paper && across > 0 && across < SHEET_W;
  }

  private drawList(label: string, dinnerIn: number, quests: readonly MumQuest[], { x, y }: Corner): void {
    const { ctx } = this;
    const s = Math.max(0, Math.ceil(dinnerIn));
    const clock = `${label} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const lines = quests.map((q) => `${q.label} ${q.done}/${q.total}`);
    const w = Math.ceil(Math.max(textWidth(clock), ...lines.map(textWidth)));
    const gap = this.hers ? 14 : 11;
    ctx.fillStyle = BACKING;
    ctx.fillRect(x - w - 4, y - 4, w + 9, 8 + (lines.length + 1) * gap);
    drawText(ctx, clock, x, y, { align: 'right', color: s <= 60 && Math.floor(this.now * 2) % 2 ? C.red : C.orange });
    quests.forEach((q, i) => drawText(ctx, lines[i]!, x, y + 13 + i * gap, { align: 'right', color: q.done > 0 ? C.yellow : '#ff8070' }));
  }

  private drawDrops(cx: number, cy: number): void {
    this.drops = this.drops.filter((d) => this.now - d.at < 1.9);
    for (const d of this.drops) {
      const k = (this.now - d.at) / 1.9;
      if (k < 0) continue;
      const y = Math.round(cy - 46 - k * 62);
      this.ctx.globalAlpha = Math.min(1, (1 - k) * 3);
      drawText(this.ctx, d.text, cx + (d.icon ? 10 : 0), y, { align: 'center', color: d.color });
      if (d.icon) this.ctx.drawImage(icon(d.icon), Math.round(cx - textWidth(d.text) / 2 - 14), y - 6);
      this.ctx.globalAlpha = 1;
    }
  }

  private drawHint(dt: number, hint: OverlayView['hint'], cx: number, y: number): void {
    if (hint) this.lastHint = hint;
    this.hintAlpha += ((hint ? 1 : 0) - this.hintAlpha) * (1 - Math.exp(-dt * 6));
    if (this.hintAlpha < 0.03 || !this.lastHint) return;
    const { ctx } = this;
    const parts = this.lastHint.map(([k, v]) => ({ k, v, w: textWidth(k) + 8 + 5 + textWidth(v) }));
    const total = parts.reduce((a, p) => a + p.w, 0) + (parts.length - 1) * 12;
    let x = Math.round(cx - total / 2);
    ctx.globalAlpha = this.hintAlpha;
    ctx.fillStyle = 'rgba(12,9,6,0.72)';
    ctx.fillRect(x - 7, y - 16, total + 14, 18);
    for (const p of parts) {
      const kw = textWidth(p.k) + 8;
      ctx.fillStyle = '#d8d0bc';
      ctx.fillRect(x, y - 13, kw, 12);
      ctx.fillStyle = '#8a8270';
      ctx.fillRect(x, y - 2, kw, 1);
      drawText(ctx, p.k, x + 4, y - 10, { color: '#1c1710', shadow: null });
      drawText(ctx, p.v, x + kw + 5, y - 10);
      x += p.w + 12;
    }
    ctx.globalAlpha = 1;
  }

  /** For a moment, nobody can see anything. */
  dazzle(k: number): void {
    if (k < 0.01) return;
    this.ctx.fillStyle = `rgba(244,248,255,${(k * 0.92).toFixed(3)})`;
    this.ctx.fillRect(0, 0, this.w, this.h);
  }

  dispose(): void {
    this.canvas.remove();
    this.sheet.dispose();
    this.live.remove();
  }
}
