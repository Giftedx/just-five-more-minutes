import { describe, expect, it } from 'vitest';
import { hummed, KEY, rests, STEPS, TUNE, VERSE } from './tune';

describe('Mudwick Green', () => {
  it('keeps every part inside the same number of bars', () => {
    for (const n of TUNE) {
      expect(n.step).toBeGreaterThanOrEqual(0);
      expect(n.step, JSON.stringify(n)).toBeLessThan(STEPS);
      expect(n.midi).toBeGreaterThan(30);
      expect(n.midi).toBeLessThan(90);
    }
  });

  it('has a flute with somewhere to be on most downbeats', () => {
    const flute = TUNE.filter((n) => n.voice === 'flute');
    expect(flute.length).toBeGreaterThan(80);
    expect(flute.filter((n) => n.step % 16 === 0).length).toBeGreaterThan(12);
  });

  it('is not the same twice running, and is never nobody', () => {
    const band = (pass: number): string => TUNE.map((n) => Number(rests(n, pass))).join('');
    for (let pass = 0; pass < 4; pass++) {
      expect(band(pass)).not.toBe(band(pass + 1));
      expect(band(pass)).toBe(band(pass + 4));
      for (let bar = 0; bar < STEPS / 8; bar++) expect(TUNE.some((n) => Math.floor(n.step / 8) === bar && !rests(n, pass)), `pass ${pass}, bar ${bar}`).toBe(true);
    }
    // It has to end the week where it started it.
    expect(KEY).toHaveLength(5);
    expect(KEY[4]).toBe(KEY[0]);
  });

  it('is learned by ear, through a floor, by Thursday', () => {
    const flute = TUNE.filter((n) => n.voice === 'flute');
    const wrong = (night: number): number => flute.filter((n) => hummed(n, night) !== n.midi - 12).length;
    expect(STEPS % VERSE).toBe(0);
    // Every verse of it has something the matter with it, until none has.
    for (const night of [1, 2]) for (let v = 0; v < STEPS / VERSE; v++) expect(flute.some((n) => Math.floor(n.step / VERSE) === v && hummed(n, night) !== n.midi - 12)).toBe(true);
    expect(wrong(1)).toBeGreaterThan(wrong(2));
    expect([wrong(3), wrong(4)]).toEqual([0, 0]);
  });
});
