import { describe, expect, it } from 'vitest';
import { bareFridge, FRIDGE_KEY, loadFridge, pinEnding, pinNight, saveFridge, type Snap } from './fridge';
import { ENDING_ARCHIVE } from './week';

const snap = (n: number): Snap => ({ src: `data:image/jpeg;base64,AAA${n}`, caption: `no. ${n}`, alt: 'him' });
const shelf = (raw: string | null = null) => {
  const data = new Map<string, string>(raw === null ? [] : [[FRIDGE_KEY, raw]]);
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const ending = ENDING_ARCHIVE[3]!.endingId;

describe('the fridge', () => {
  it('is the same when you open it again', () => {
    const s = shelf();
    const full = pinEnding(pinNight(pinNight(bareFridge(), 0, snap(0)), 1, snap(1)), ending, snap(1));
    expect(saveFridge(s, full)).toBe(true);
    expect(loadFridge(s)).toEqual(full);
  });

  it('starts a clean door on a Monday, keeps the endings, and leaves a gap for a night she missed', () => {
    const old = pinEnding(pinNight(bareFridge(), 0, snap(0)), ending, snap(9));
    expect(pinNight(old, 3, snap(3)).week).toEqual([snap(0), null, null, snap(3)]);
    expect(pinNight(pinNight(old, 3, snap(3)), 0, snap(4))).toEqual({ week: [snap(4)], kept: { [ending]: snap(9) } });
  });

  it('keeps the first picture of an ending', () => {
    const once = pinEnding(bareFridge(), ending, snap(1));
    expect(pinEnding(once, ending, snap(2))).toBe(once);
    expect(pinEnding(once, 'x', null)).toBe(once);
  });

  it('is not fussy about what somebody else has left in it', () => {
    for (const raw of ['', '{', 'null', '7', '[]', '{"week":7,"kept":[]}', '{"week":{}}']) expect(loadFridge(shelf(raw))).toEqual(bareFridge());
    const bad = { src: 'https://example.com/spy.png', caption: '', alt: '' };
    const raw = JSON.stringify({ week: [snap(0), bad, { ...snap(1), src: 'data:image/svg+xml;base64,AAA' }, { ...snap(1), caption: 4 }], kept: { [ending]: snap(2), nonsense: snap(3), __proto__: snap(4) } });
    expect(loadFridge(shelf(raw))).toEqual({ week: [snap(0), null, null, null], kept: { [ending]: snap(2) } });
  });

  it('has room for Saturday, does not mind if there has not been one, and keeps it when the week starts again', () => {
    const s = shelf();
    const full = { ...pinNight(bareFridge(), 0, snap(0)), saturday: snap(6) };
    saveFridge(s, full);
    expect(loadFridge(s)).toEqual(full);
    expect(pinNight(loadFridge(s), 0, snap(1)).saturday).toEqual(snap(6));
    expect('saturday' in loadFridge(shelf('{"week":[],"kept":{}}'))).toBe(false);
    expect('saturday' in loadFridge(shelf('{"saturday":{"src":"javascript:alert(1)","caption":"","alt":""}}'))).toBe(false);
  });

  it('has room for Sunday next to it, and one does not depend on the other', () => {
    const s = shelf();
    const full = { ...bareFridge(), saturday: snap(6), sunday: snap(7) };
    saveFridge(s, full);
    expect(loadFridge(s)).toEqual(full);
    expect(loadFridge(shelf(JSON.stringify({ sunday: snap(7), saturday: 'gone' })))).toEqual({ ...bareFridge(), sunday: snap(7) });
    expect('sunday' in loadFridge(shelf('{"sunday":{"src":"javascript:alert(1)","caption":"","alt":""}}'))).toBe(false);
  });

  it('does not make a fuss when it is full', () => {
    expect(saveFridge({ getItem: () => null, setItem: () => { throw new Error('quota'); } }, bareFridge())).toBe(false);
    expect(loadFridge({ getItem: () => { throw new Error('no'); }, setItem: () => undefined })).toEqual(bareFridge());
  });
});
