/** Paper things. Everything glowing is on a canvas; everything Mum wrote is HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, className: string, ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function button(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

/** Five days, in biro. */
export function weekRow(grades: readonly string[], tonight: number | null): HTMLElement {
  const row = el('ol', 'week');
  row.setAttribute('aria-label', 'This week');
  DAYS.forEach((day, i) => {
    const grade = grades[i];
    const cell = el('li', `week-day${i === tonight ? ' is-tonight' : ''}`, el('span', '', day), el('b', '', grade ?? (i === tonight ? '?' : '')));
    if (i === tonight) cell.setAttribute('aria-current', 'date');
    row.append(cell);
  });
  return row;
}
