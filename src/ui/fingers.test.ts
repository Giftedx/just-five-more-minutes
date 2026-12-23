import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Fingers, HOLD_MS } from './fingers';

const setup = (slop = 12) => {
  const said: string[] = [];
  const fingers = new Fingers({
    tap: (x, y) => said.push(`tap ${x},${y}`),
    hold: (x, y) => said.push(`hold ${x},${y}`),
    drag: (dx, dy) => said.push(`drag ${dx},${dy}`),
    drop: () => said.push('drop'),
    slop: () => slop,
  });
  return { said, fingers };
};

describe('a finger', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('taps where it landed, not where it wobbled to', () => {
    const { said, fingers } = setup();
    fingers.down(1, 100, 100);
    fingers.move(1, 106, 104);
    fingers.up(1);
    vi.advanceTimersByTime(1000);
    expect(said).toEqual(['tap 100,100']);
  });

  it('means it, after a while, and then only once', () => {
    const { said, fingers } = setup();
    fingers.down(1, 50, 60);
    vi.advanceTimersByTime(HOLD_MS);
    fingers.move(1, 200, 60);
    fingers.up(1);
    expect(said).toEqual(['hold 50,60']);
  });

  it('pushes the room about without a jump at the start', () => {
    const { said, fingers } = setup();
    fingers.down(1, 0, 0);
    fingers.move(1, 20, 0);
    fingers.move(1, 25, 3);
    vi.advanceTimersByTime(1000);
    fingers.up(1);
    expect(said).toEqual(['drag 5,3', 'drop']);
  });

  it('ignores the rest of the hand', () => {
    const { said, fingers } = setup();
    fingers.down(1, 0, 0);
    fingers.down(2, 300, 300);
    fingers.move(2, 400, 300);
    fingers.up(2);
    fingers.up(1);
    expect(said).toEqual(['tap 0,0']);
  });

  it('does nothing at all if the telephone rings', () => {
    const { said, fingers } = setup();
    fingers.down(1, 0, 0);
    fingers.up(1, true);
    vi.advanceTimersByTime(1000);
    fingers.down(3, 5, 5);
    fingers.letGo();
    expect(said).toEqual([]);
  });
});
