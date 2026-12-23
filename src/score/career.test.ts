import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AWAY_PLAN,
  freshCareer,
  loadCareer,
  recordNight,
  completeWeek,
  favouriteExcuse,
  hasTornCareer,
  movedOn,
  TORN_KEY,
  saveCareer,
  weekComplete,
  type NightReportSummary,
} from './career';
import { SKILL_NAMES } from '../mmo/sim/osrs';
import type { ReportHistoryStorage } from './history';

function memoryStorage(initial: Record<string, string> = {}): ReportHistoryStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

function report(total: number): NightReportSummary {
  return {
    total,
    rows: [0, 30, 20, 4],
    endingTitle: 'Employee of the Month (This House)',
    seed: 12648430,
    milestones: ['pocketMoney'],
    choresDone: 3,
  };
}

describe('a save that cannot be read', () => {
  it('is put to one side, not written over', () => {
    const torn = '{"version":1,"week":';
    const storage = memoryStorage({ 'j5mm-career-v1': torn });
    expect(hasTornCareer(storage)).toBe(false);
    const career = loadCareer(storage);
    expect(career).toEqual(freshCareer());
    saveCareer(storage, career);
    expect(storage.data[TORN_KEY]).toBe(torn);
    expect(hasTornCareer(storage)).toBe(true);
    // And an empty drawer is only an empty drawer.
    const empty = memoryStorage();
    loadCareer(empty);
    expect(empty.data).toEqual({});
  });

  it('notices when another window has got there first', () => {
    const monday = freshCareer();
    const tuesday = recordNight(monday, report(50), 0, 0, false, [0, 0, 0, 0]);
    expect(movedOn(monday, freshCareer())).toBe(false);
    expect(movedOn(monday, tuesday)).toBe(true);
    expect(movedOn(tuesday, tuesday)).toBe(false);
  });
});

describe('freshCareer', () => {
  it('starts on Monday with a clean slate and default away plan', () => {
    const c = freshCareer();
    expect(c.week.night).toBe(0);
    expect(c.week.reports).toEqual([]);
    expect(c.week.suspicionCarry).toBe(0);
    expect(c.week.lieDebt).toBe(0);
    expect(c.character.coins).toBe(0);
    expect(c.character.bridgePass).toBe(false);
    expect(c.character.awayPlan).toEqual(DEFAULT_AWAY_PLAN);
    expect(c.tutorials.awayPlanSeen).toBe(false);
    for (const skill of SKILL_NAMES) expect(c.character.xp[skill]).toBe(0);
  });
});

describe('save / load round trip', () => {
  it('persists and restores a career', () => {
    const storage = memoryStorage();
    const c = freshCareer();
    c.character.coins = 137;
    c.character.xp.woodcutting = 512;
    c.character.bridgePass = true;
    c.tutorials.awayPlanSeen = true;
    c.gallery.push('timeWizard');
    expect(saveCareer(storage, c)).toBe(true);
    expect(loadCareer(storage)).toEqual(c);
  });

  it('migrates a legacy v1 career without tutorial progress', () => {
    const legacy = freshCareer() as unknown as Record<string, unknown>;
    delete legacy.tutorials;
    const storage = memoryStorage({ 'j5mm-career-v1': JSON.stringify(legacy) });

    expect(loadCareer(storage)).toEqual({
      ...freshCareer(),
      tutorials: { awayPlanSeen: false },
    });
  });

  it('welcomes back a character from before mining, gear and excuses were invented', () => {
    const old = freshCareer();
    old.character.coins = 88;
    const raw = JSON.parse(JSON.stringify(old)) as { character: { xp: Record<string, number>; gear?: unknown }; week: { excuses?: unknown } };
    delete raw.character.xp['mining'];
    delete raw.character.gear;
    delete raw.week.excuses;
    expect(loadCareer(memoryStorage({ 'j5mm-career-v1': JSON.stringify(raw) }))).toEqual(old);
  });

  it('remembers what he bought and what he said', () => {
    const storage = memoryStorage();
    const c = freshCareer();
    c.character.gear = ['sword', 'hat'];
    const next = recordNight(c, report(50), 0, 0, false, [1, 4, 0, 2]);
    saveCareer(storage, next);
    expect(loadCareer(storage)).toEqual(next);
    expect(favouriteExcuse(next.week.excuses)).toBe(2);
    expect(favouriteExcuse([0, 0, 0, 0])).toBe(1);
  });

  it('returns a fresh career when nothing is stored', () => {
    expect(loadCareer(memoryStorage())).toEqual(freshCareer());
  });

  it.each([
    ['not json', 'garbage'],
    ['wrong version', JSON.stringify({ ...freshCareer(), version: 2 })],
    ['negative coins', JSON.stringify(withCharacter({ coins: -1 }))],
    ['non-finite xp', JSON.stringify(withXp(Number.POSITIVE_INFINITY))],
    ['night out of range', JSON.stringify(withWeek({ night: 5 }))],
    [
      'report count mismatch',
      JSON.stringify(withWeek({ night: 2, reports: [report(50)] })),
    ],
    [
      'report rows out of range',
      JSON.stringify(withWeek({ night: 1, reports: [{ ...report(0), rows: [900, 900, 0, 0] }] })),
    ],
    ['gear that never existed', JSON.stringify(withCharacter({ gear: ['bazooka'] }))],
    ['suspicion out of range', JSON.stringify(withWeek({ suspicionCarry: 11 }))],
    [
      'malformed tutorial progress',
      JSON.stringify({ ...freshCareer(), tutorials: { awayPlanSeen: 'yes' } }),
    ],
  ])('rejects malformed careers (%s) with a fresh one', (_name, raw) => {
    const storage = memoryStorage({ 'j5mm-career-v1': raw });
    expect(loadCareer(storage)).toEqual(freshCareer());
  });

  it('tolerates a throwing storage on save', () => {
    const storage: ReportHistoryStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(saveCareer(storage, freshCareer())).toBe(false);
  });
});

describe('recordNight', () => {
  it('advances the night, halves suspicion (rounded), and appends the report', () => {
    const c = freshCareer();
    const next = recordNight(c, report(54), 7, 1);
    expect(next.week.night).toBe(1);
    expect(next.week.suspicionCarry).toBe(4);
    expect(next.week.lieDebt).toBe(1);
    expect(next.week.reports).toHaveLength(1);
    expect(c.week.night).toBe(0); // pure — original untouched
  });

  it('remembers the archivist line for the rest of the week', () => {
    const c = freshCareer();
    const spent = recordNight(c, report(50), 0, 0, true);
    expect(spent.week.archivistUsed).toBe(true);
    const later = recordNight(spent, report(50), 0, 0, false);
    expect(later.week.archivistUsed).toBe(true); // sticky within the week
    let done = later;
    for (let n = later.week.night; n < 5; n++) done = recordNight(done, report(50), 0, 0);
    expect(completeWeek(done, 'lostWeek', 250).week.archivistUsed).toBe(false);
  });

  it('preserves tutorial progress while recording a night', () => {
    const c = freshCareer();
    c.tutorials.awayPlanSeen = true;

    expect(recordNight(c, report(50), 0, 0).tutorials.awayPlanSeen).toBe(true);
  });

  it('clamps out-of-domain suspicion into 0..10 before halving', () => {
    const c = freshCareer();
    expect(recordNight(c, report(10), 25, 0).week.suspicionCarry).toBe(5);
    expect(recordNight(c, report(10), -3, 0).week.suspicionCarry).toBe(0);
  });

  it("preserves Friday's ending suspicion for the verdict", () => {
    let c = freshCareer();
    for (let night = 0; night < 4; night++) c = recordNight(c, report(60), 0, 0);

    c = recordNight(c, report(60), 8, 0);

    expect(c.week.suspicionCarry).toBe(8);
  });

  it('refuses an extra report after Friday without destroying the saved career', () => {
    let c = freshCareer();
    c.character.coins = 137;
    c.character.xp.woodcutting = 512;
    c.gallery.push('timeWizard');
    for (let night = 0; night < 5; night++) c = recordNight(c, report(60 + night), 4, 0);

    const storage = memoryStorage();
    const afterExtraNight = recordNight(c, report(99), 10, 3);
    expect(saveCareer(storage, afterExtraNight)).toBe(true);

    const loaded = loadCareer(storage);
    expect(loaded.character.coins).toBe(137);
    expect(loaded.character.xp.woodcutting).toBe(512);
    expect(loaded.gallery).toEqual(['timeWizard']);
    expect(loaded.week.reports).toHaveLength(5);
  });
});

describe('completeWeek', () => {
  it('archives the week, resets to Monday, keeps character and gallery', () => {
    let c = freshCareer();
    c.character.coins = 500;
    for (let night = 0; night < 5; night++) c = recordNight(c, report(60 + night), 4, 0);
    expect(c.week.night).toBe(4);
    expect(c.week.reports).toHaveLength(5);

    const done = completeWeek(c, 'timeWizard', 320);
    expect(done.week.night).toBe(0);
    expect(done.week.reports).toEqual([]);
    expect(done.week.lieDebt).toBe(0);
    expect(done.week.suspicionCarry).toBe(0);
    expect(done.character.coins).toBe(500);
    expect(done.gallery).toContain('timeWizard');
    expect(done.weeksCompleted).toEqual([{ endingId: 'timeWizard', total: 320 }]);
  });

  it('does not duplicate gallery entries', () => {
    const c = completeWeek(completeWeek(freshCareer(), 'lostWeek', 90), 'lostWeek', 95);
    expect(c.gallery).toEqual(['lostWeek']);
    expect(c.weeksCompleted).toHaveLength(2);
  });

  it('preserves tutorial progress when completing a week', () => {
    const c = freshCareer();
    c.tutorials.awayPlanSeen = true;

    expect(completeWeek(c, 'lostWeek', 95).tutorials.awayPlanSeen).toBe(true);
  });

  it('round-trips the Friday-complete verdict-pending state', () => {
    let c = freshCareer();
    for (let night = 0; night < 5; night++) c = recordNight(c, report(60), 4, 0);
    expect(weekComplete(c)).toBe(true);
    expect(c.week.night).toBe(4);

    const storage = memoryStorage();
    expect(saveCareer(storage, c)).toBe(true);
    expect(loadCareer(storage)).toEqual(c);
    expect(weekComplete(freshCareer())).toBe(false);
  });
});

// Fixture builders for deliberately-malformed payloads: loose records, not
// Career, so invalid values (night: 5, xp: Infinity) can be expressed.
function withCharacter(patch: Record<string, unknown>): Record<string, unknown> {
  const c = freshCareer();
  return { ...c, character: { ...c.character, ...patch } };
}

function withXp(value: number): Record<string, unknown> {
  const c = freshCareer();
  return withCharacter({ xp: { ...c.character.xp, woodcutting: value } });
}

function withWeek(patch: Record<string, unknown>): Record<string, unknown> {
  const c = freshCareer();
  return { ...c, week: { ...c.week, ...patch } };
}
