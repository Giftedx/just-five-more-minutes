import { describe, expect, it } from 'vitest';
import { breather, inTurns } from './turns';

function* job(log: string[], name: string): Generator<void, string> {
  for (let i = 0; i < 3; i++) {
    log.push(name + i);
    yield;
  }
  return name;
}

describe('jobs in turns', () => {
  it('get to the end, and hand over what they made', async () => {
    const log: string[] = [];
    expect(await inTurns(job(log, 'a'))).toBe('a');
    expect(log).toEqual(['a0', 'a1', 'a2']);
  });
  it('let somebody else in between, and nobody is left waiting', async () => {
    const log: string[] = [];
    expect(await Promise.all([inTurns(job(log, 'a')), inTurns(job(log, 'b')), breather()])).toEqual(['a', 'b', undefined]);
    expect(log.indexOf('b0')).toBeLessThan(log.indexOf('a2'));
  });
});
