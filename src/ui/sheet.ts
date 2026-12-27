/**
 * One sheet of parchment for every conversation in the house. It can lie on
 * the glass, exactly over Mudwick's own, or along the bottom of the room, or
 * be anywhere on the way from one to the other.
 */
import { makeCanvas } from '../mmo/client/art';
import { DIALOGUE_H, drawDialogue, type DialogueView } from '../mmo/client/ui';

export interface Corner { x: number; y: number }
/** Clockwise from the top left. */
export type Quad = readonly [Corner, Corner, Corner, Corner];

export const SHEET_W = 360;
/** Statements need less paper than questions, with room for the continue line. */
const STATEMENT_H = 82;
/** Below this much lift, the glass has its own copy up. */
export const LANDING = 0.25;

/** The one projective map that puts a w by h rectangle on four given corners, as CSS likes it. */
export function matrixTo(w: number, h: number, [a, b, c, d]: Quad): number[] {
  const dx1 = b.x - c.x;
  const dx2 = d.x - c.x;
  const dx3 = a.x - b.x + c.x - d.x;
  const dy1 = b.y - c.y;
  const dy2 = d.y - c.y;
  const dy3 = a.y - b.y + c.y - d.y;
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const k = (dx1 * dy3 - dx3 * dy1) / det;
  return [
    (b.x - a.x + g * b.x) / w, (b.y - a.y + g * b.y) / w, 0, g / w,
    (d.x - a.x + k * d.x) / h, (d.y - a.y + k * d.y) / h, 0, k / h,
    0, 0, 1, 0,
    a.x, a.y, 0, 1,
  ];
}

export const mixCorner = (a: Corner, b: Corner, k: number): Corner => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** Nothing on a piece of paper stops dead. */
const eased = (k: number): number => k * k * (3 - 2 * k);

export class Sheet {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private shown = false;

  constructor(parent: HTMLElement) {
    [this.canvas, this.ctx] = makeCanvas(SHEET_W, DIALOGUE_H);
    this.canvas.className = 'overlay sheet';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.style.display = 'none';
    parent.append(this.canvas);
  }

  /** How finely it is drawn. Handwriting needs more than one dot to the pixel. */
  set grain(k: number) {
    this.canvas.width = SHEET_W * k;
    this.canvas.height = DIALOGUE_H * k;
    this.canvas.style.width = `${SHEET_W}px`;
    this.canvas.style.height = `${DIALOGUE_H}px`;
    this.ctx.setTransform(k, 0, 0, k, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  /** CSS pixels on the left that belong to somebody's thumb. */
  clear = 0;

  /** Where the left edge goes, in interface pixels: the middle, unless there is a thumb there. */
  left(scale: number, w: number): number {
    return Math.max(0, Math.min(w - SHEET_W, Math.max(Math.floor((w - SHEET_W) / 2), Math.ceil(this.clear / scale))));
  }

  static height(view: DialogueView): number {
    return view.options.length ? DIALOGUE_H : STATEMENT_H;
  }

  /**
   * `lift`: 0 on the glass, 1 in the room. `glass` is where the chat box is on
   * this window, or was when it was last `seen`; `scale` is the size of one
   * interface pixel; `w` and `h` are the window, in those.
   */
  draw(view: DialogueView | null, lift: number, glass: Quad | null, seen: boolean, scale: number, w: number, h: number): void {
    const show = view !== null && lift > 0;
    if (show !== this.shown) {
      this.shown = show;
      this.canvas.style.display = show ? '' : 'none';
    }
    if (!view || !show) return;
    const k = glass ? eased(lift) : 1;
    const paper = Math.round(DIALOGUE_H + (Sheet.height(view) - DIALOGUE_H) * k);
    this.ctx.clearRect(0, 0, SHEET_W, DIALOGUE_H);
    drawDialogue(this.ctx, { x: 0, y: 0, w: SHEET_W, h: paper }, view);
    const x = this.left(scale, w) * scale;
    const y = (h - paper - 6) * scale;
    const right = x + SHEET_W * scale;
    const foot = y + paper * scale;
    const room: Quad = [{ x, y }, { x: right, y }, { x: right, y: foot }, { x, y: foot }];
    const at = glass ? (room.map((c, i) => mixCorner(glass[i]!, c, k)) as unknown as Quad) : room;
    const { style } = this.canvas;
    style.transform = `matrix3d(${matrixTo(SHEET_W, paper, at).map((v) => +v.toFixed(7)).join()})`;
    // The last of the way down it is two sheets of the same paper. Swap them.
    style.opacity = String(seen ? Math.min(1, lift / LANDING) : 1);
  }

  dispose(): void {
    this.canvas.remove();
  }
}
