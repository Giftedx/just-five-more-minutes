import { describe, expect, it } from 'vitest';
import { Rng } from '../sim/rng';
import { answerTo, calling, clean, dress, STRANGERS, subjectOf } from './chat';
import { Crowd } from './people';

describe('wave: and friends', () => {
  it('takes the instructions off the front, in either order', () => {
    expect(dress('wave:selling flax')).toMatchObject({ text: 'selling flax', motion: 'wave', color: '#ffff00' });
    expect(dress('Glow1: shake: LOOK')).toMatchObject({ text: 'LOOK', motion: 'shake', blink: '#00ffff' });
    expect(dress('scroll:red:hello')).toMatchObject({ text: 'hello', motion: 'scroll', color: '#ff3a2a' });
  });

  it('leaves alone what only looks like one', () => {
    for (const said of ['note: buy flax', 'hello', 'dinner is at 5:55', 'constructor: hi']) expect(dress(said)).toMatchObject({ text: said, motion: 'none', color: '#ffff00' });
    expect(dress('wave:').text).toBe('');
  });
});

describe('the censor', () => {
  it('knows what language is', () => {
    expect(clean('oh crap a hobgoblin')).toMatchObject({ text: 'oh **** a hobgoblin', rude: true, silly: null });
    expect(clean('SHIT')).toMatchObject({ text: '****', rude: true });
  });

  it('and has its own ideas', () => {
    expect(clean('its nearly bedtime')).toMatchObject({ text: 'its nearly *******', rude: false, silly: 'bedtime' });
    expect(clean('my password is hunter2')).toMatchObject({ text: 'my password is *******', secret: true, rude: false });
  });

  it('has heard of Scunthorpe', () => {
    for (const fine of ['i live in scunthorpe', 'a peacock', 'grass and glass', 'mum says class starts at 9', 'cocktail sausages', 'dickens']) expect(clean(fine), fine).toMatchObject({ text: fine, rude: false });
  });
});

describe('what it is about', () => {
  it('is her, usually', () => {
    expect(subjectOf('brb my mum is here')).toBe('mum');
    expect(subjectOf('brb')).toBe('brb');
    expect(subjectOf('my mum is called nikki')).toBe('nikki');
    expect(subjectOf('nickname')).toBe('plain');
    expect(subjectOf('my mum is a bloody legend')).toBe('rude');
    expect(subjectOf('selling mumbo jumbo')).toBe('plain');
  });
});

describe('what comes back', () => {
  const ask = (raw: string, told = new Set<string>()): string | null => answerTo(raw, told, new Rng(4));

  it('is relevant, by the standards of the place', () => {
    expect(ask('hunter2')).toMatch(/\*{7}|works|again/);
    expect(['no u', 'takes 1 to know 1', 'im telling', 'ur mum']).toContain(ask('NOOB'));
    expect(['y u shouting', 'ur caps is on', 'shh my mum is asleep']).toContain(ask('FLUMMOX'));
  });

  it('runs out before it repeats itself', () => {
    const told = new Set<string>();
    const rng = new Rng(9);
    for (let i = 0; i < 80; i++) {
      const said = answerTo('hi', told, rng);
      if (!said) continue;
      expect(told.has(said)).toBe(false);
      told.add(said);
    }
    expect(told.size).toBeGreaterThan(10);
  });

  it('comes from whoever was asked', () => {
    expect(calling('hi steve')).toBe('steve');
    expect(calling('hi')).toBeNull();
    const crowd = new Crowd(7, 4, () => true);
    expect(crowd.answer('is that you derek', 0)).toEqual({ name: 'derek_h', text: 'present' });
    expect(crowd.ghosts.every((g) => STRANGERS[g.name])).toBe(true);
    // Derek is only ever on a Friday.
    expect(new Crowd(7, 0, () => true).answer('derek?', 0)?.name).not.toBe('derek_h');
  });
});
