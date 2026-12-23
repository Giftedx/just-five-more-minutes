import { describe, expect, it } from 'vitest';
import type { Line } from './conversation';
import { textWidth } from '../mmo/client/font';
import { ROOM_EXAMINE } from './examine';
import {
  APOSTROPHE, ARRIVED, CALLS, CLICKED, COMING, DIED, GATHER, GAWPING, HUH, LAST, LEFT_TO_IT, LEVELS, MEET, OVERHEARD, paperwork, PLACES, PLUG, POKED, POSE, SAVED,
  SHOUTS, STRAY, SULKING, SUNDAY_EXAMINE, WAITING, WANDERS, type Ending, type PlaceId, type SundayFacts,
} from './sunday';

const facts: SundayFacts = { found: true, shown: ['flax', 'wyn', 'pen'], hp: 9, calls: 6, tree: true, ending: 'table' };
const read = (f: Partial<SundayFacts>): string => {
  const { subjects, notes } = paperwork({ ...facts, ...f });
  return [...subjects.map((s) => `${s.name} ${s.mark} ${s.remark}`), ...notes].join(' ');
};
const asked = [MEET, SAVED, DIED];
const talk: readonly Line[] = [
  ...ARRIVED, ...APOSTROPHE, ...Object.values(PLACES).flat(), ...STRAY.first, ...GATHER, SULKING, ...POSE, ...CLICKED, ...LEFT_TO_IT, ...HUH, ...CALLS.flat(), ...SHOUTS.flat(), ...PLUG.then,
  ...LAST.flatMap((l) => l.then), ...asked.flatMap((a) => [...a.before, ...a.options.flatMap((o) => o.then)]),
];

describe('Sunday', () => {
  it('fits in the box, and over a head', () => {
    for (const l of talk) if (l.typed) expect(textWidth(l.text), l.text).toBeLessThan(350);
      else expect(l.text.length, l.text).toBeLessThan(110);
    for (const text of [...POKED, ...WANDERS, ...COMING, ...GAWPING, ...Object.values(OVERHEARD).flat()]) expect(text!.length, text).toBeLessThan(54);
    for (const text of WAITING) expect(text.length).toBeLessThan(110);
    for (const o of [...asked.flatMap((a) => a.options), ...LAST]) expect(o.say.length, o.say).toBeLessThan(48);
  });

  it('types like the people it belongs to', () => {
    const typed = talk.filter((l) => l.typed && !l.as);
    // She uses capital letters. He uses one, all the way along, when it matters.
    for (const { who, text } of typed) if (who === 'mum') expect(text, text).toMatch(/^[…A-Z']/);
      else expect(text, text).toMatch(/^[…a-z]|^MUM$/);
    // Nobody has an apostrophe until they have been shown where it is.
    for (const l of [...MEET.before, ...MEET.options.flatMap((o) => o.then)].filter((x) => x.typed)) expect(l.text).not.toContain("'");
  });

  it('gives her something to say about everywhere, and four ways to be fetched', () => {
    expect(Object.keys(PLACES)).toHaveLength(8);
    for (const lines of Object.values(PLACES)) expect(lines.length).toBeGreaterThan(1);
    expect(LAST.map((l) => l.id)).toEqual(['table', 'five', 'join', 'plug']);
    expect([...LEVELS].sort((a, b) => a - b)).toEqual(LEVELS);
    expect(GAWPING).toHaveLength(LEVELS.length);
  });

  it('sees the room on a Sunday, and does not repeat itself', () => {
    const week = new Set<string>(Object.values(ROOM_EXAMINE).flat());
    for (const line of Object.values(SUNDAY_EXAMINE).flat()) {
      expect(week.has(line!), line).toBe(false);
      expect(line!.length, line).toBeLessThan(150);
    }
  });

  it('fills the form in truthfully', () => {
    expect(read({})).toContain('She had nine left');
    expect(read({ hp: 10 })).toContain('never laid a finger');
    expect(read({ hp: 0 })).toContain('Asked if she was in trouble');
    expect(read({ found: false })).toContain('She always does');
    expect(read({ calls: 1 })).toContain('Called her once.');
    expect(read({ tree: false })).not.toContain('It was a tree');
    const endings = (['table', 'five', 'join', 'plug'] satisfies Ending[]).map((ending) => read({ ending }));
    expect(new Set(endings).size).toBe(4);
    for (const place of Object.keys(PLACES) as PlaceId[]) expect(paperwork({ ...facts, shown: [place] }).notes).toHaveLength(2);
  });
});
