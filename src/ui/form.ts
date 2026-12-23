/** The same form she fills in about him, filled in about her. */
import { SIGNED, type Paperwork } from '../dialogue/sunday';
import type { Snap } from '../score/fridge';
import { bothyLink } from './bothy';
import { button, el } from './dom';
import { print } from './fridge';
import { sheet, subjectTable } from './report';

export function showForm(parent: HTMLElement, v: Paperwork, snap: Snap, onDone: () => void): HTMLElement {
  const heading = el('h1', '', 'Household Incident Report');
  heading.id = 'form-title';
  heading.tabIndex = -1;
  const grade = el('strong', 'grade', 'A-');
  grade.setAttribute('aria-label', 'Grade A minus');
  const root = sheet('nightly his', heading.id,
    el('header', '', el('div', '', heading, el('p', 'typed', 'Sunday. Re: Mum. Filled in by Mike, because somebody had to.')), grade),
    subjectTable(v.subjects),
    el('div', 'evidence',
      el('div', '', el('h2', '', 'Other incidents'), el('ul', 'incidents', ...v.notes.map((n) => el('li', 'biro', n)))),
      el('div', 'exhibit', print(snap, 'Sunday', 4), el('p', 'typed', "Exhibit A. Linda's printer. It has run out of pink")),
    ),
    el('div', 'verdict', el('span', 'typed', 'Finding'), el('strong', '', v.finding)),
    el('p', 'biro remark signed', SIGNED),
    el('footer', '', button('go', 'Put it on the fridge', onDone), bothyLink()),
  );
  parent.append(root);
  heading.focus({ preventScroll: true });
  return root;
}
