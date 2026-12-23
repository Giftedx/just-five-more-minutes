import { describe, expect, it } from 'vitest';
import { ROOM_EXAMINE } from './examine';
import { ATTEMPTS, DIED, essay, FILM, HER_EXAMINE, HER_FIVE, KNOCK, LAST, ORDER, SHOT, TIDIED, TIDYING, TURNED, TURNS, type Ending, type EssayFacts } from './saturday';

const facts: EssayFacts = { knocked: true, tidied: 0, things: 10, asked: 0, photo: 'face', ending: 'no' };
const read = (f: Partial<EssayFacts>): string => essay({ ...facts, ...f }).body.join(' ');

describe('Saturday', () => {
  it('has four goes at the back of his head, and four ways to finish', () => {
    expect([...ORDER].sort()).toEqual(Object.keys(ATTEMPTS).sort());
    for (const { before, options } of Object.values(ATTEMPTS)) {
      expect(before.length).toBeGreaterThan(0);
      for (const o of options) expect(o.then.length, o.say).toBeGreaterThan(0);
    }
    expect(LAST.map((l) => l.id)).toEqual(['no', 'five', 'budge', 'hers']);
  });

  it('sees the same room, and says something else about all of it', () => {
    const his = new Set<string>(Object.values(ROOM_EXAMINE).flat());
    const hers = Object.values(HER_EXAMINE).flat();
    expect(new Set(hers).size).toBe(hers.length);
    for (const line of hers) {
      expect(his.has(line), line).toBe(false);
      expect(line.length, line).toBeLessThan(125);
    }
  });

  it('fits on the paper, and never raises its voice in brackets', () => {
    const talk = [...Object.values(KNOCK).flat(), ...Object.values(ATTEMPTS).flatMap((a) => [...a.before, ...a.options.flatMap((o) => o.then)]), ...TURNS, ...TURNED, ...SHOT, ...LAST.flatMap((l) => l.then)];
    for (const l of talk) {
      expect(l.text.length, l.text).toBeLessThan(170);
      expect(l.text.startsWith('('), l.text).toBe(l.thought ?? false);
    }
    for (const o of [...Object.values(ATTEMPTS).flatMap((a) => a.options.map((x) => x.say)), ...LAST.map((l) => l.say)]) expect(o.length, o).toBeLessThan(48);
    for (const line of [...FILM.early, FILM.ready, FILM.missed, TIDIED.half, TIDIED.all[1], TIDIED.scored, HER_FIVE, DIED, ...TIDYING]) expect(line.length, line).toBeLessThan(125);
  });

  it('gets the homework finished, whatever she did', () => {
    expect(read({})).toContain('called a peace');
    expect(read({ tidied: 1 })).toContain('one of my things');
    expect(read({ tidied: 4 })).toContain('4 of my things');
    expect(read({ tidied: 10 })).toContain('like a snail');
    expect(read({ knocked: false })).toContain('paid for the door');
    expect(read({ photo: 'missed' })).toContain('I am not in it');
    const endings = (['no', 'five', 'budge', 'hers'] satisfies Ending[]).map((ending) => read({ ending }));
    expect(new Set(endings).size).toBe(4);
    expect(new Set([0, 1, 2, 3].map((asked) => read({ asked }))).size).toBe(4);
    const { body, words } = essay(facts);
    expect(words).toBe(body.join(' ').split(' ').length);
  });
});
