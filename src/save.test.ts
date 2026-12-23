import { describe, expect, it } from 'vitest';
import { openDrawer } from './save';

function shelf(room = Infinity): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > room) throw new Error('QuotaExceededError');
      data.set(k, v);
    },
    removeItem: (k: string) => void data.delete(k),
  } as unknown as Storage;
}

describe('the drawer', () => {
  it('is an ordinary drawer, and leaves nothing of its own in it', () => {
    const real = shelf();
    const drawer = openDrawer(() => real);
    drawer.setItem('a', '1');
    expect([real.getItem('a'), drawer.getItem('a'), drawer.keeps('a'), real.getItem('j5mm-probe')]).toEqual(['1', '1', true, null]);
    drawer.removeItem('a');
    expect(drawer.getItem('a')).toBeNull();
  });

  it('still remembers Monday on Tuesday when the browser will not', () => {
    const drawer = openDrawer(() => {
      throw new Error('SecurityError');
    });
    drawer.setItem('career', 'Monday');
    expect([drawer.getItem('career'), drawer.keeps('career')]).toEqual(['Monday', false]);
    drawer.removeItem('career');
    expect(drawer.getItem('career')).toBeNull();
  });

  it('carries on loose when it is full, and only owns up to what did not fit', () => {
    const real = shelf(5);
    const drawer = openDrawer(() => real);
    drawer.setItem('a', 'old');
    drawer.setItem('a', 'much too long');
    drawer.setItem('b', 'fits');
    expect([drawer.getItem('a'), drawer.keeps('a'), drawer.keeps('b'), real.getItem('a')]).toEqual(['much too long', false, true, 'old']);
    drawer.setItem('a', 'new');
    expect([drawer.getItem('a'), drawer.keeps('a'), real.getItem('a')]).toEqual(['new', true, 'new']);
  });
});
