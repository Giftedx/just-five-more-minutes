/** Stone, parchment and yellow text: the parts shared by both of Mike's worlds. */
import { hash, makeCanvas } from './art';
import { drawText, handwritten, LINE_HEIGHT, textWidth, wrapText } from './font';

type Ctx = CanvasRenderingContext2D;

export interface Rect { x: number; y: number; w: number; h: number }

/** Keep the whole marker inside the clickable map, even a village away. */
export function mapArrow(dx: number, dy: number, radius: number) {
  const distance = Math.hypot(dx, dy);
  if (distance < 7) return null;
  const k = Math.min(1, (radius - 7) / distance);
  return { x: dx * k, y: dy * k, angle: Math.atan2(dy, dx) };
}

export const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

/** The same thing, for anybody approaching it with a thumb. */
export const grown = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 });

export const C = {
  yellow: '#ffff00',
  orange: '#ff981f',
  cyan: '#00ffff',
  green: '#4ce04c',
  red: '#ff4a3a',
  white: '#ffffff',
  blue: '#0000c8',
  ink: '#1c1206',
  parch: '#c8b48a',
} as const;

const stoneTile = new Map<number, HTMLCanvasElement>();
function texture(kind: 0 | 1): HTMLCanvasElement {
  const hit = stoneTile.get(kind);
  if (hit) return hit;
  const [canvas, ctx] = makeCanvas(64, 64);
  const base = kind === 0 ? [73, 64, 52] : [201, 183, 143];
  const image = ctx.createImageData(64, 64);
  for (let i = 0; i < 4096; i++) {
    const x = i % 64;
    const y = Math.floor(i / 64);
    const n = (hash(x, y, 71 + kind) - 0.5) * 9 + (hash(x >> 2, y >> 2, 73) - 0.5) * 9 + (hash(x >> 4, y >> 3, 75) - 0.5) * 7;
    for (let c = 0; c < 3; c++) image.data[i * 4 + c] = base[c]! + n;
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  stoneTile.set(kind, canvas);
  return canvas;
}

function fillTexture(ctx: Ctx, kind: 0 | 1, r: Rect): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  const t = texture(kind);
  for (let y = r.y; y < r.y + r.h; y += 64) for (let x = r.x; x < r.x + r.w; x += 64) ctx.drawImage(t, x, y);
  ctx.restore();
}

export function bevel(ctx: Ctx, r: Rect, light: string, dark: string): void {
  ctx.fillStyle = light;
  ctx.fillRect(r.x, r.y, r.w, 1);
  ctx.fillRect(r.x, r.y, 1, r.h);
  ctx.fillStyle = dark;
  ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1);
  ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
}

export function stonePanel(ctx: Ctx, r: Rect): void {
  fillTexture(ctx, 0, r);
  bevel(ctx, r, '#8a7d68', '#1c1710');
  bevel(ctx, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, '#5f5442', '#2c251a');
}

export function parchmentPanel(ctx: Ctx, r: Rect): void {
  ctx.fillStyle = '#2c2010';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  fillTexture(ctx, 1, { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4 });
  bevel(ctx, { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4 }, '#efe0b8', '#8a744a');
}

/** A page out of the pad by the phone. */
function notepaper(ctx: Ctx, r: Rect): void {
  ctx.fillStyle = 'rgba(20,12,8,0.35)';
  ctx.fillRect(r.x + 1, r.y + 2, r.w - 1, r.h - 2);
  ctx.fillStyle = '#f6f0df';
  ctx.fillRect(r.x, r.y, r.w - 1, r.h - 1);
  ctx.fillStyle = '#9db7cf66';
  for (let y = r.y + LINE_HEIGHT + 6; y < r.y + r.h - 3; y += LINE_HEIGHT) ctx.fillRect(r.x, y, r.w - 1, 0.5);
}

export function button(ctx: Ctx, r: Rect, label: string, state: { hot?: boolean; disabled?: boolean; on?: boolean } = {}): void {
  ctx.fillStyle = state.disabled ? '#4a4234' : state.on ? '#7a2f22' : state.hot ? '#8a6a3c' : '#6a5436';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  bevel(ctx, r, state.on ? '#3a120c' : '#b49a68', state.on ? '#c8705a' : '#241a0c');
  drawText(ctx, label, r.x + r.w / 2, r.y + Math.floor((r.h - 7) / 2), {
    align: 'center', color: state.disabled ? '#8a8070' : state.hot ? C.white : C.yellow,
  });
}

export function progressBar(ctx: Ctx, r: Rect, f: number, color = '#d8a020'): void {
  ctx.fillStyle = '#17110a';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  const w = Math.round((r.w - 2) * Math.max(0, Math.min(1, f)));
  ctx.fillStyle = color;
  ctx.fillRect(r.x + 1, r.y + 1, w, r.h - 2);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(r.x + 1, r.y + 1, w, 1);
}

/** How long a click stays clicked. */
export const CROSS_MS = 400;
/** Yellow for going somewhere, red for doing something when he gets there. `k` runs 0..1. */
export function drawCross(ctx: Ctx, x: number, y: number, k: number, red: boolean): void {
  const r = 6 * (1 - k) + 1;
  ctx.strokeStyle = red ? '#ff3a2a' : '#ffe93a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - r, y - r);
  ctx.lineTo(x + r, y + r);
  ctx.moveTo(x + r, y - r);
  ctx.lineTo(x - r, y + r);
  ctx.stroke();
  ctx.lineWidth = 1;
}

// ----- what can be done to things ----------------------------------------------

/** Yellow for people, orange for things that fit in a pocket, blue for everything bolted down. */
export type Tone = 'npc' | 'item' | 'player';
export interface Label { label: string; tone?: Tone | undefined; /** How hard it is, and what colour that should make him feel. */ level?: { is: number; you: number } | undefined }

const TONES: Readonly<Record<Tone, string>> = { npc: C.yellow, item: '#ff9040', player: C.white };
const levelText = (l: Label): string => (l.level ? ` (level-${l.level.is})` : '');
export const labelWidth = (l: Label): number => textWidth(l.label + levelText(l)) + 3;

/** White verb, coloured noun, and a warning. Returns where it stopped. */
export function drawLabel(ctx: Ctx, l: Label, x: number, y: number, hot = false): number {
  const put = (text: string, color: string): void => {
    drawText(ctx, text, x, y, { color: hot && color === C.white ? C.yellow : color });
    x += textWidth(text) + 1;
  };
  const [verb = '', ...rest] = l.label.split(' ');
  // "here" is not a thing.
  if (!rest.length || l.label === 'Walk here') {
    put(l.label, C.white);
    return x;
  }
  put(`${verb} `, C.white);
  const [thing = '', target] = rest.join(' ').split(' -> ');
  put(thing, l.tone ? TONES[l.tone] : C.cyan);
  if (target) {
    put(' -> ', C.white);
    put(target, target === 'Mum' ? TONES.npc : C.cyan);
  }
  if (l.level) put(levelText(l), l.level.is > l.level.you + 3 ? C.red : l.level.is > l.level.you ? C.orange : l.level.is < l.level.you ? C.green : C.yellow);
  return x;
}

/** "Attack Goblin (level-2) / 3 more options". The most important sentence in the world. */
export function drawActionLabel(ctx: Ctx, l: Label, more: number, x: number, y: number, backing?: string): void {
  const options = more > 0 ? ` / ${more} more option${more === 1 ? '' : 's'}` : '';
  if (backing) {
    ctx.fillStyle = backing;
    ctx.fillRect(x - 4, y - 4, Math.ceil(labelWidth(l) + textWidth(options)) + 8, handwritten() ? 20 : 16);
  }
  x = drawLabel(ctx, l, x, y);
  if (options) drawText(ctx, options, x, y);
}

/** Black on cream, wherever the mouse has stopped. */
export function drawTip(ctx: Ctx, lines: readonly string[], x: number, y: number, maxW: number, maxH: number): void {
  const w = Math.max(...lines.map(textWidth)) + 8;
  const h = lines.length * LINE_HEIGHT + 5;
  const r: Rect = { x: Math.min(maxW - w - 2, Math.round(x)), y: Math.min(maxH - h - 2, Math.round(y)), w, h };
  ctx.fillStyle = '#ffffa0';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  bevel(ctx, r, '#000000', '#000000');
  lines.forEach((line, i) => drawText(ctx, line, r.x + 4, r.y + 4 + i * LINE_HEIGHT, { color: '#000000', shadow: null }));
}

// ----- Choose Option -----------------------------------------------------------

/** How tall each line is. Fingers are wider than arrows. */
export const MENU_ROW = { h: 12 };

/** Which line of a menu a point is on, or -1. */
export const menuRowAt = (r: Rect, x: number, y: number): number => (x >= r.x && x < r.x + r.w ? Math.floor((y - r.y - 15) / MENU_ROW.h) : -1);

/** Where a right-click menu goes: under the cursor, but not off the edge. */
export function optionMenuRect(labels: readonly Label[], title: string, x: number, y: number, maxW: number, maxH: number): Rect {
  const w = Math.max(textWidth(title), ...labels.map(labelWidth)) + 9;
  const h = 17 + labels.length * MENU_ROW.h;
  return { x: Math.max(2, Math.min(maxW - w - 2, Math.round(x - w / 2))), y: Math.max(2, Math.min(maxH - h - 2, Math.round(y))), w, h };
}

export function drawOptionMenu(ctx: Ctx, r: Rect, title: string, labels: readonly Label[], hover: number): void {
  if (handwritten()) {
    ctx.fillStyle = 'rgba(28,18,12,0.82)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    if (hover >= 0) {
      ctx.fillStyle = 'rgba(255,240,200,0.2)';
      ctx.fillRect(r.x + 2, r.y + 15 + hover * MENU_ROW.h, r.w - 4, MENU_ROW.h);
    }
    drawText(ctx, title, r.x + 4, r.y + 3, { color: '#c8b898', shadow: null });
    labels.forEach((label, i) => void drawLabel(ctx, label, r.x + 5, r.y + 17 + i * MENU_ROW.h + (MENU_ROW.h - 12) / 2, hover === i));
    return;
  }
  ctx.fillStyle = '#5d5447';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = '#000000';
  ctx.fillRect(r.x + 1, r.y + 1, r.w - 2, 12);
  bevel(ctx, r, '#000000', '#000000');
  drawText(ctx, title, r.x + 4, r.y + 4, { color: '#5d5447', shadow: null });
  labels.forEach((label, i) => void drawLabel(ctx, label, r.x + 5, r.y + 17 + i * MENU_ROW.h + (MENU_ROW.h - 12) / 2, hover === i));
}

// ----- dialogue ------------------------------------------------------------------

export interface DialogueView {
  /** Who is talking, as shown on the title line. */
  speaker: string;
  text: string;
  /** Characters revealed so far. */
  shown: number;
  options: readonly string[];
  hover: number;
  /** 0..1 of the time left to answer; null hides the timer. */
  timeLeft: number | null;
  head: CanvasImageSource | null;
  /** She wants an answer, and the answers are somewhere else. */
  waiting?: boolean;
  /** Mike's lines put his head on the right, like the games taught him. */
  headRight: boolean;
}

export const DIALOGUE_H = 108;
const HEAD = 56;

/** The clock needs its own column even when Mum calls from downstairs. */
export function dialogueRows(r: Rect, view: DialogueView): { rows: Rect; timer: Rect } {
  const gutter = view.head || view.timeLeft !== null ? HEAD : 0;
  const h = view.options.length * 12;
  return {
    rows: { x: r.x + 10 + (view.headRight ? 0 : gutter), y: r.y + r.h - 7 - h, w: r.w - 20 - gutter, h },
    timer: { x: view.headRight ? r.x + r.w - 58 : r.x + 8, y: r.y + 70, w: 50, h: 5 },
  };
}

/** Which reply row a point is over (0-3), or -1. */
export function dialogueOptionAt(r: Rect, view: DialogueView, x: number, y: number): number {
  if (view.options.length === 0 || !inside(r, x, y)) return -1;
  const { rows } = dialogueRows(r, view);
  return inside(rows, x, y) ? Math.floor((y - rows.y) / 12) : -1;
}

/**
 * The one conversation box. Mudwick draws it where its chat goes; the bedroom
 * draws the very same box on the air.
 */
export function drawDialogue(ctx: Ctx, r: Rect, view: DialogueView): void {
  if (handwritten()) notepaper(ctx, r);
  else parchmentPanel(ctx, r);
  const hx = view.headRight ? r.x + r.w - HEAD - 6 : r.x + 6;
  ctx.imageSmoothingEnabled = handwritten();
  if (view.head) ctx.drawImage(view.head, hx, r.y + (view.options.length ? 8 : Math.floor((r.h - HEAD) / 2)), HEAD, HEAD);
  const room = view.head ? HEAD + 6 : 6;
  const tx = view.headRight ? r.x + 10 : r.x + room + 6;
  const tw = r.w - room - (view.head ? 18 : 12);
  const centre = tx + tw / 2;
  const asking = view.options.length > 0;
  const lines = wrapText(view.text, tw);
  // Words with no questions attached sit in the middle of the paper above the continue prompt.
  const showContinue = !asking && view.shown >= view.text.length && !view.waiting;
  const top = asking ? r.y + 7 : r.y + Math.max(6, Math.floor((r.h - 26 - lines.length * LINE_HEIGHT) / 2));
  drawText(ctx, view.speaker, centre, top, { color: '#8a1408', shadow: null, align: 'center' });
  let left = Math.floor(view.shown);
  let y = top + (asking ? 12 : 14);
  for (const line of lines) {
    if (left <= 0) break;
    const x = centre - textWidth(line) / 2;
    drawText(ctx, line.slice(0, left), x, y, { color: C.ink, shadow: null });
    left -= line.length + 1;
    y += LINE_HEIGHT;
  }
  if (showContinue) {
    drawText(ctx, 'Click here to continue', centre, r.y + r.h - 14, { color: C.blue, shadow: null, align: 'center' });
  }
  if (asking) {
    const { rows, timer } = dialogueRows(r, view);
    view.options.forEach((o, i) => {
      const rowY = rows.y + i * 12;
      const hot = view.hover === i;
      if (hot) {
        ctx.fillStyle = 'rgba(120,30,10,0.14)';
        ctx.fillRect(rows.x, rowY, rows.w, 12);
      }
      drawText(ctx, `${i + 1}`, rows.x + 4, rowY, { color: '#8a1408', shadow: null });
      drawText(ctx, o, rows.x + 15, rowY, { color: hot ? '#a01808' : C.blue, shadow: null });
    });
    if (view.timeLeft !== null) {
      progressBar(ctx, timer, view.timeLeft, view.timeLeft < 0.3 ? '#c03a20' : '#7a9a3a');
    }
  }
}
