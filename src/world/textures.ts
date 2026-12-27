/** Wallpaper, wood, and everything Mike has blu-tacked to it. */
import * as THREE from 'three';
import { hash, person, GOBLIN_OUTFITS } from '../mmo/client/art';
import { drawText } from '../mmo/client/font';

type Ctx = CanvasRenderingContext2D;

export function toTexture(canvas: HTMLCanvasElement, repeat?: [number, number]): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

/**
 * For painting once and hanging up. The browser would rather paint on the graphics
 * card, and then everybody waits while the picture is fetched back off it.
 */
export function makePicture(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return [canvas, ctx];
}

function paint(w: number, h: number, draw: (ctx: Ctx) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const [canvas, ctx] = makePicture(w, h);
  draw(ctx);
  return toTexture(canvas, repeat);
}

function noise(ctx: Ctx, w: number, h: number, amount: number, scaleX = 1, scaleY = 1, seed = 1): void {
  const img = ctx.getImageData(0, 0, w, h);
  const { data } = img;
  // One number for each speck. A speck is bigger than a dot in most of these.
  const row = new Float64Array(Math.ceil(w / scaleX));
  let done = -1;
  for (let y = 0; y < h; y++) {
    const at = Math.floor(y / scaleY);
    if (at !== done) for (let k = 0; k < row.length; k++) row[k] = (hash(k, at, seed) - 0.5) * amount;
    done = at;
    for (let x = 0; x < w; x++) {
      const n = row[Math.floor(x / scaleX)]!;
      const i = (y * w + x) * 4;
      data[i] = data[i]! + n;
      data[i + 1] = data[i + 1]! + n;
      data[i + 2] = data[i + 2]! + n;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export const carpet = (): THREE.CanvasTexture => paint(256, 256, (ctx) => {
  ctx.fillStyle = '#7f909a';
  ctx.fillRect(0, 0, 256, 256);
  noise(ctx, 256, 256, 34, 1, 1, 3);
  noise(ctx, 256, 256, 16, 3, 3, 4);
}, [7, 6]);

export const wall = (): THREE.CanvasTexture => paint(256, 256, (ctx) => {
  ctx.fillStyle = '#e9dcc0';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#97785115';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 8, 256);
    ctx.fillRect(x + 10, 0, 1, 256);
  }
  noise(ctx, 256, 256, 7, 2, 2, 5);
  noise(ctx, 256, 256, 6, 5, 7, 6);
}, [4, 2]);

export function wood(base: string, dark: string, repeat: [number, number] = [1, 1]): THREE.CanvasTexture {
  return paint(512, 128, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = dark;
    for (let i = 0; i < 46; i++) {
      const y = i * 2.9;
      ctx.globalAlpha = 0.1 + hash(i, 1, 21) * 0.24;
      ctx.lineWidth = 0.6 + hash(i, 2, 21) * 1.6;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const yy = y + Math.sin(x / 70 + hash(i, 3, 21) * 2) * 2.4 + Math.sin(x / 190) * 5;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    for (const [x, y] of [[96, 40], [330, 88], [452, 26]] as const) {
      for (let r = 9; r > 0; r -= 2) {
        ctx.globalAlpha = 0.2;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.8, r * 0.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    noise(ctx, 512, 128, 8, 6, 1, 8);
  }, repeat);
}

/** Planets. He has outgrown them. Nobody has told the duvet. */
export const duvet = (): THREE.CanvasTexture => paint(512, 512, (ctx) => {
  ctx.fillStyle = '#26356e';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = i % 4 ? '#8fa2dc' : '#f4e8b0';
    const s = 1 + hash(i, 5, 31) * 2.6;
    ctx.fillRect(hash(i, 1, 31) * 512, hash(i, 2, 31) * 512, s, s);
  }
  const planets = ['#e2703a', '#e8b23c', '#6fb0a8', '#c8566a', '#9a7ac8'];
  for (let i = 0; i < 15; i++) {
    const x = ((i % 4) + 0.5 + (hash(i, 3, 32) - 0.5) * 0.4) * 128;
    const y = (Math.floor(i / 4) + 0.5 + (hash(i, 4, 32) - 0.5) * 0.4) * 128;
    const r = 15 + hash(i, 6, 32) * 19;
    ctx.fillStyle = planets[i % 5]!;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x - r * 0.9, y - r * 0.3, r * 1.8, r * 0.22);
    ctx.fillStyle = 'rgba(10,10,50,0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, -0.6, 2.2);
    ctx.fill();
    if (i % 3 === 0) {
      ctx.strokeStyle = '#f4e8b0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.6, r * 0.45, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  noise(ctx, 512, 512, 10, 1, 1, 9);
}, [1, 1]);

export const rug = (): THREE.CanvasTexture => paint(512, 340, (ctx) => {
  ctx.fillStyle = '#8c2f2c';
  ctx.fillRect(0, 0, 512, 340);
  const band = (inset: number, color: string, w: number): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.strokeRect(inset, inset, 512 - inset * 2, 340 - inset * 2);
  };
  band(14, '#e8d6a8', 8);
  band(30, '#2f4a6a', 14);
  band(46, '#e8d6a8', 4);
  for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) {
    const cx = 96 + x * 80;
    const cy = 92 + y * 78;
    for (const [r, c] of [[30, '#e8d6a8'], [22, '#2f4a6a'], [12, '#d98a3a']] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.fill();
    }
  }
  noise(ctx, 512, 340, 36, 2, 3, 11);
});

const jitter = (i: number): number => (hash(i, 9, 55) - 0.5);

/** GOBLIN SEASON. The poster above the bed. */
export const goblinPoster = (): THREE.CanvasTexture => paint(384, 560, (ctx) => {
  const g = ctx.createLinearGradient(0, 0, 0, 560);
  g.addColorStop(0, '#1a1636');
  g.addColorStop(0.5, '#7a3560');
  g.addColorStop(1, '#e8944a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 384, 560);
  ctx.fillStyle = '#f7e6b0';
  ctx.beginPath();
  ctx.arc(192, 210, 104, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#20122e';
  for (const [x, y, w, h] of [[36, 250, 36, 200], [84, 290, 80, 160], [300, 230, 42, 220], [230, 300, 90, 160]] as const) {
    ctx.fillRect(x, y, w, h);
    for (let i = 0; i < w; i += 14) ctx.fillRect(x + i, y - 9, 8, 10);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(person({ ...GOBLIN_OUTFITS.hobgoblin, skin: '#6f9a3e' }, 'down', 0, 'sword', 0), 40, 170, 306, 324);
  ctx.fillStyle = '#17240f';
  ctx.fillRect(0, 470, 384, 90);
  drawText(ctx, 'MUDWICK', 192, 24, { align: 'center', scale: 8, color: '#ffe48a', shadow: '#3a1408' });
  drawText(ctx, 'Your goblins miss you.', 192, 490, { align: 'center', scale: 3, color: '#ffe48a' });
  drawText(ctx, 'FREE ON THE COVER OF PC BYTE, ISSUE 41', 192, 530, { align: 'center', scale: 1, color: '#c8b890' });
  noise(ctx, 384, 560, 10, 1, 1, 12);
});

/** Four angry young men in matching jumpers. */
export const bandPoster = (): THREE.CanvasTexture => paint(420, 420, (ctx) => {
  const g = ctx.createRadialGradient(210, 165, 24, 210, 180, 260);
  g.addColorStop(0, '#44202c');
  g.addColorStop(0.55, '#251a22');
  g.addColorStop(1, '#141318');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 420, 420);
  ctx.fillStyle = '#b02a24';
  ctx.fillRect(0, 290, 420, 60);
  for (let i = 0; i < 4; i++) {
    const x = 66 + i * 96;
    ctx.fillStyle = '#2e2e36';
    ctx.fillRect(x - 40, 190, 80, 140);
    ctx.fillStyle = '#b02a24';
    for (let y = 205; y < 330; y += 24) ctx.fillRect(x - 40, y, 80, 9);
    ctx.fillStyle = '#d8b090';
    ctx.beginPath();
    ctx.ellipse(x, 146, 27, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ['#111', '#6a1c4a', '#111', '#c8a040'][i]!;
    ctx.beginPath();
    ctx.moveTo(x - 34, 150);
    ctx.quadraticCurveTo(x - 30, 88, x + 6, 96);
    ctx.quadraticCurveTo(x + 40, 100, x + 32, 150);
    ctx.lineTo(x + 12, 128);
    ctx.lineTo(x - 26, 160);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillRect(x - 4, 145, 7, 5);
    ctx.fillRect(x + 12, 145, 7, 5);
    ctx.fillRect(x - 6, 166, 16, 3);
  }
  ctx.fillStyle = '#e8e2d4';
  ctx.fillRect(0, 326, 420, 94);
  drawText(ctx, 'BUS REPLACEMENT', 210, 338, { align: 'center', scale: 4, color: '#16161a', shadow: null });
  drawText(ctx, 'SERVICE', 210, 372, { align: 'center', scale: 4, color: '#b02a24', shadow: null });
  drawText(ctx, 'the "it runs on sundays" tour', 210, 406, { align: 'center', scale: 1, color: '#16161a', shadow: null });
  noise(ctx, 420, 420, 16, 1, 1, 13);
});

export const calendar = (night: number): THREE.CanvasTexture => paint(256, 330, (ctx) => {
  ctx.fillStyle = '#f4efe2';
  ctx.fillRect(0, 0, 256, 330);
  ctx.fillStyle = '#8fb86a';
  ctx.fillRect(0, 0, 256, 118);
  ctx.fillStyle = '#6fa8d8';
  ctx.fillRect(0, 0, 256, 60);
  ctx.fillStyle = '#ffffff';
  for (const [x, y, r] of [[80, 86, 24], [112, 80, 20], [134, 90, 22]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#26221e';
  ctx.beginPath();
  ctx.ellipse(160, 82, 15, 11, 0.3, 0, Math.PI * 2);
  ctx.fill();
  drawText(ctx, 'OCTOBER 2004', 128, 126, { align: 'center', scale: 2, color: '#a03020', shadow: null });
  drawText(ctx, 'M     T     W     T     F     S     S', 128, 148, { align: 'center', scale: 1, color: '#605848', shadow: null });
  for (let i = 0; i < 31; i++) {
    const cell = i + 4;
    const x = 18 + (cell % 7) * 33;
    const y = 162 + Math.floor(cell / 7) * 32;
    drawText(ctx, String(i + 1), x, y, { color: '#26221e', shadow: null, scale: 1 });
    // The game week is the 11th to the 15th.
    if (i >= 10 && i < 10 + night) {
      ctx.strokeStyle = '#a03020';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 3, y - 2);
      ctx.lineTo(x + 14, y + 12);
      ctx.moveTo(x + 14, y - 2);
      ctx.lineTo(x - 3, y + 12);
      ctx.stroke();
    }
    if (i === 14) {
      ctx.strokeStyle = '#c02818';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x + 6, y + 4, 16, 13, 0.1, 0, Math.PI * 2);
      ctx.stroke();
      drawText(ctx, 'HENDERSONS', x + 24, y + 20, { align: 'right', color: '#c02818', shadow: null });
      ctx.fillStyle = '#c02818';
      ctx.fillRect(x - 38, y + 30, 62, 1);
      ctx.fillRect(x - 36, y + 32, 60, 1);
    }
  }
});

export const corkboard = (): THREE.CanvasTexture => paint(512, 384, (ctx) => {
  ctx.fillStyle = '#b98a52';
  ctx.fillRect(0, 0, 512, 384);
  noise(ctx, 512, 384, 60, 2, 2, 14);
  noise(ctx, 512, 384, 30, 5, 4, 15);
  const card = (x: number, y: number, w: number, h: number, rot: number, color: string, draw: (ctx: Ctx) => void): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(30,15,0,0.35)';
    ctx.fillRect(4, 5, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    draw(ctx);
    ctx.fillStyle = '#c02818';
    ctx.beginPath();
    ctx.arc(w / 2, 6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  card(18, 26, 196, 142, -0.05, '#f2ecd8', () => {
    drawText(ctx, 'TIMETABLE  8C', 98, 14, { align: 'center', color: '#26221e', shadow: null });
    ctx.strokeStyle = '#a89c80';
    for (let i = 0; i <= 5; i++) ctx.strokeRect(10 + i * 30, 30, 30, 100);
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 6; j++) {
        ctx.fillStyle = ['#d88a7a', '#8ab0d8', '#a8c88a', '#e8d080', '#c0a0d0'][(i * 2 + j * 3) % 5]!;
        ctx.fillRect(12 + j * 30 - (j === 5 ? 0 : 0), 32 + i * 20, 26, 16);
      }
    }
  });
  card(236, 18, 258, 176, 0.03, '#e8dcb0', () => {
    drawText(ctx, 'GOBLIN PEN (SECRET)', 129, 14, { align: 'center', color: '#a03020', shadow: null });
    ctx.strokeStyle = '#26221e';
    ctx.lineWidth = 3;
    ctx.strokeRect(80, 44, 110, 92);
    for (const [x, y] of [[104, 70], [150, 94], [126, 112]] as const) {
      ctx.fillStyle = '#4f8f3a';
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#c02818';
    ctx.beginPath();
    ctx.moveTo(12, 150);
    ctx.quadraticCurveTo(50, 80, 84, 92);
    ctx.stroke();
    ctx.setLineDash([]);
    drawText(ctx, 'run', 20, 128, { scale: 2, color: '#c02818', shadow: null });
    drawText(ctx, 'steve died here', 150, 152, { align: 'center', color: '#26221e', shadow: null });
  });
  card(40, 206, 120, 120, 0.07, '#f0e060', () => {
    drawText(ctx, 'dinner', 60, 34, { align: 'center', scale: 3, color: '#3a3420', shadow: null });
    drawText(ctx, '6!!', 60, 68, { align: 'center', scale: 4, color: '#a03020', shadow: null });
  });
  card(186, 222, 108, 108, -0.09, '#f0a0b0', () => {
    drawText(ctx, 'feed', 54, 28, { align: 'center', scale: 3, color: '#402028', shadow: null });
    drawText(ctx, 'goblins', 54, 60, { align: 'center', scale: 2, color: '#402028', shadow: null });
  });
  card(322, 214, 168, 140, 0.05, '#f8f8f4', () => {
    drawText(ctx, 'RAID PLAN', 84, 16, { align: 'center', scale: 2, color: '#26221e', shadow: null });
    ['MON  raid', 'TUE  raid', 'WED  raid (linda??)', 'THU  revise. raid', 'FRI  HENDERSONS. raid'].forEach((l, i) =>
      drawText(ctx, l, 14, 44 + i * 17, { color: i === 4 ? '#c02818' : '#2f4a8a', shadow: null }));
  });
});

/** The label on a thing nobody was going to steal. */
export function plate(text: string, bg: string, fg: string, w = 128, h = 32, scale = 2): THREE.CanvasTexture {
  return paint(w, h, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    drawText(ctx, text, w / 2, (h - 7 * scale) / 2, { align: 'center', scale, color: fg, shadow: null });
  });
}

export const keepOut = (): THREE.CanvasTexture => paint(256, 170, (ctx) => {
  ctx.fillStyle = '#e8c020';
  ctx.fillRect(0, 0, 256, 170);
  ctx.fillStyle = '#1a1a1a';
  for (let i = -2; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 28, 0);
    ctx.lineTo(i * 28 + 14, 0);
    ctx.lineTo(i * 28 - 6, 22);
    ctx.lineTo(i * 28 - 20, 22);
    ctx.fill();
  }
  drawText(ctx, 'KEEP OUT', 128, 42, { align: 'center', scale: 5, color: '#1a1a1a', shadow: null });
  drawText(ctx, '(knock first)', 128, 88, { align: 'center', scale: 2, color: '#1a1a1a', shadow: null });
  ctx.save();
  ctx.translate(128, 128);
  ctx.rotate(-0.05);
  drawText(ctx, 'no. love Mum x', 0, 0, { align: 'center', scale: 3, color: '#b02a24', shadow: null });
  ctx.restore();
});

/** A fantasy print in three inks, with a sunset behind the keep. */
export const keep = (): THREE.CanvasTexture => paint(384, 256, (c) => {
  const ink = '#17243e', gold = '#ffda80';
  c.fillStyle = '#f7dfb8';
  c.fillRect(0, 0, 384, 256);
  c.beginPath();
  c.rect(10, 10, 364, 236);
  c.clip();
  const sky = c.createLinearGradient(0, 10, 0, 180);
  sky.addColorStop(0, '#164568');
  sky.addColorStop(0.6, '#c66368');
  sky.addColorStop(1, gold);
  c.fillStyle = sky;
  c.fillRect(0, 0, 384, 256);
  c.fillStyle = gold;
  c.beginPath();
  c.arc(238, 122, 66, 0, 7);
  c.fill();
  for (let i = 0; i < 80; i++) c.fillRect(hash(i, 3) * 384, hash(i, 4) * 85, 2, 2);
  for (let i = 0; i < 3; i++) {
    c.fillStyle = ['#964860', '#4d3857', ink][i]!;
    for (let x = 0; x < 384; x++) {
      c.fillRect(x, 130 + i * 36 + Math.sin(x / 38 + i) * 26 + Math.sin(x / 11) * 5 + hash(x, i) * 4, 1, 200);
    }
  }
  for (const [x, y] of [[151, 127], [179, 98], [204, 67], [233, 111], [260, 131]] as const) {
    c.fillStyle = ink;
    c.fillRect(x, y, 29, 160);
    for (let j = 0; j < 4; j++) c.fillRect(x + j * 8, y - 6, 5, 7);
    c.fillRect(x + 13, y - 32, 2, 33);
    c.fillStyle = '#da4434';
    c.fillRect(x + 15, y - 32, 21, 9);
    c.fillStyle = gold;
    for (let j = 0; j < 3; j++) c.fillRect(x + 5 + j * 8, y + 14, 3, 9);
  }
});

export const homework = (): THREE.CanvasTexture => paint(256, 352, (ctx) => {
  ctx.fillStyle = '#fffae8';
  ctx.fillRect(0, 0, 256, 352);
  ctx.fillStyle = '#9fb6cc';
  for (let i = 0; i < 15; i++) ctx.fillRect(0, 48 + i * 20, 256, 1);
  ctx.fillStyle = '#cf756a';
  ctx.fillRect(24, 0, 1, 352);
  ctx.fillStyle = '#284780';
  ctx.font = '17px cursive';
  ctx.fillText('The Romans', 31, 44);
  ctx.fillText('The Romans came to', 31, 84);
  ctx.fillText('Britain in AD 43.', 31, 104);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(person(GOBLIN_OUTFITS.goblin, 'down', 0, 'sword', 0), 128, 179, 102, 108);
});

export const keyboard = (cap: (x: number, y: number, w: number) => void): THREE.CanvasTexture => paint(512, 176, (ctx) => {
  ctx.fillStyle = '#625b50';
  ctx.fillRect(0, 0, 512, 176);
  ctx.font = 'bold 12px monospace';
  const key = (x: number, y: number, w: number, dark: boolean, letter = ''): void => {
    cap(x, y, w);
    ctx.fillStyle = '#6e6656';
    ctx.fillRect(x + 1, y + 2, w, 25);
    ctx.fillStyle = dark ? '#a89e8a' : '#e6dfcf';
    ctx.fillRect(x + 1, y, w - 2, 23);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(x + 3, y + 1, w - 6, 3);
    ctx.fillStyle = '#352e29';
    ctx.fillText(letter, x + 5, y + 14);
  };
  for (let row = 0; row < 5; row++) {
    let x = 10 + row * 6;
    if (row === 4) {
      for (const w of [36, 30, 200, 30, 36]) {
        key(x, 12 + row * 31, w, w < 100);
        x += w + 4;
      }
      continue;
    }
    for (let i = 0; i < 12; i++) {
      key(x, 12 + row * 31, 25, i === 0 || i === 11, [' 1234567890-', ' QWERTYUIOP[', ' ASDFGHJKL; ', ' ZXCVBNM,./ '][row]![i]);
      x += 28;
    }
  }
  for (let row = 0; row < 5; row++) for (let i = 0; i < 4; i++) key(388 + i * 28, 12 + row * 31, 25, row === 0 || i === 3, ' /*-789+456 123 0 . '[row * 4 + i]);
});

export const matPrint = (): THREE.CanvasTexture => paint(252, 216, (ctx) => {
  const sky = ctx.createLinearGradient(0, 0, 252, 216);
  sky.addColorStop(0, '#1a244c');
  sky.addColorStop(1, '#47728e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 252, 216);
  ctx.strokeStyle = '#eab65f';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 240, 204);
  ctx.fillStyle = '#ffdfa7';
  for (let i = 0; i < 45; i++) ctx.fillRect(hash(i, 5) * 252, hash(i, 6) * 216, 2, 2);
  ctx.beginPath();
  ctx.arc(63, 59, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0e1731';
  for (let i = 0; i < 10; i++) {
    const h = 30 + hash(i, 7) * 52;
    ctx.fillRect(14 + 9 * i, 129 - h, 10, h);
    ctx.fillRect(18 + 9 * i, 114 - h, 2, 16);
  }
  ctx.fillStyle = '#ffdfa7';
  ctx.font = 'bold 32px serif';
  ctx.fillText('MUDWICK', 25, 185);
});

export function cdSpine(i: number): THREE.CanvasTexture {
  return plate(['MIX', 'MIX 2', 'MIX (OLD)', 'NOW 58', 'MIX NEW'][i % 5]!, ['#e8e4da', '#2f4a8a', '#c02818', '#e8c33f', '#1c1c22'][i % 5]!, i % 5 === 0 || i % 5 === 3 ? '#1c1c22' : '#f4f0e0', 128, 12, 1);
}

/** What the wrappers say, if you flatten them out. */
export function wrapper(i: number): THREE.CanvasTexture {
  const brands: readonly [string, string, string][] = [
    ['PRAWNIES', '#e87a9a', '#fff4f0'], ['CHOC LOG', '#5a2f1a', '#f0c860'], ['CHEESE-ISH', '#f0a020', '#7a2010'], ['ZING!', '#5ab84a', '#ffffff'], ['BIG BAG', '#3a5fa8', '#ffe48a'],
  ];
  const [name, bg, fg] = brands[i % brands.length]!;
  return paint(256, 128, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let k = 0; k < 9; k++) ctx.fillRect(hash(k, i, 91) * 256, 0, 4 + hash(k, i, 92) * 9, 128);
    ctx.save();
    ctx.translate(128, 64);
    ctx.rotate(-0.12 + jitter(i) * 0.1);
    drawText(ctx, name, 0, -14, { align: 'center', scale: 4, color: fg, shadow: '#00000066' });
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let x = 0; x < 256; x += 8) {
      ctx.fillRect(x, 0, 4, 5);
      ctx.fillRect(x, 123, 4, 5);
    }
  });
}

export const softDot = (): THREE.CanvasTexture => paint(32, 32, (ctx) => {
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
});

export const star = (): THREE.CanvasTexture => paint(64, 64, (ctx) => {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 12 : 29;
    ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  ctx.fill();
});

/** Soft round shadow for the bits the real shadows miss. */
export const blobShadow = (): THREE.CanvasTexture => paint(64, 64, (ctx) => {
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.75)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.6)');
  g.addColorStop(0.75, 'rgba(0,0,0,0.17)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
});


/** Pencil, on the wall by the door. Never painted over, whatever anybody says about the wall. */
export function heights(): THREE.CanvasTexture {
  const [canvas, ctx] = makePicture(168, 512);
  const t = toTexture(canvas);
  const draw = (): void => {
    ctx.clearRect(0, 0, 168, 512);
    ctx.font = '25px "Patrick Hand", cursive';
    ctx.fillStyle = ctx.strokeStyle = '#4a4650';
    ctx.lineWidth = 2;
    // Three to thirteen. He has grown most in the years he was asked to stand up straight.
    for (let age = 3; age <= 13; age++) {
      const y = 484 - (age - 3) * 42 - (age > 11 ? (age - 11) * 12 : 0) - hash(age, 1, 41) * 7;
      ctx.beginPath();
      ctx.moveTo(4, y + 1);
      ctx.lineTo(62 + hash(age, 2, 41) * 14, y - 1);
      ctx.stroke();
      ctx.fillText(age === 13 ? '13 !!' : age === 7 ? '7 (toes)' : `${age}`, 82, y + 8);
    }
  };
  draw();
  void document.fonts?.load('25px "Patrick Hand"').then(() => {
    draw();
    t.needsUpdate = true;
  }, () => undefined);
  return t;
}

/** On the landing, in clip frames, behind her head in every conversation they ever have. */
export const family = (which: 0 | 1 | 2): THREE.CanvasTexture => paint(240, [304, 240, 336][which]!, (ctx) => {
  const h = ctx.canvas.height;
  const fill = (c: string, x: number, y: number, w: number, d: number): void => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, d);
  };
  const blob = (c: string, x: number, y: number, rx: number, ry = rx): void => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  if (which === 0) {
    // Whitby, 1998. It had stopped raining for this.
    const sky = ctx.createLinearGradient(0, 0, 0, 150);
    sky.addColorStop(0, '#8fb4cc');
    sky.addColorStop(1, '#dfe6e2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 240, 150);
    ctx.fillStyle = '#6f7d58';
    ctx.beginPath();
    ctx.moveTo(110, 142);
    ctx.quadraticCurveTo(150, 92, 240, 88);
    ctx.lineTo(240, 150);
    ctx.lineTo(110, 150);
    ctx.fill();
    for (const [x, y, w, d] of [[176, 58, 9, 36], [196, 50, 9, 42], [216, 60, 9, 32], [176, 56, 49, 6]] as const) fill('#8a7c6a', x, y, w, d);
    fill('#5f8a98', 0, 142, 240, 40);
    fill('#eef4f2', 0, 176, 240, 5);
    fill('#d9bd88', 0, 181, 240, h - 181);
    // Her, him, and an ice cream that had about four seconds left.
    fill('#c8963c', 78, 164, 42, 74);
    fill('#3f5878', 80, 232, 38, 40);
    blob('#93492a', 99, 142, 24, 26);
    blob('#f0bd9c', 99, 146, 16, 19);
    fill('#3a5fa8', 136, 214, 28, 40);
    fill('#b3261e', 138, 250, 24, 16);
    blob('#5f3d20', 150, 196, 17, 17);
    blob('#f2c4a4', 150, 200, 13, 13);
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#c8963c';
    ctx.beginPath();
    ctx.moveTo(116, 180);
    ctx.quadraticCurveTo(136, 214, 140, 222);
    ctx.stroke();
    blob('#fffaf0', 176, 206, 8);
    fill('#d09a50', 172, 212, 8, 14);
    for (const [x, y] of [[92, 145], [106, 145], [145, 199], [155, 199]] as const) blob('#2a1a14', x, y, 1.8);
  } else if (which === 1) {
    // Christmas 1994. Aged three, and already facing that way.
    fill('#b8926a', 0, 0, 240, 170);
    fill('#7a4a3c', 0, 170, 240, 70);
    fill('#3a2c22', 52, 36, 136, 112);
    const glow = ctx.createRadialGradient(120, 90, 6, 120, 90, 90);
    glow.addColorStop(0, '#e8f6ff');
    glow.addColorStop(1, '#7ab4d8');
    ctx.fillStyle = glow;
    ctx.fillRect(62, 46, 116, 88);
    blob('#b3261e', 120, 206, 40, 38);
    blob('#5f3d20', 120, 150, 33, 32);
    for (const s of [-1, 1]) blob('#f2c4a4', 120 + s * 33, 154, 6, 8);
    ctx.fillStyle = '#2f7a3a';
    ctx.beginPath();
    ctx.moveTo(20, 40);
    ctx.lineTo(50, 170);
    ctx.lineTo(-10, 170);
    ctx.fill();
    for (const [x, y, c] of [[18, 82, '#e8c33f'], [30, 118, '#c8362b'], [12, 140, '#e8c33f']] as const) blob(c, x, y, 5);
  } else {
    // School, Year Seven. They only print the one where he blinked.
    const back = ctx.createRadialGradient(120, 130, 20, 120, 160, 230);
    back.addColorStop(0, '#9ab0c8');
    back.addColorStop(1, '#3f5470');
    ctx.fillStyle = back;
    ctx.fillRect(0, 0, 240, h);
    blob('#26324a', 120, 336, 104, 96);
    ctx.fillStyle = '#f4f0e6';
    ctx.beginPath();
    ctx.moveTo(88, 236);
    ctx.lineTo(152, 236);
    ctx.lineTo(122, 300);
    ctx.fill();
    ctx.fillStyle = '#8a2430';
    ctx.beginPath();
    ctx.moveTo(116, 246);
    ctx.lineTo(136, 248);
    ctx.lineTo(148, 336);
    ctx.lineTo(118, 336);
    ctx.fill();
    blob('#5f3d20', 120, 128, 68, 70);
    blob('#f2c4a4', 120, 156, 56, 66);
    ctx.fillStyle = '#5f3d20';
    ctx.beginPath();
    ctx.ellipse(112, 104, 60, 26, -0.12, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a2a1a';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const x of [98, 142]) {
      ctx.beginPath();
      ctx.arc(x, 146, 10, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(120, 180, 22, 0.3, Math.PI - 0.3);
    ctx.stroke();
    for (const s of [-1, 1]) blob('#e2705c44', 120 + s * 34, 176, 13);
  }
});
