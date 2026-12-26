/** Full-screen things that are not the game: logging in, and pretending not to. */
import { hash, makeCanvas, person, PLAYER_OUTFIT, scenery } from './art';
import { drawText, textWidth, wrapText } from './font';
import { bevel, button, C, inside, stonePanel, type Rect } from './ui';

type Ctx = CanvasRenderingContext2D;

export const SCREEN_W = 512;
export const SCREEN_H = 384;

export const LOGIN_BUTTON: Rect = { x: 176, y: 252, w: 160, h: 26 };

let backdrop: HTMLCanvasElement | null = null;

/** The dithered evening, painted once. */
function dusk(main: Ctx, now: number): void {
  if (!backdrop) {
    const [canvas, ctx] = makeCanvas(SCREEN_W, SCREEN_H);
    paintDusk(ctx);
    backdrop = canvas;
  }
  main.drawImage(backdrop, 0, 0);
  for (let i = 0; i < 70; i++) {
    if ((now / 900 + hash(i, 4) * 3) % 3 < 0.3) continue;
    main.fillStyle = i % 5 ? '#c8c0e0' : '#ffffff';
    main.fillRect(Math.floor(hash(i, 1) * SCREEN_W), Math.floor(hash(i, 2) * 90), 1, 1);
  }
}

function paintDusk(ctx: Ctx): void {
  const bands = ['#1a1636', '#2a1e48', '#46285a', '#6e3560', '#9c4858', '#cc6a4a', '#e8944a', '#f4b860'];
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < 230; y += 2) {
    const f = (y / 230) * (bands.length - 1);
    const i = Math.floor(f);
    ctx.fillStyle = bands[i]!;
    ctx.fillRect(0, y, SCREEN_W, 2);
    ctx.fillStyle = bands[Math.min(bands.length - 1, i + 1)]!;
    for (let x = 0; x < SCREEN_W; x += 2) if ((f - i) * 16 > bayer[((y / 2) % 4) * 4 + ((x / 2) % 4)]!) ctx.fillRect(x, y, 2, 2);
  }
  const ridge = (seed: number, base: number, amp: number, color: string, cell: number): void => {
    ctx.fillStyle = color;
    for (let x = 0; x < SCREEN_W; x += 2) {
      const h = base + Math.sin(x / cell + seed) * amp + Math.sin(x / (cell * 0.37) + seed * 3) * amp * 0.35;
      ctx.fillRect(x, Math.round(h), 2, SCREEN_H);
    }
  };
  ridge(1, 176, 16, '#3a2450', 60);
  ctx.fillStyle = '#2a1a3e';
  // A rise under the keep. The far ridge dips below the foot of both towers.
  for (let x = 280; x < SCREEN_W; x += 2) {
    const y = 171 + Math.floor(Math.abs(x - 398) ** 2 / 205);
    ctx.fillRect(x, y, 2, SCREEN_H);
  }
  for (const [x, y, w, h] of [[352, 120, 18, 60], [384, 134, 30, 50], [426, 112, 16, 70], [366, 144, 64, 40]] as const) ctx.fillRect(x, y, w, h);
  for (const [x, y] of [[352, 116], [360, 116], [426, 108], [434, 108]] as const) ctx.fillRect(x, y, 5, 5);
  for (let x = 372; x < 426; x += 8) ctx.fillRect(x, 140, 4, 4);
  ctx.fillStyle = '#523055';
  for (const [x, y] of [[352, 120], [384, 134], [426, 112]] as const) ctx.fillRect(x, y, 4, 42);
  ctx.fillStyle = '#f4b860';
  for (const [x, y] of [[358, 134], [398, 148], [432, 126]] as const) ctx.fillRect(x, y, 3, 5);
  ridge(4, 214, 12, '#20301e', 90);
  ridge(7, 244, 7, '#16240f', 45);
}

/** The Mudwick wordmark, chiselled at some expense in 2003. */
export function drawLogo(ctx: Ctx, cx: number, y: number): void {
  const word = 'MUDWICK';
  const scale = 7;
  for (let d = 5; d >= 1; d--) drawText(ctx, word, cx, y + d, { align: 'center', scale, shadow: null, color: d > 3 ? '#1c0f06' : '#5f3a16' });
  drawText(ctx, word, cx, y, { align: 'center', scale, shadow: null, color: '#e8b23c' });
  // Gilding: lighter towards the top edge.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, SCREEN_W, 21);
  ctx.clip();
  drawText(ctx, word, cx, y, { align: 'center', scale, shadow: null, color: '#ffe48a' });
  ctx.restore();
  drawText(ctx, 'O N L I N E', cx, y + 60, { align: 'center', scale: 2, color: '#f0e0b0' });
}

export interface LoginView {
  phase: 'welcome' | 'connecting';
  /** 0..1 while connecting. */
  progress: number;
  pointer: { x: number; y: number } | null;
  subtitle: string;
}

const MODEM_LINES = ['Dialling…', 'Asking the phone nicely…', 'Screaming…', 'Screaming (friendly)…', 'Loading goblins…', 'Loading more goblins…'];

export function drawLogin(ctx: Ctx, now: number, view: LoginView): void {
  dusk(ctx, now);
  const fire = scenery('campfire', Math.floor(now / 130) % 4).image;
  ctx.globalAlpha = 0.16 + Math.sin(now / 110) * 0.02;
  ctx.fillStyle = '#ffb050';
  for (const r of [70, 50, 32]) {
    ctx.beginPath();
    ctx.ellipse(92, 322, r, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.drawImage(fire, 68, 280, 48, 60);
  ctx.drawImage(person(PLAYER_OUTFIT, 'left', 0, 'none', 0), 100, 272, 68, 72);
  ctx.drawImage(scenery('oak', 1).image, 400, 222, 132, 156);
  ctx.drawImage(scenery('sign').image, 344, 300, 48, 56);
  drawLogo(ctx, SCREEN_W / 2, 46);
  const panel: Rect = { x: 146, y: 158, w: 220, h: 134 };
  stonePanel(ctx, panel);
  drawText(ctx, 'Welcome back to Mudwick', 256, 170, { align: 'center', color: C.yellow });
  drawText(ctx, 'Username: MikeTheMan91', 176, 192);
  drawText(ctx, `Password: *********${Math.floor(now / 400) % 2 ? '|' : ''}`, 176, 207);
  drawText(ctx, view.subtitle, 256, 230, { align: 'center', color: '#d8c8a0' });
  if (view.phase === 'welcome') {
    const hot = view.pointer !== null && inside(LOGIN_BUTTON, view.pointer.x, view.pointer.y);
    button(ctx, LOGIN_BUTTON, 'Click here to play', { hot });
  } else {
    ctx.fillStyle = '#17110a';
    ctx.fillRect(LOGIN_BUTTON.x, LOGIN_BUTTON.y, LOGIN_BUTTON.w, LOGIN_BUTTON.h);
    ctx.fillStyle = '#8c1c10';
    ctx.fillRect(LOGIN_BUTTON.x + 2, LOGIN_BUTTON.y + 2, Math.round((LOGIN_BUTTON.w - 4) * view.progress), LOGIN_BUTTON.h - 4);
    drawText(ctx, MODEM_LINES[Math.min(MODEM_LINES.length - 1, Math.floor(view.progress * MODEM_LINES.length))]!, 256, LOGIN_BUTTON.y + 10, { align: 'center' });
  }
  drawText(ctx, 'Never tell anyone your password. Not even Mum. She will write it on the calendar.', 256, 366, { align: 'center', color: '#b8c8a0' });
}

/** A very convincing document. It gets one line longer every time. */
export function drawHomework(ctx: Ctx, now: number, essay: string): void {
  ctx.fillStyle = '#3a6ea5';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  const win: Rect = { x: 6, y: 6, w: SCREEN_W - 12, h: SCREEN_H - 32 };
  ctx.fillStyle = '#d4d0c8';
  ctx.fillRect(win.x, win.y, win.w, win.h);
  bevel(ctx, win, '#ffffff', '#404040');
  for (let i = 0; i < win.w - 6; i++) {
    const k = i / win.w;
    ctx.fillStyle = `rgb(${Math.round(10 + 156 * k)},${Math.round(36 + 166 * k)},${Math.round(106 + 134 * k)})`;
    ctx.fillRect(win.x + 3 + i, win.y + 3, 1, 15);
  }
  drawText(ctx, 'homework.doc - Very Real Word Processor', win.x + 9, win.y + 7, { shadow: null });
  for (const [i, g] of ['_', '□', '×'].entries()) {
    const b: Rect = { x: win.x + win.w - 50 + i * 15, y: win.y + 5, w: 13, h: 11 };
    ctx.fillStyle = '#d4d0c8';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    bevel(ctx, b, '#ffffff', '#404040');
    if (g === '□') bevel(ctx, { x: b.x + 3, y: b.y + 2, w: 7, h: 6 }, '#000000', '#000000');
    else drawText(ctx, g, b.x + 5, b.y + 2, { color: '#000000', shadow: null });
  }
  drawText(ctx, 'File   Edit   View   Insert   Format   Tools   Goblins   Help', win.x + 10, win.y + 25, { color: '#000000', shadow: null });
  ctx.fillStyle = '#808080';
  ctx.fillRect(win.x + 3, win.y + 40, win.w - 6, win.h - 58);
  const page: Rect = { x: 76, y: 54, w: 360, h: win.h - 66 };
  ctx.fillStyle = '#303030';
  ctx.fillRect(page.x + 3, page.y + 3, page.w, page.h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(page.x, page.y, page.w, page.h);
  const title = 'THE TUDORS';
  drawText(ctx, title, 256, page.y + 26, { align: 'center', scale: 2, color: '#101010', shadow: null });
  ctx.fillStyle = '#101010';
  ctx.fillRect(256 - textWidth(title), page.y + 43, textWidth(title) * 2, 1);
  drawText(ctx, 'by Mike', 256, page.y + 50, { align: 'center', color: '#404040', shadow: null });
  const lines = wrapText(essay, 148);
  lines.forEach((line, i) => drawText(ctx, line, page.x + 32, page.y + 74 + i * 20, { scale: 2, color: '#181818', shadow: null }));
  const last = lines[lines.length - 1] ?? '';
  if (Math.floor(now / 450) % 2) {
    ctx.fillStyle = '#101010';
    ctx.fillRect(page.x + 34 + textWidth(last) * 2, page.y + 72 + (lines.length - 1) * 20, 1, 17);
  }
  drawText(ctx, `Page 1 of 1      Words: ${essay.split(' ').length}      Required: 1,500`, win.x + 10, win.y + win.h - 13, { color: '#000000', shadow: null });
  ctx.fillStyle = '#245edc';
  ctx.fillRect(0, SCREEN_H - 24, SCREEN_W, 24);
  ctx.fillStyle = '#4d86f0';
  ctx.fillRect(0, SCREEN_H - 24, SCREEN_W, 2);
  ctx.fillStyle = '#3c9a3c';
  ctx.fillRect(0, SCREEN_H - 23, 58, 23);
  drawText(ctx, 'start', 18, SCREEN_H - 15);
  ctx.fillStyle = '#1a48b0';
  ctx.fillRect(64, SCREEN_H - 21, 120, 18);
  drawText(ctx, 'homework.doc', 74, SCREEN_H - 15);
  ctx.fillStyle = '#2f6ae0';
  ctx.fillRect(188, SCREEN_H - 21, 120, 18);
  drawText(ctx, 'definitely nothing', 198, SCREEN_H - 15);
}

export function drawDisconnected(ctx: Ctx, r: Rect, now: number): void {
  const box: Rect = { x: r.x + 8, y: r.y + 8, w: 214, h: 40 };
  ctx.fillStyle = '#000000';
  ctx.fillRect(box.x, box.y, box.w, box.h);
  bevel(ctx, box, '#ffffff', '#ffffff');
  drawText(ctx, 'Connection lost', box.x + box.w / 2, box.y + 9, { align: 'center' });
  drawText(ctx, `Please wait - Auntie Linda is talking${'.'.repeat(1 + (Math.floor(now / 500) % 3))}`, box.x + box.w / 2, box.y + 22, { align: 'center', color: '#d8c8a0' });
}
