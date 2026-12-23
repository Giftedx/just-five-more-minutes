/** The kitchen. Everything he has ever been found guilty of, held up by magnets. */
import { BEFORE_CAMERA } from '../dialogue/photographs';
import type { Snap } from '../score/fridge';
import { button, DAYS, el } from './dom';

export interface FridgeView {
  endings: readonly { title: string; collected: boolean; snap: Snap | null }[];
  /** This week so far, from Monday. */
  week: readonly (Snap | null)[];
  weekend: readonly (Snap | null)[];
}

/** Red, blue, yellow, green. The other Es were lost in the move. */
const COLOURS = ['#c8362b', '#2f62b5', '#e3a51c', '#3b8a4a', '#7a4aa0'] as const;

function letters(text: string): HTMLElement {
  const row = el('h1', 'letters');
  row.setAttribute('aria-label', text);
  [...text].forEach((c, i) => {
    const l = el('span', '', c);
    l.setAttribute('aria-hidden', 'true');
    l.style.setProperty('color', COLOURS[(i * 3) % COLOURS.length]!);
    l.style.setProperty('rotate', `${((i * 47) % 23) - 11}deg`);
    row.append(l);
  });
  return row;
}

/** One photograph, face out. Pick it up for a proper look. */
export function print(snap: Snap, name: string, i = 0): HTMLElement {
  const card = button('print', '', () => closeUp(card, snap, name));
  card.append(picture(snap));
  card.style.setProperty('--tilt', `${((i * 53) % 9) - 4}deg`);
  card.style.setProperty('--magnet', COLOURS[i % COLOURS.length]!);
  return card;
}

function picture({ src, alt, caption }: Snap): HTMLImageElement {
  const img = el('img', '');
  Object.assign(img, { src, alt: `${alt}. Written underneath: ${caption}` });
  return img;
}

function closeUp(from: HTMLElement, snap: Snap, name: string): void {
  const copy = el('a', 'go', 'Get a copy done');
  copy.href = snap.src;
  copy.download = `five-more-minutes-${name.toLowerCase().replace(/\W+/g, '-')}.jpg`;
  const root = el('dialog', 'close-up', picture(snap), el('footer', '', copy, button('quiet', 'Put it back', () => root.close())));
  root.setAttribute('aria-label', name);
  root.addEventListener('click', (e) => {
    if (e.target === root) root.close();
  });
  root.addEventListener('close', () => root.remove());
  (from.closest('#app') ?? document.body).append(root);
  root.showModal();
}

export function showFridge(parent: HTMLElement, v: FridgeView, onClose: () => void): HTMLElement {
  const found = v.endings.filter((e) => e.collected).length;
  const close = button('go', 'Shut the fridge', () => shut());
  const root = el('main', 'fridge', letters('FIVE MORE MINS'));
  const week = v.week.flatMap((s, i) => (s ? [print(s, DAYS[i]!, i)] : []));
  if (week.length) root.append(el('h2', '', 'This week'), el('div', 'prints', ...week));
  const off = v.weekend.flatMap((s, i) => (s ? [print(s, i ? 'Sunday' : 'Saturday', i + 2)] : []));
  if (off.length) root.append(el('h2', '', off.length > 1 ? 'Weekend' : 'Saturday'), el('div', 'prints', ...off));
  const list = el('ul', 'prints');
  v.endings.forEach((e, i) => {
    const face = e.snap && e.collected ? print(e.snap, e.title, i + 2) : el('div', 'print is-blank', el('span', '', e.collected ? BEFORE_CAMERA : ''));
    list.append(el('li', '', face, el('p', 'biro', e.collected ? e.title : '? ? ?')));
  });
  root.append(el('h2', '', `Endings, ${found} of ${v.endings.length}`), list, close);
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'The fridge');
  const shut = (): void => {
    root.remove();
    onClose();
  };
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') shut();
  });
  parent.append(root);
  close.focus({ preventScroll: true });
  root.scrollTop = 0;
  return root;
}
