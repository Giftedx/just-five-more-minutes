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

const THUMBS: readonly (readonly [string, string])[] = [
  ['Tap', 'go there, and do that. Both worlds'],
  ['Hold', 'examine absolutely anything'],
  ['Swipe', 'look round the room'],
  ['Door', 'hold it, to look without being seen to look'],
  ['Essay', 'homework.doc'],
];

/** She has fewer buttons, and has never needed them. */
const HERS: readonly (readonly [string, string])[] = [
  ['Mouse', 'look round'],
  ['Click', 'go there, and do that'],
  ['W A S D', 'walk'],
  ['Right-click', 'examine absolutely anything'],
  ['1 2 3 4', 'say something to your son'],
];

type Setting = 'volume' | 'mouse';

export function showPause(parent: HTMLElement, hand: boolean, hers: boolean, now: Readonly<Record<Setting, number>> & { captions: boolean }, on: { resume: () => void; captions: (on: boolean) => void } & Record<Setting, (v: number) => void>): HTMLElement {
  const list = el('dl', '');
  for (const [k, v] of hand ? THUMBS.slice(0, hers ? 3 : undefined) : hers ? HERS : KEYS) list.append(el('dt', '', k), el('dd', '', v));
  const slide = (what: Setting, name: string, min: string, max: string): HTMLElement => {
    const slider = el('input', '');
    Object.assign(slider, { type: 'range', min, max, step: '0.05', id: `pause-${what}` });
    slider.value = String(now[what]);
    slider.addEventListener('input', () => on[what](Number(slider.value)));
    const label = el('label', '', name);
    label.htmlFor = slider.id;
    return el('div', 'volume', label, slider);
  };
  const box = el('input', '');
  Object.assign(box, { type: 'checkbox', checked: now.captions, id: 'pause-captions' });
  box.addEventListener('change', () => on.captions(box.checked));
  const noises = el('label', '', 'Write the noises down');
  noises.htmlFor = box.id;
  const resume = button('go', 'Carry on', on.resume);
  const settings = el('div', 'settings', slide('volume', 'Volume', '0', '1'), slide('mouse', hand ? 'Swipe speed' : 'Mouse speed', '0.3', '3'), el('div', 'volume', box, noises));
  const root = el('div', 'pause', el('h2', '', 'Paused'), el('p', '', hers ? "He says he can't pause it. You can." : "You can't pause gravy, but you can pause this."), list, settings, resume, bothyLink());
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Paused');
  parent.append(root);
  resume.focus({ preventScroll: true });
  return root;
}
