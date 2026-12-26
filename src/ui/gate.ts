/** Supported-device gate for the full game. */

import { bothyLink } from './bothy';
import { el } from './dom';

export type DeviceBlockReason = 'pointer' | 'viewport' | 'turn';
type Trouble = DeviceBlockReason | 'webgl';

const nothing = window.matchMedia('(any-pointer: none)');
const coarse = window.matchMedia('(pointer: coarse)');

/** A telephone, or a tablet with nothing plugged into it. */
export const fingersOnly = (): boolean => coarse.matches;

const COPY: Readonly<Record<Trouble, { title: string; text: string }>> = {
  pointer: { title: "You'll need a mouse.", text: 'Or a finger. And a chair you refuse to leave.' },
  turn: { title: 'Turn it on its side.', text: 'It is 2004. The monitor is wider than it is tall, and it weighs more than you do.' },
  viewport: { title: 'Bit cramped in here.', text: 'Mudwick needs more desk space. Make this window at least 900 pixels wide. If you were playing, choose Carry on.' },
  webgl: { title: 'The graphics card has gone.', text: 'This browser will not do 3D at the moment. Turn hardware acceleration back on, or try another one. Mum says try reading.' },
};

function gateNote(parent: HTMLElement): HTMLDivElement {
  const gate = el('div', 'gate');
  gate.setAttribute('role', 'alert');
  parent.append(gate);
  return gate;
}

function renderGate(gate: HTMLDivElement, reason: Trouble): void {
  const { title, text } = COPY[reason];
  gate.dataset.reason = reason;
  gate.replaceChildren(el('section', 'note', el('h1', '', title), el('p', '', text), el('p', '', bothyLink())));
}

/** The game would not start. If that is because there is no 3D to be had, say so. */
export function explainNoWebGL(parent: HTMLElement): boolean {
  if (document.createElement('canvas').getContext('webgl2')) return false;
  renderGate(gateNote(parent), 'webgl');
  return true;
}

export function deviceBlockReason(): DeviceBlockReason | null {
  const { innerWidth: w, innerHeight: h } = window;
  if (nothing.matches) return 'pointer';
  if (fingersOnly()) return w > h * 1.1 && w >= 480 ? null : 'turn';
  return w < 900 ? 'viewport' : null;
}

/**
 * Own the full-screen gate and report support transitions. The initial state
 * is delivered synchronously so the caller can defer game construction.
 */
export function installGate(
  parent: HTMLElement,
  onChange: (reason: DeviceBlockReason | null) => void,
): () => void {
  let gate: HTMLDivElement | null = null;
  let current: DeviceBlockReason | null | undefined;
  let disposed = false;

  const render = (reason: DeviceBlockReason | null): void => {
    if (reason === null) {
      gate?.remove();
      gate = null;
      return;
    }
    gate ??= gateNote(parent);
    renderGate(gate, reason);
  };

  const sync = (): void => {
    if (disposed) return;
    const reason = deviceBlockReason();
    if (current !== undefined && reason === current) return;
    current = reason;
    render(reason);
    onChange(reason);
  };

  window.addEventListener('resize', sync);
  for (const query of [nothing, coarse]) query.addEventListener('change', sync);
  sync();

  return () => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('resize', sync);
    for (const query of [nothing, coarse]) query.removeEventListener('change', sync);
    gate?.remove();
    gate = null;
  };
}
