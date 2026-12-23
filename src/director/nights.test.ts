import { describe, expect, it } from 'vitest';
import {
  CHORE3_CAP,
  CHORE_BASE_TIMES,
  Director,
  PROMPT_DURATION,
  PROMPT_LEAD_IN,
  WARN_AT,
  type DirectorEvent,
} from './director';
import {
  MumState,
  NIGHTS,
  ONE_SEC_GRACE,
  nightSpec,
  type PromptContext,
} from './nights';
import { gearById } from '../mmo/sim/gear';

const ctx = (patch: Partial<PromptContext> = {}): PromptContext => ({
  inCombat: false,
  tradedRecently: false,
  usedArchivistThisWeek: false,
  ...patch,
});

describe('NIGHTS data', () => {
  it('covers five nights with three slots each', () => {
    expect(NIGHTS).toHaveLength(5);
    for (const night of NIGHTS) {
      expect(Object.keys(night.slots).sort()).toEqual(['laundry', 'mugs', 'wrappers']);
      for (const chore of Object.values(night.slots)) {
        expect(chore.count).toBeGreaterThanOrEqual(2);
        expect(['carry', 'tug']).toContain(chore.verb);
      }
    }
  });

  it('escalates Friday wrappers to five and grants double xp', () => {
    const friday = nightSpec(4);
    expect(friday.slots.wrappers.count).toBe(5);
    expect(friday.beats.doubleXp).toBe(true);
    expect(friday.beats.inspection).toBeDefined();
  });

  it('schedules the Wednesday phone call inside the session', () => {
    const wednesday = nightSpec(2);
    const phone = wednesday.beats.phone;
    expect(phone).toBeDefined();
    if (!phone) return;
    expect(phone.at).toBeGreaterThan(0);
    expect(phone.until).toBeGreaterThan(phone.at);
    expect(phone.until).toBeLessThan(WARN_AT);
  });

  it('dangles a different, dearer thing in Wyn\'s window every night', () => {
    const prices = NIGHTS.map((n) => gearById(n.goal).price);
    expect(new Set(prices).size).toBe(5);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it('gives every world event a decent run before dinner', () => {
    for (const night of NIGHTS) {
      expect(night.beats.worldEvents.length).toBeGreaterThan(0);
      for (const e of night.beats.worldEvents) expect(e.at + 36).toBeLessThan(WARN_AT);
    }
  });

  it('schedules each inspection after the laundry prompt and before its cap', () => {
    for (const night of NIGHTS) {
      const inspection = night.beats.inspection;
      if (!inspection) continue;
      expect(inspection.at).toBeGreaterThanOrEqual(CHORE_BASE_TIMES.laundry + PROMPT_DURATION);
      expect(inspection.at).toBeLessThanOrEqual(CHORE3_CAP);
    }
  });

  it('clamps out-of-range night lookups', () => {
    expect(nightSpec(-3).night).toBe(0);
    expect(nightSpec(9).night).toBe(4);
  });

  it('floors fractional night lookups', () => {
    expect(nightSpec(1.5).night).toBe(1);
  });
});

describe('MumState', () => {
  it('starts from the carried suspicion, clamped', () => {
    expect(new MumState(4).suspicion).toBe(4);
    expect(new MumState(25).suspicion).toBe(10);
    expect(new MumState(-2).suspicion).toBe(0);
  });

  it('maps suspicion to tone tiers', () => {
    expect(new MumState(0).tier).toBe(0);
    expect(new MumState(3).tier).toBe(1);
    expect(new MumState(6).tier).toBe(2);
    expect(new MumState(9).tier).toBe(3);
  });

  it('charges ignored prompts +2', () => {
    const mum = new MumState(0);
    mum.onPromptClosed('ignored', null, ctx());
    expect(mum.suspicion).toBe(2);
  });

  it('one sec: +1 suspicion, +1 lie debt, and 15s of grace', () => {
    const mum = new MumState(0);
    const j = mum.onPromptClosed('answered', 1, ctx());
    expect(mum.suspicion).toBe(1);
    expect(j.lieDebtDelta).toBe(1);
    expect(j.graceExtendSeconds).toBe(ONE_SEC_GRACE);
  });

  it('combat is a fine excuse when it is true, and worse than useless when it is not', () => {
    const mum = new MumState(4);
    const lie = mum.onPromptClosed('answered', 2, ctx({ inCombat: false }));
    expect(mum.suspicion).toBe(5);
    expect(lie.facts.technicallyTrue).toBeUndefined();
    const honest = new MumState(4);
    const truth = honest.onPromptClosed('answered', 2, ctx({ inCombat: true }));
    expect(honest.suspicion).toBe(3);
    expect(truth.facts.technicallyTrue).toBe(true);
  });

  it('the economy defence needs evidence', () => {
    const broke = new MumState(0);
    broke.onPromptClosed('answered', 3, ctx({ tradedRecently: false }));
    expect(broke.suspicion).toBe(1);
    const trader = new MumState(0);
    const j = trader.onPromptClosed('answered', 3, ctx({ tradedRecently: true }));
    expect(trader.suspicion).toBe(0);
    expect(j.facts.evidenceBased).toBe(true);
  });

  it('historical preservation lands once a week', () => {
    const mum = new MumState(0);
    const first = mum.onPromptClosed('answered', 4, ctx({ usedArchivistThisWeek: false }));
    expect(first.facts.archivist).toBe(true);
    expect(first.archivistSpent).toBe(true);
    expect(mum.suspicion).toBe(0);
    const again = mum.onPromptClosed('answered', 4, ctx({ usedArchivistThisWeek: true }));
    expect(again.facts.archivist).toBeUndefined();
    // +1 for the spent line, +1 for reusing an option tonight.
    expect(mum.suspicion).toBe(2);
  });

  it('penalises reusing an excuse within the night', () => {
    const mum = new MumState(0);
    mum.onPromptClosed('answered', 2, ctx({ inCombat: true })); // -1 → 0 (clamped)
    mum.onPromptClosed('answered', 2, ctx({ inCombat: true })); // reuse +1, honesty -1 → 0
    expect(mum.suspicion).toBe(0);
    mum.onPromptClosed('answered', 1, ctx()); // +1
    mum.onPromptClosed('answered', 1, ctx()); // reuse +1, one-sec +1
    expect(mum.suspicion).toBe(3);
  });

  it('chores calm her; inspections swing both ways', () => {
    const mum = new MumState(6);
    mum.onChoreCompleted();
    expect(mum.suspicion).toBe(4);
    mum.onChoreOverdue();
    expect(mum.suspicion).toBe(5);
    mum.onInspection('caught');
    expect(mum.suspicion).toBe(7);
    mum.onInspection('flipped');
    expect(mum.suspicion).toBe(6);
    mum.onInspection('homework');
    expect(mum.suspicion).toBe(3);
  });
});

describe('director night hooks', () => {
  function collect(d: Director, until: number, dt = 0.5): { t: number; ev: DirectorEvent }[] {
    const log: { t: number; ev: DirectorEvent }[] = [];
    while (d.t < until) {
      for (const ev of d.update(dt)) log.push({ t: d.t, ev });
    }
    return log;
  }

  it('emits a lead-in shortly before each scheduled line', () => {
    const d = new Director();
    const log = collect(d, WARN_AT + 5);
    const leadIns = log.filter((e) => e.ev.type === 'promptLeadIn');
    const lineIds = leadIns.map((e) => (e.ev.type === 'promptLeadIn' ? e.ev.lineId : ''));
    expect(lineIds).toEqual(['intro', 'mugs', 'wrappers', 'laundry', 'warn']);
    for (const lead of leadIns) {
      if (lead.ev.type !== 'promptLeadIn') continue;
      const fire = log.find(
        (e) => e.ev.type === 'npcLine' && e.ev.lineId === (lead.ev.type === 'promptLeadIn' ? lead.ev.lineId : ''),
      );
      expect(fire).toBeDefined();
      if (fire) {
        expect(fire.t - lead.t).toBeGreaterThanOrEqual(PROMPT_LEAD_IN - 0.51);
        expect(fire.t - lead.t).toBeLessThanOrEqual(PROMPT_LEAD_IN + 0.51);
      }
    }
  });

  it('extendNextChore pushes only the next pending chore', () => {
    const d = new Director();
    expect(d.extendNextChore(15)).toBe(true);
    const log = collect(d, CHORE_BASE_TIMES.mugs + 20);
    const mugs = log.find((e) => e.ev.type === 'choreRequested');
    expect(mugs).toBeDefined();
    if (mugs) expect(mugs.t).toBeGreaterThanOrEqual(CHORE_BASE_TIMES.mugs + 15);
  });

  it('never pushes laundry past its cap', () => {
    const d = new Director();
    // Burn through mugs and wrappers first.
    collect(d, CHORE_BASE_TIMES.wrappers + 1);
    for (let i = 0; i < 20; i++) d.extendNextChore(15);
    const log = collect(d, CHORE3_CAP + PROMPT_DURATION);
    const laundry = log.find(
      (e) => e.ev.type === 'choreRequested' && e.ev.chore === 'laundry',
    );
    expect(laundry).toBeDefined();
    if (laundry) expect(laundry.t).toBeLessThanOrEqual(CHORE3_CAP + 1);
  });

  it('returns false once every chore has been requested', () => {
    const d = new Director();
    collect(d, CHORE3_CAP + 5);
    expect(d.extendNextChore(15)).toBe(false);
  });

  it('fireInspection opens a real prompt that obeys the stack', () => {
    const d = new Director();
    collect(d, 45); // inside the mugs prompt window (38..58)
    expect(d.activePrompt?.lineId).toBe('mugs');
    const events = d.fireInspection();
    expect(events.some((e) => e.type === 'promptClosed' && e.lineId === 'mugs')).toBe(true);
    expect(d.activePrompt?.lineId).toBe('inspect');
    // Never twice.
    expect(d.fireInspection()).toEqual([]);
    // Timeout still applies.
    const log = collect(d, d.t + PROMPT_DURATION + 1);
    expect(
      log.some((e) => e.ev.type === 'promptClosed' && e.ev.lineId === 'inspect' && e.ev.result === 'ignored'),
    ).toBe(true);
  });
});
