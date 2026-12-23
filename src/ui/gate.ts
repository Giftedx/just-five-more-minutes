/** Supported-device gate for the full game. */

import { bothyLink } from './bothy';
import { el } from './dom';

export type DeviceBlockReason = 'pointer' | 'viewport';

const finePointer = window.matchMedia('(any-pointer: fine)');

const COPY: Readonly<Record<DeviceBlockReason, { title: string; text: string }>> = {
  pointer: { title: "You'll need a mouse.", text: 'And a keyboard. And a chair you refuse to leave.' },
  viewport: { title: 'Bit cramped in here.', text: 'Mudwick needs more desk space. Make this window at least 900 pixels wide and the evening will start by itself.' },
};

function renderGate(gate: HTMLDivElement, reason: DeviceBlockReason): void {
  const { title, text } = COPY[reason];
  gate.replaceChildren(el('section', 'note', el('h1', '', title), el('p', '', text), el('p', '', bothyLink())));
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
    if (!gate) {
      gate = document.createElement('div');
      gate.className = 'gate';
      gate.setAttribute('role', 'alert');
      parent.appendChild(gate);
    }
    gate.dataset.reason = reason;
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
