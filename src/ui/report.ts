/** The paperwork. Filled in by Mum, at the kitchen table, in red. */
import type { ReportHistorySummary } from '../score/history';
import type { Subject } from '../score/remarks';
import type { WeekVerdict } from '../score/week';
import { gradeFor } from '../score/week';
import { bothyLink } from './bothy';
import { button, el, weekRow } from './dom';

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
    el('h2', '', 'Other incidents'),
    notes,
    el('p', 'typed tally', v.tally.join('  /  ')),
    el('div', 'verdict', el('span', 'typed', 'Finding'), el('strong', '', v.ending), best),
    v.grades.length ? weekRow(v.grades, null) : '',
    el('footer', '', button('go', v.next, onNext), bothyLink(), el('span', 'typed seed', `${v.total}/100, form ${v.seed}`)),
  );
  parent.append(root);
  heading.focus({ preventScroll: true });
  return root;
}

export function showVerdict(parent: HTMLElement, v: WeekVerdict, endings: { found: number; of: number }, onNewWeek: () => void): HTMLElement {
  const heading = el('h1', '', v.title);
  heading.id = 'verdict-title';
  heading.tabIndex = -1;
  const stamps = el('ul', 'stamps');
  for (const s of v.stamps) stamps.append(el('li', '', s));
  const root = sheet('weekly', heading.id,
    el('p', 'typed', 'End of week. In the matter of Daniel.'),
    heading,
    el('p', 'biro blurb', v.blurb),
    weekRow(v.grades, null),
    el('p', 'typed tally', `${v.weekTotal}/500  /  ending ${endings.found} of ${endings.of}`),
    v.stamps.length ? stamps : '',
    el('footer', '', button('go', 'Another week', onNewWeek), bothyLink()),
  );
  parent.append(root);
  heading.focus({ preventScroll: true });
  return root;
}
