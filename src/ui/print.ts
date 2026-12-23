/** One-hour processing. Turns whatever was on the film into something with a border and a remark. */
import { drawText } from '../mmo/client/font';

/** The first night it was used. The eleventh of October, 2004, was a Monday. */
const MONDAY = 11;
const HAND = '"Patrick Hand", "Comic Sans MS", cursive';
const W = 600;
const EDGE = 22;
const FOOT = 74;

/** The finished article, border and all, as a JPEG. */
export function develop(film: HTMLCanvasElement, night: number, caption: string, inkjet = false): string {
  const w = W - EDGE * 2;
  const h = Math.round((w * film.height) / film.width);
  const print = document.createElement('canvas');
  print.width = W;
  print.height = EDGE + h + FOOT;
  const ctx = print.getContext('2d')!;
  ctx.fillStyle = '#fbf9f2';
  ctx.fillRect(0, 0, W, print.height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(EDGE, EDGE, w, h);
  ctx.clip();
  ctx.drawImage(film, EDGE, EDGE, w, h);
  if (inkjet) ctx.imageSmoothingEnabled = false;
  // Whitby has been in that drawer since the summer before last: milky shadows, warm everything else.
  const wash = (mode: GlobalCompositeOperation, fill: string | CanvasGradient): void => {
    ctx.globalCompositeOperation = mode;
    ctx.fillStyle = fill;
    ctx.fillRect(EDGE, EDGE, w, h);
  };
  wash('soft-light', '#ffd9a055');
  wash('lighten', '#1d1a2e');
  const shade = ctx.createRadialGradient(W / 2, EDGE + h * 0.52, h * 0.35, W / 2, EDGE + h * 0.52, h * 0.86);
  shade.addColorStop(0, '#0000');
  shade.addColorStop(1, '#0a0614a0');
  wash('source-over', shade);
  const leak = ctx.createRadialGradient(W - EDGE, EDGE, 0, W - EDGE, EDGE, h * 0.62);
  leak.addColorStop(0, '#ff6a1c70');
  leak.addColorStop(1, '#ff6a1c00');
  wash('screen', leak);
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowColor = '#ff5a10';
  ctx.shadowBlur = 6;
  drawText(ctx, `${MONDAY + night} 10 '04`, W - EDGE - 14, EDGE + h - 30, { align: 'right', scale: 2, color: '#ffb060', shadow: null });
  ctx.restore();

  ctx.fillStyle = '#1f3f94';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = 29;
  do ctx.font = `${size--}px ${HAND}`;
  while (ctx.measureText(caption).width > w && size > 12);
  ctx.save();
  ctx.translate(W / 2, EDGE + h + FOOT / 2);
  ctx.rotate(-0.008);
  ctx.fillText(caption, 0, 0);
  ctx.restore();
  return print.toDataURL('image/jpeg', 0.74);
}
