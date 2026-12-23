/** The note on the door. Behind it, the bedroom is already running. */
import { bothyLink } from './bothy';
import { button, el, weekRow } from './dom';

export interface TitleView {
  day: string;
  title: string;
  night: number;
  grades: readonly string[];
  endings: readonly { title: string; collected: boolean }[];
  /** There is something here worth throwing away. */
  hasCareer: boolean;
  volume: number;
}

export interface TitleHandlers {
  onBegin: () => void;
  onVolume: (v: number) => void;
  onReset: () => void;
}

export function showTitle(parent: HTMLElement, view: TitleView, on: TitleHandlers): { root: HTMLElement; leave: () => void } {
  const found = view.endings.filter((e) => e.collected).length;
  const begin = button('go', 'Sit down', () => on.onBegin());

  const volume = el('input', '');
  volume.type = 'range';
  volume.min = '0';
  volume.max = '1';
  volume.step = '0.05';
  volume.value = String(view.volume);
  volume.id = 'volume';
  volume.addEventListener('input', () => on.onVolume(Number(volume.value)));
  const label = el('label', '', 'Volume');
  label.htmlFor = volume.id;

  const endings = el('details', 'endings', el('summary', '', `Endings ${found} of ${view.endings.length}`));
  const list = el('ul', '');
  for (const e of view.endings) list.append(el('li', e.collected ? 'is-found' : '', e.collected ? e.title : '? ? ?'));
  endings.append(list);

  const footer = el('footer', 'small-print', el('div', 'volume', label, volume), endings);
  if (view.hasCareer) {
    let sure = false;
    const reset = button('quiet', 'Start again', () => {
      if (sure) on.onReset();
      sure = true;
      reset.textContent = 'Delete everything? Even the sword?';
    });
    reset.addEventListener('blur', () => {
      sure = false;
      reset.textContent = 'Start again';
    });
    footer.append(reset);
  }

  footer.append(bothyLink());

  const note = el('section', 'note',
    el('h1', '', 'Just five', el('br', ''), 'more minutes'),
    weekRow(view.grades, view.night),
    el('p', 'tonight', `${view.day}: ${view.title}`),
    begin,
    footer,
  );
  const root = el('main', 'title-screen', note);
  parent.append(root);
  begin.focus({ preventScroll: true });
  return {
    root,
    leave: () => {
      root.classList.add('is-leaving');
      root.inert = true;
      window.setTimeout(() => root.remove(), 700);
    },
  };
}
