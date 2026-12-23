/** Supported-device gate for the full game. */

import { bothyLink } from './bothy';
import { el } from './dom';

export type DeviceBlockReason = 'pointer' | 'viewport';
type Trouble = DeviceBlockReason | 'webgl';

const finePointer = window.matchMedia('(any-pointer: fine)');

const COPY: Readonly<Record<Trouble, { title: string; text: string }>> = {
  pointer: { title: "You'll need a mouse.", text: 'And a keyboard. And a chair you refuse to leave.' },
  viewport: { title: 'Bit cramped in here.', text: 'Mudwick needs more desk space. Make this window at least 900 pixels wide and the evening will start by itself.' },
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
  if (!finePointer.matches) return 'pointer';
  if (window.innerWidth < 900) return 'viewport';
  return null;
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
  finePointer.addEventListener('change', sync);
  sync();

  return () => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('resize', sync);
    finePointer.removeEventListener('change', sync);
    gate?.remove();
    gate = null;
  };
}
