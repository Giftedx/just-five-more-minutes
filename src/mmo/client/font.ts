/**
 * The house pixel font. Mudwick is written in it; so, increasingly, is
 * Mike's bedroom. Glyphs are columns, low bit at the top, eight rows deep.
 */
const GLYPHS: Readonly<Record<string, string>> = {
  ' ': '0000', '!': '5f', '"': '030003', '#': '147f147f14', $: '242e7f3a12', '%': '2313086462', '&': '3649562050',
  "'": '03', '(': '3e41', ')': '413e', '*': '0a040a', '+': '08083e0808', ',': '8060', '-': '080808', '.': '40', '/': '601c03',
  0: '3e41413e', 1: '427f40', 2: '62514946', 3: '22494936', 4: '1c127f10', 5: '27454539', 6: '3e494932', 7: '01710907', 8: '36494936', 9: '2649493e',
  ':': '24', ';': '8064', '<': '081422', '=': '141414', '>': '221408', '?': '02510906', '@': '3e415d551e',
  A: '7e09097e', B: '7f494936', C: '3e414122', D: '7f41413e', E: '7f494941', F: '7f090901', G: '3e41497a', H: '7f08087f', I: '417f41', J: '3040403f',
  K: '7f081463', L: '7f404040', M: '7f020c027f', N: '7f06087f', O: '3e41413e', P: '7f090906', Q: '3e41615e80', R: '7f091966', S: '26494932', T: '01017f0101',
  U: '3f40403f', V: '0f3040300f', W: '3f4038403f', X: '6314081463', Y: '0304780403', Z: '61594543',
  '[': '7f41', '\\': '031c60', ']': '417f', '^': '020102', _: '80808080', '`': '0102',
  a: '2054547c', b: '7f444438', c: '38444428', d: '3844447f', e: '38545458', f: '087e0901', g: '98a4a47c', h: '7f040478', i: '7d', j: '80807d', k: '7f102844', l: '7f',
  m: '7c0478047c', n: '7c040478', o: '38444438', p: 'fc242418', q: '182424fc', r: '7c0804', s: '48545424', t: '3f4440', u: '3c40407c', v: '1c2040201c',
  w: '3c4030403c', x: '44281044', y: '9ca0a07c', z: '64544c', '{': '083641', '|': '7f', '}': '413608', '~': '08040804',
  '’': '03', '‘': '03', '“': '030003', '”': '030003', '…': '4000400040', '—': '0808080808', '–': '080808', '£': '487e494240', '•': '1818', '→': '08082a1c08', '✓': '1020100804', '×': '140814', '·': '08',
};

const CELL = 7;
const ROWS = 8;
const chars = Object.keys(GLYPHS);
const widths = new Map<string, number>();
const slots = new Map<string, number>();
chars.forEach((c, i) => {
  widths.set(c, (GLYPHS[c] ?? '').length / 2);
  slots.set(c, i);
});

const atlases = new Map<string, HTMLCanvasElement>();

function atlasFor(color: string): HTMLCanvasElement {
  const cached = atlases.get(color);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = chars.length * CELL;
  canvas.height = ROWS;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  chars.forEach((c, i) => {
    const hex = GLYPHS[c] ?? '';
    for (let col = 0; col * 2 < hex.length; col++) {
      const bits = parseInt(hex.slice(col * 2, col * 2 + 2), 16);
      for (let row = 0; row < ROWS; row++) if (bits & (1 << row)) ctx.fillRect(i * CELL + col, row, 1, 1);
    }
  });
  atlases.set(color, canvas);
  return canvas;
}

export const LINE_HEIGHT = 11;

const MOST_LINES = 500;

/** Who is holding the pen. Off, and it is Mudwick. */
let pen = false;
const PEN = '12.5px "Patrick Hand", "Comic Sans MS", cursive';
/** Nobody has ever written a list in cyan. */
const INKS: Readonly<Record<string, string>> = {
  '#ffff00': '#ffe9a8', '#00ffff': '#d4ecff', '#ff9040': '#ffd9b0', '#ff981f': '#ffe9a8', '#ff4a3a': '#ffc4b4', '#0000c8': '#1f3f94', '#4ce04c': '#dff0c4', '#ffffff': '#fffaf0',
};
const measured = new Map<string, number>();
let ruler: CanvasRenderingContext2D | null = null;

/** For as long as `draw` takes, everything is in her handwriting. */
export function byHand(on: boolean, draw: () => void): void {
  const was = pen;
  pen = on;
  try {
    draw();
  } finally {
    pen = was;
  }
}
export const handwritten = (): boolean => pen;

function penWidth(text: string): number {
  const known = measured.get(text);
  if (known !== undefined) return known;
  if (!ruler) {
    ruler = document.createElement('canvas').getContext('2d')!;
    // Anything measured before the pen arrived was measured in somebody else's writing.
    void document.fonts?.load(PEN).then(() => measured.clear(), () => undefined);
  }
  ruler.font = PEN;
  const w = ruler.measureText(text).width;
  if (measured.size >= MOST_LINES) measured.clear();
  measured.set(text, w);
  return w;
}

/** Width in font pixels (before scaling), including the gaps. */
export function textWidth(text: string): number {
  if (pen) return penWidth(text);
  let w = 0;
  for (const c of text) w += (widths.get(c) ?? 4) + 1;
  return Math.max(0, w - 1);
}

export interface TextStyle {
  color?: string;
  /** Drop-shadow colour; null for none. */
  shadow?: string | null;
  align?: 'left' | 'center' | 'right';
  scale?: number;
}

/** Whole lines, ready made. Most of what Mudwick says, it said last frame. */
const lines = new Map<string, HTMLCanvasElement>();

function lineOf(text: string, color: string, shadow: string | null): HTMLCanvasElement {
  const key = `${color}|${shadow ?? ''}|${text}`;
  const known = lines.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, textWidth(text) + 1);
  canvas.height = ROWS + 1;
  const ctx = canvas.getContext('2d')!;
  for (let pass = shadow === null ? 1 : 0; pass < 2; pass++) {
    const atlas = atlasFor(pass ? color : shadow!);
    let x = 1 - pass;
    for (const c of text) {
      const glyph = slots.has(c) ? c : '?';
      const w = widths.get(glyph) ?? 4;
      ctx.drawImage(atlas, slots.get(glyph)! * CELL, 0, w, ROWS, x, 1 - pass, w, ROWS);
      x += w + 1;
    }
  }
  // The clock says something new every second. Forget the oldest thing it said.
  if (lines.size >= MOST_LINES) lines.delete(lines.keys().next().value!);
  lines.set(key, canvas);
  return canvas;
}

/** Draws text with its cap-height top at y. */
export function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, style: TextStyle = {}): void {
  if (!text) return;
  if (pen) {
    ctx.font = PEN;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = style.align ?? 'left';
    if (style.shadow !== null) {
      ctx.strokeStyle = 'rgba(28,18,12,0.85)';
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, x, y + 7.8);
    }
    const color = style.color ?? '#ffffff';
    ctx.fillStyle = INKS[color] ?? color;
    ctx.fillText(text, x, y + 7.8);
    ctx.textAlign = 'left';
    return;
  }
  const scale = style.scale ?? 1;
  const line = lineOf(text, style.color ?? '#ffffff', style.shadow === undefined ? '#000000' : style.shadow);
  const w = (line.width - 1) * scale;
  const left = Math.round(style.align === 'center' ? x - w / 2 : style.align === 'right' ? x - w : x);
  ctx.drawImage(line, 0, 0, line.width, line.height, left, Math.round(y), line.width * scale, line.height * scale);
}

/** Greedy word wrap to a pixel width. */
export function wrapText(text: string, maxWidth: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next) > maxWidth) {
      out.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) out.push(line);
  return out;
}
