/** The paperwork. Filled in by Mum, at the kitchen table, in red. */
import type { essay } from '../dialogue/saturday';
import { MARKED } from '../dialogue/saturday';
import type { Snap } from '../score/fridge';
import type { ReportHistorySummary } from '../score/history';
import type { Subject } from '../score/remarks';
import type { WeekVerdict } from '../score/week';
import { gradeFor } from '../score/week';
import { bothyLink } from './bothy';
import { button, DAYS, el, weekRow } from './dom';
import { print } from './fridge';

export interface ReportView {
  day: string;
  title: string;
  night: number;
  total: number;
  subjects: readonly Subject[];
  /** "Other incidents." */
  notes: readonly string[];
  ending: string;
  /** Tonight in Mudwick, as reported by the accused. */
  tally: readonly string[];
  grades: readonly string[];
  history: ReportHistorySummary | null;
  seed: string;
  next: string;
  exhibit: Snap | null;
  /** Anything he ought to know about where this is being kept. */
  filing: string | null;
}

function sheet(kind: string, titleId: string, ...children: (Node | string)[]): HTMLElement {
  const root = el('main', `report ${kind}`, el('article', 'paper', ...children));
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', titleId);
  return root;
}

export function showReport(parent: HTMLElement, v: ReportView, onNext: () => void): HTMLElement {
  const heading = el('h1', '', 'Household Incident Report');
  heading.id = 'report-title';
  heading.tabIndex = -1;
  const grade = el('strong', 'grade', gradeFor(v.total));
  grade.setAttribute('aria-label', `Grade ${gradeFor(v.total)}`);

  const table = el('table', 'subjects');
  const head = el('tr', '', ...['Subject', 'Mark', 'Comments'].map((t) => {
    const th = el('th', '', t);
    th.scope = 'col';
    return th;
  }));
  table.append(el('thead', '', head));
  const body = el('tbody', '');
  v.subjects.forEach((s, i) => {
    const th = el('th', '', s.name);
    th.scope = 'row';
    const tr = el('tr', '', th, el('td', 'mark', `${s.score}/${s.max}`), el('td', 'biro', s.remark));
    tr.style.setProperty('--i', String(i));
    body.append(tr);
  });
  table.append(body);

  const notes = el('ul', 'incidents');
  for (const n of v.notes.length ? v.notes : ['None. Which is, frankly, suspicious in itself.']) notes.append(el('li', 'biro', n));

  const best = v.history?.isNewBest && v.history.runNumber > 1 ? el('span', 'best', 'Best yet') : '';
  const root = sheet('nightly', heading.id,
    el('header', '', el('div', '', heading, el('p', 'typed', `${v.day}. Re: the five minutes before dinner.`)), grade),
    table,
    el('div', 'evidence',
      el('div', '', el('h2', '', 'Other incidents'), notes, el('p', 'typed tally', v.tally.join('  /  '))),
      v.exhibit ? el('div', 'exhibit', print(v.exhibit, `Exhibit A, ${v.day}`, v.night + 1), el('p', 'typed', 'Exhibit A')) : '',
    ),
    el('div', 'verdict', el('span', 'typed', 'Finding'), el('strong', '', v.ending), best),
    v.grades.length ? weekRow(v.grades, null) : '',
    v.filing ? el('p', 'typed filing', v.filing) : '',
    el('footer', '', button('go', v.next, onNext), bothyLink(), el('span', 'typed seed', `${v.total}/100, form ${v.seed}`)),
  );
  parent.append(root);
  heading.focus({ preventScroll: true });
  return root;
}

export function showVerdict(parent: HTMLElement, v: WeekVerdict, endings: { found: number; of: number }, week: readonly (Snap | null)[], onNewWeek: () => void, onSaturday: () => void): HTMLElement {
  const heading = el('h1', '', v.title);
  heading.id = 'verdict-title';
  heading.tabIndex = -1;
  const stamps = el('ul', 'stamps');
  for (const s of v.stamps) stamps.append(el('li', '', s));
  const last = week[5];
  const rest = DAYS.map((day, i) => (week[i] ? print(week[i], day, i) : el('span', '')));
  const root = sheet('weekly', heading.id,
    el('p', 'typed', 'End of week. In the matter of Mike.'),
    heading,
    last ? el('div', 'last', print(last, 'The last one', 3)) : '',
    el('p', 'biro blurb', v.blurb),
    week.some(Boolean) ? el('div', 'prints', ...rest) : '',
    weekRow(v.grades, null),
    el('p', 'typed tally', `${v.weekTotal}/500  /  ending ${endings.found} of ${endings.of}`),
    v.stamps.length ? stamps : '',
    el('footer', '', button('go', 'Another week', onNewWeek), button('quiet', 'Or first, Saturday. You be Mum.', onSaturday), bothyLink()),
  );
  parent.append(root);
  heading.focus({ preventScroll: true });
  return root;
}

/** His, for once. It was due on Monday. */
export function showEssay(parent: HTMLElement, v: ReturnType<typeof essay>, snap: Snap, onDone: () => void): HTMLElement {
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
    el('footer', '', button('go', 'Put it on the fridge', onDone), bothyLink()),
  );
  parent.append(root);
  heading.focus({ preventScroll: true });
  return root;
}
