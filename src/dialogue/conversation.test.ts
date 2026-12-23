import { LAST_PRINT, PRINTS, SNAPPED } from './photographs';
import { describe, expect, it, vi } from 'vitest';
import { Conversation, type Line } from './conversation';
import { epilogueScript, exchangeFor, noticed, reminderFor, repliesFor, retortFor, type Scene } from './converse';
import { AGAIN, BLACK_GLASS, CAROL_CALL, DEATH_BARKS, EXTRA, FOUND_CARRYING, FOUND_DOING_IT, GIVEN, HOMEWORK_LINES, IN_HAND, INSPECTION_AGAIN, INSPECTION_RETORTS, LIE_REMINDER, MISSING, NOT_COMBAT, NOTES, NOTICED, OUTDOORS, PEELED, PLEA, PRE_EMPTED, READ_ALOUD, SCRIPT, STICKING, STICKING_AGAIN, THANKS, THROWN } from './script';
import type { LineId } from '../director/director';

const run = (c: Conversation, seconds: number): void => {
  for (let t = 0; t < seconds; t += 0.02) c.update(0.02);
};
const mum = (text: string): Line => ({ who: 'mum', text });

describe('Conversation', () => {
  it('types a line out, breathes at commas, then waits to be read', () => {
    const c = new Conversation();
    let letters = '';
    c.onLetter = (_who, l) => { letters += l; };
    c.start([mum('Mugs, love.')]);
    expect(c.talking).toBe('mum');
    run(c, 0.1);
    expect(c.shown).toBeGreaterThan(1);
    expect(c.shown).toBeLessThan(11);
    run(c, 0.5);
    expect(c.shown).toBe(11);
    expect(letters).toBe('Mugs,love.');
    expect(c.talking).toBeNull();
    expect(c.idle).toBe(false);
    run(c, 2);
    expect(c.idle).toBe(true);
  });

  it('only offers the answers once she has finished asking', () => {
    const c = new Conversation();
    const onAnswer = vi.fn();
    c.start([{ who: 'mum', text: '…thugs…', muffled: true }, mum('Move those mugs.')], { options: ['a', 'b', 'c', 'd'], onAnswer });
    expect(c.asking).toBe(true);
    expect(c.options).toEqual([]);
    run(c, 4);
    expect(c.current?.text).toBe('Move those mugs.');
    expect(c.options).toHaveLength(4);
    run(c, 30);
    expect(c.options).toHaveLength(4);
    expect(c.answer(5)).toBe(false);
    expect(c.answer(3)).toBe(true);
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith(3);
    expect(c.answer(3)).toBe(false);
  });

  it('lets him interrupt her, which he will', () => {
    const c = new Conversation();
    c.start([mum('A very long question about the state of the carpet.')], {
      options: ['One sec!'], onAnswer: () => c.start([{ who: 'daniel', text: 'One sec!' }, mum('Mm.')]),
    });
    run(c, 0.1);
    expect(c.answer(1)).toBe(true);
    expect(c.current?.who).toBe('daniel');
    run(c, 2.2);
    expect(c.current?.text).toBe('Mm.');
  });

  it('queues asides politely and never over a question', () => {
    const c = new Conversation();
    expect(c.aside(mum('Thank you!'))).toBe(true);
    expect(c.aside(mum('And again.'))).toBe(true);
    expect(c.current?.text).toBe('Thank you!');
    run(c, 2.2);
    expect(c.current?.text).toBe('And again.');
    c.start([mum('Well?')], { options: ['No.'], onAnswer: () => undefined });
    expect(c.aside(mum('Hello?'))).toBe(false);
    c.withdraw();
    expect(c.idle).toBe(true);
  });

  it('can be hurried along', () => {
    const c = new Conversation();
    c.start([mum('One two three four five six.'), mum('Seven.')]);
    c.hurry();
    expect(c.shown).toBe(28);
    c.hurry();
    run(c, 0.04);
    expect(c.current?.text).toBe('Seven.');
  });

  it('does not care how the time is sliced', () => {
    const coarse = new Conversation();
    const fine = new Conversation();
    for (const c of [coarse, fine]) c.start([mum('Hello, you. Yes, you.')]);
    for (let i = 0; i < 3; i++) coarse.update(0.1);
    for (let i = 0; i < 30; i++) fine.update(0.01);
    expect(Math.abs(coarse.shown - fine.shown)).toBeLessThanOrEqual(1);
  });
});

describe('the script', () => {
  const lines: LineId[] = ['intro', 'mugs', 'wrappers', 'laundry', 'warn'];

  it('gives Daniel four answers and Mum the last word, every time, all week', () => {
    for (let night = 0; night < 5; night++) for (const line of [...lines, 'inspect'] as const) {
      const ex = exchangeFor(night, line);
      expect(ex.mum.length).toBeGreaterThan(5);
      expect(ex.heard).toContain('…');
      expect(repliesFor(night, line)).toHaveLength(4);
      for (let option = 1; option <= 4; option++) {
        const back = retortFor(night, line, option, { activity: 'combat', uses: 1, inspection: 'homework' });
        expect(back.length).toBeGreaterThan(2);
      }
    }
  });

  it('never makes the same joke twice in a week', () => {
    const said = SCRIPT.flatMap((n) => lines.flatMap((l) => [n[l].mum, n[l].cross, ...n[l].replies.map((r) => r.mum)]));
    expect(new Set(said).size).toBe(said.length);
  });

  it('fits in the box', () => {
    for (const n of SCRIPT) for (const l of lines) {
      for (const text of [n[l].mum, n[l].cross]) expect(text.length, text).toBeLessThan(125);
      for (const r of n[l].replies) expect(r.say.length, r.say).toBeLessThan(44);
    }
    for (const text of CAROL_CALL) expect(text.length).toBeLessThan(125);
  });

  it('keeps the title for the moment it is for', () => {
    expect(SCRIPT.flatMap((n) => lines.flatMap((l) => n[l].replies.map((r) => r.say)))).not.toContain(PLEA[0]);
  });

  it('looks at the screen before believing him', () => {
    expect(retortFor(0, 'intro', 2, { activity: 'pick', uses: 1 })).toBe("You're picking flowers, love.");
    expect(retortFor(3, 'mugs', 2, { activity: 'pick', uses: 2, caught: true })).toBe('More flowers. Vicious, are they?');
    expect(retortFor(1, 'warn', 2, { activity: 'pick', uses: 3, caught: true })).toBe(AGAIN[1]![1]);
    expect(retortFor(0, 'intro', 2, { activity: 'combat', uses: 1 })).toContain('green one');
    expect(retortFor(0, 'warn', 1, { activity: 'combat', uses: 3 })).toBe(AGAIN[0]![0]);
  });

  it('mentions the third time once, not every time after', () => {
    expect(retortFor(2, 'warn', 1, { activity: 'combat', uses: 4 })).toBe(SCRIPT[2]!.warn.replies[0].mum);
  });

  it('keeps a running total of the secs', () => {
    expect(reminderFor(1, 'intro', 3)).toContain('3');
    expect(reminderFor(0, 'intro', 3)).toBeNull();
    expect(reminderFor(2, 'mugs', 9)).toBeNull();
  });

  it('fits everything else in the box too, and on the Post-it', () => {
    const spoken = [...STICKING.flat(), ...STICKING_AGAIN, ...PEELED.flat(), ...Object.values(NOTICED).flat(), ...AGAIN.flat(), ...LIE_REMINDER.slice(1), ...DEATH_BARKS.flat(),
      ...PRE_EMPTED, ...FOUND_CARRYING, ...FOUND_DOING_IT, ...THANKS.flatMap((n) => Object.values(n).flat()), ...EXTRA.flatMap((n) => Object.values(n).flat() as string[]), ...OUTDOORS, ...Object.values(GIVEN).flat(), ...THROWN.flat(), ...Object.values(IN_HAND), ...Object.values(MISSING), ...BLACK_GLASS,
      ...Object.values(NOT_COMBAT).flat(2), ...[INSPECTION_RETORTS, INSPECTION_AGAIN].flatMap((t) => Object.values(t).flat())];
    for (const text of Object.values(READ_ALOUD).flat()) expect(text.replace('{said}', 'w'.repeat(27)).length, text).toBeLessThan(125);
    for (const text of spoken) expect(text.length, text).toBeLessThan(125);
    expect(new Set(spoken).size).toBe(spoken.length);
    for (const list of [STICKING, STICKING_AGAIN, BLACK_GLASS, AGAIN, LIE_REMINDER, DEATH_BARKS, PEELED, THANKS, PRE_EMPTED, FOUND_CARRYING, FOUND_DOING_IT, EXTRA, OUTDOORS, THROWN, ...Object.values(READ_ALOUD), ...Object.values(GIVEN)]) expect(list).toHaveLength(5);
    for (const note of Object.values(NOTES)) {
      expect(note).toHaveLength(3);
      for (const line of note) expect(line.length, line).toBeLessThan(24);
      expect(note.at(-1)).toBe('Mum x');
    }
  });

  it('has something to say about every photograph, and room to say it', () => {
    const said = SNAPPED.flatMap((n) => [...n.sat, ...n.up]);
    const written = [...PRINTS.flatMap((n) => Object.values(n)), LAST_PRINT];
    expect(new Set([...said, ...written]).size).toBe(said.length + written.length);
    expect([SNAPPED.length, PRINTS.length]).toEqual([5, 5]);
    for (const text of said) expect(text.length, text).toBeLessThan(125);
    for (const text of written) expect(text.length, text).toBeLessThan(62);
  });

  it('uses her eyes, once each', () => {
    const scene: Scene = { asked: 'mugs', held: null, done: 0, total: 3, activity: 'combat', hp: 10, gold: 200, sinceDeath: Infinity };
    const none = new Set<string>();
    for (let option = 1; option <= 4; option++) expect(noticed(0, option, scene, none)).toBeNull();
    expect(noticed(0, 1, { ...scene, held: 'mugs' }, none)?.text).toBe(IN_HAND.mugs);
    expect(noticed(0, 4, { ...scene, held: 'mugs' }, none)?.id).toBe('carrying');
    expect(noticed(0, 4, { ...scene, held: 'wrappers' }, none)).toBeNull();
    expect(noticed(0, 1, { ...scene, done: 2 }, none)?.text).toContain("There were 3. Now there's 1.");
    expect(noticed(0, 2, { ...scene, hp: 2 }, none)?.id).toBe('losing');
    expect(noticed(0, 2, { ...scene, hp: 2, sinceDeath: 4 }, none)?.id).toBe('dead');
    expect(noticed(0, 2, { ...scene, hp: 2, sinceDeath: 4 }, new Set(['dead', 'losing']))).toBeNull();
    expect(noticed(0, 3, { ...scene, gold: 1250 }, none)?.text).toContain('1,250 gold');
    expect(noticed(0, 3, { ...scene, gold: 4 }, none)?.id).toBe('poor');
    // Over dinner arrangements she lets the money go.
    expect(noticed(0, 3, { ...scene, asked: null, gold: 4 }, none)).toBeNull();
  });

  it('went up to the loft', () => {
    const says = (hat: boolean): string[] => epilogueScript(1, hat).flatMap((b) => b.choices.map((c) => c.say));
    expect(says(true)).toContain('Is that a paper hat?');
    expect(says(false)).not.toContain('Is that a paper hat?');
  });

  it('hands her his favourite excuse by Friday night', () => {
    expect(epilogueScript(2)[0]!.choices[0]!.mum).toContain('combat');
    expect(epilogueScript(1).at(-1)!.mum).toContain('five more minutes');
  });

  it('never finishes the essay, but does get longer', () => {
    const lengths = HOMEWORK_LINES.map((l) => l.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
  });
});
