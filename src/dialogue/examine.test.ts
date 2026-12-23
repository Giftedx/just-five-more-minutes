import { describe, expect, it } from 'vitest';
import { Examiner, LATELY, ROOM_EXAMINE } from './examine';

describe('examining things', () => {
  it('works through what there is to say about a thing, then says the last of it', () => {
    const e = new Examiner();
    const [first, second] = ROOM_EXAMINE.window;
    expect([e.look('window'), e.look('window')]).toEqual([first, second]);
  });

  it('notices when something has happened to it, and starts again', () => {
    const e = new Examiner();
    expect(e.look('bin')).toBe(ROOM_EXAMINE.bin[0]);
    expect(e.look('bin', 'binUsed')).toBe(LATELY.binUsed[0]);
    expect(e.look('bin', 'binUsed')).toBe(LATELY.binUsed[1]);
  });

  it('never says the same thing about two things, and fits on two lines', () => {
    const all: string[] = [...Object.values(ROOM_EXAMINE), ...Object.values(LATELY)].flat();
    expect(all.filter((l, i) => all.indexOf(l) !== i)).toEqual([]);
    for (const line of all) expect(line.length, line).toBeLessThan(125);
  });
});
