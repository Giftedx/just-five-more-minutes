import { describe, expect, it } from 'vitest';
import { STEPS, TUNE } from './tune';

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
});
