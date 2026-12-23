/** Homework, handed in. */
import { MARKED, type essay } from '../dialogue/saturday';
import type { Snap } from '../score/fridge';
import { bothyLink } from './bothy';
import { button, el } from './dom';
import { print } from './fridge';
import { sheet } from './report';

/** His, for once. It was due on Monday. */
export function showEssay(parent: HTMLElement, v: ReturnType<typeof essay>, snap: Snap, onDone: () => void, onSunday: () => void): HTMLElement {
  const heading = el('h1', '', v.title);
  heading.id = 'essay-title';
  heading.tabIndex = -1;
  const mark = el('strong', 'grade', 'B+');
  mark.setAttribute('aria-label', 'Grade B plus');
  const root = sheet('essay', heading.id,
    el('header', '', el('div', '', el('p', 'typed', 'homework.doc'), heading, el('p', 'typed', `By Mike. History, 8C. ${v.words} words, which is over.`)), mark),
    el('div', 'evidence',
      el('div', 'typed prose', ...v.body.map((p) => el('p', '', p))),
      el('div', 'exhibit', print(snap, 'Saturday', 2), el('p', 'typed', 'Fig. 1. My mum\'s photo')),
    ),
    el('p', 'biro remark', MARKED),
    el('footer', '', button('go', 'Put it on the fridge', onDone), button('go hers', 'Sunday. Mum has made an account.', onSunday), bothyLink()),
  );
  parent.append(root);
  heading.focus({ preventScroll: true });
  return root;
}
