/** The note on the door. Behind it, the bedroom is already running. */
import { bothyLink } from './bothy';
import { button, el, weekRow } from './dom';

export interface TitleView {
  day: string;
  title: string;
  night: number;
  grades: readonly string[];
  endings: { found: number; of: number };
  /** There was a save here, and nobody could read it. */
  torn: boolean;
  /** There is something here worth throwing away. */
  hasCareer: boolean;
  /** He has got to the end of a week, so she has too. */
  saturday: boolean;
  /** And once she has seen what he sees in it. */
  sunday: boolean;
  volume: number;
}

export interface TitleHandlers {
  onBegin: () => void;
  onVolume: (v: number) => void;
  onReset: () => void;
  onFridge: () => void;
  onSaturday: () => void;
  onSunday: () => void;
}

export function showTitle(parent: HTMLElement, view: TitleView, on: TitleHandlers): { root: HTMLElement; leave: () => void } {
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

  const { found, of } = view.endings;
  const endings = button('quiet endings', `The fridge (endings ${found} of ${of})`, () => on.onFridge());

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
  if (view.torn) footer.append(el('p', 'torn', 'Your old week could not be read. It has been put to one side, not thrown away.'));

  const note = el('section', 'note',
    el('h1', '', 'Just five', el('br', ''), 'more minutes'),
    weekRow(view.grades, view.night),
    el('p', 'tonight', `${view.day}: ${view.title}`),
    begin,
    view.saturday ? button('quiet saturday', 'or Saturday, and you be Mum', () => on.onSaturday()) : '',
    view.sunday ? button('quiet saturday', 'or Sunday, and Mum has an account', () => on.onSunday()) : '',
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
