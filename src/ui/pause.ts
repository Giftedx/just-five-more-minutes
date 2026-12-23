/** Mum has not paused. */
import { bothyLink } from './bothy';
import { button, el } from './dom';

const KEYS: readonly (readonly [string, string])[] = [
  ['Mouse', 'play Mudwick; push past the edge to look round'],
  ['Click', 'go there, and do that. Both worlds'],
  ['E', 'stand up, sit down, pick up'],
  ['W A S D', 'walk'],
  ['Right-click', 'examine absolutely anything'],
  ['Space', 'glance at the door'],
  ['Enter', 'say something in Mudwick'],
  ['F', 'homework.doc'],
  ['1 2 3 4', 'answer your mother'],
];

export function showPause(parent: HTMLElement, volume: number, on: { resume: () => void; volume: (v: number) => void }): HTMLElement {
  const list = el('dl', '');
  for (const [k, v] of KEYS) list.append(el('dt', '', k), el('dd', '', v));
  const slider = el('input', '');
  Object.assign(slider, { type: 'range', min: '0', max: '1', step: '0.05', id: 'pause-volume' });
  slider.value = String(volume);
  slider.addEventListener('input', () => on.volume(Number(slider.value)));
  const label = el('label', '', 'Volume');
  label.htmlFor = slider.id;
  const resume = button('go', 'Carry on', on.resume);
  const root = el('div', 'pause', el('h2', '', 'Paused'), el('p', '', "You can't pause gravy, but you can pause this."), list, el('div', 'volume', label, slider), resume, bothyLink());
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Paused');
  parent.append(root);
  resume.focus({ preventScroll: true });
  return root;
}
