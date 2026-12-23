/**
 * What Daniel sees when he is not looking at the screen: exactly the same
 * interface, because by October 2004 it had stopped switching off.
 */
import { icon, makeCanvas, type IconId } from '../mmo/client/art';
import { drawActionLabel, type MumQuest } from '../mmo/client/client';
import { drawText, textWidth, wrapText } from '../mmo/client/font';
import { C, DIALOGUE_H, drawCross, drawDialogue, drawOptionMenu, optionMenuRect, type DialogueView } from '../mmo/client/ui';

export interface RoomMenu { labels: readonly string[]; hover: number }

export interface OverlayView {
  /** In the bedroom, as opposed to behind the glass. */
  inRoom: boolean;
  /** "Take Mug", and how many more things could be done to it. */
  action: { label: string; more: number } | null;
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
  private now = 0;

  constructor(parent: HTMLElement) {
    [this.canvas, this.ctx] = makeCanvas(1, 1);
    this.canvas.className = 'overlay';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.live = document.createElement('div');
    this.live.className = 'live';
    this.live.setAttribute('aria-live', 'polite');
    parent.append(this.canvas, this.live);
    this.resize();
  }

  resize(): void {
    const scale = Math.max(window.innerHeight >= 560 ? 2 : 1, Math.floor(window.innerHeight / 340));
    this.w = Math.ceil(window.innerWidth / scale);
    this.h = Math.ceil(window.innerHeight / scale);
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.canvas.style.width = `${this.w * scale}px`;
    this.canvas.style.height = `${this.h * scale}px`;
  }

  /** Yellow text, bottom left. The narrator of his childhood. */
  say(text: string, color: string = C.yellow, seconds = 4.5): void {
    this.note = { text, until: this.now + seconds, color };
    this.announce(text);
  }

  /** Paperwork is read in silence. */
  hush(): void {
    this.note = null;
    this.drops = [];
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
    this.now += dt;
    const { ctx, w, h } = this;
    ctx.clearRect(0, 0, w, h);
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    if (view.inRoom) {
      const x = view.cross;
      if (x) drawCross(ctx, Math.round((x.x * 0.5 + 0.5) * w), Math.round((0.5 - x.y * 0.5) * h), x.k, x.red);
      if (view.crosshair && !view.menu) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(cx - 2, cy - 2, 4, 4);
        ctx.fillStyle = view.action ? C.yellow : '#ffffff';
        ctx.fillRect(cx - 1, cy - 1, 2, 2);
      }
      if (view.action && !view.menu) {
        drawActionLabel(ctx, view.action.label, view.action.more > 0 ? ` / ${view.action.more} more option${view.action.more === 1 ? '' : 's'}` : '', 8, 8);
      }
      if (view.dinnerIn !== null) this.drawList(view.overtime ? 'Extra' : 'Dinner', view.dinnerIn, view.quests);
    }
    if (view.menu) {
      const r = optionMenuRect(view.menu.labels, 'Choose Option', cx, cy + 6, w, h);
      drawOptionMenu(ctx, r, 'Choose Option', view.menu.labels, view.menu.hover);
    }
    this.drawDrops(cx, cy);
    let floor = h - 8;
    if (view.dialogue) {
      const bw = Math.min(400, w - 16);
      // Statements need less paper than questions.
      const bh = view.dialogue.options.length ? DIALOGUE_H : 72;
      floor -= bh + 4;
      drawDialogue(ctx, { x: Math.floor((w - bw) / 2), y: h - bh - 6, w: bw, h: bh }, view.dialogue);
    }
    if (this.note && this.now < this.note.until) {
      const lines = wrapText(this.note.text, Math.min(420, w - 24));
      ctx.globalAlpha = Math.min(1, (this.note.until - this.now) * 3);
      lines.forEach((l, i) => drawText(ctx, l, view.dialogue ? cx : 8, floor - (lines.length - i) * 11, { color: this.note!.color, align: view.dialogue ? 'center' : 'left' }));
      ctx.globalAlpha = 1;
    }
    this.drawHint(dt, view.dialogue ? null : view.hint, cx, h - 3);
  }

  private drawList(label: string, dinnerIn: number, quests: readonly MumQuest[]): void {
    const { ctx, w } = this;
    const x = w - 8;
    const s = Math.max(0, Math.ceil(dinnerIn));
    drawText(ctx, `${label} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, x, 8, { align: 'right', color: s <= 60 ? (Math.floor(this.now * 2) % 2 ? C.red : C.orange) : C.orange });
    quests.forEach((q, i) => drawText(ctx, `${q.label} ${q.done}/${q.total}`, x, 21 + i * 11, { align: 'right', color: q.done > 0 ? C.yellow : C.red }));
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

  dispose(): void {
    this.canvas.remove();
    this.live.remove();
  }
}
