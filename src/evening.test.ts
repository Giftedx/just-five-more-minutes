import { describe, expect, it } from 'vitest';
import { Evening, type Cue, type EveningOpts, type Witness } from './evening';
import { nightSpec } from './director/nights';
import { PROMPT_DURATION, SESSION_LENGTH, type ChoreId } from './director/director';
import { MudwickSim } from './mmo/sim/sim';
import { EXTRA, GIVEN, GRACE, OUTDOORS, READ_ALOUD, THANKS, THROWN } from './dialogue/script';
import { exposureOf, SNAPPED } from './dialogue/photographs';
import { computeScore } from './score/score';
import { subjects } from './score/remarks';

const playing: Witness = { activity: 'combat', inCombat: true, immersion: 0, hp: 10, deaths: 0, gold: 200, held: null };

function evening(night: number, opts: Partial<EveningOpts> = {}): Evening {
  const spec = nightSpec(night);
  const items = (['mugs', 'wrappers', 'laundry'] as ChoreId[]).flatMap((chore) =>
    Array.from({ length: spec.slots[chore].count }, (_, i) => ({ id: `${chore}-${i}`, chore })));
  return new Evening({ spec, items, ...opts });
}

interface Said { t: number; who: string; text: string }

/** Lives through an evening; `act` is called every tenth of a second. */
function live(e: Evening, until: number, act?: (e: Evening) => Witness | void): { cues: { t: number; cue: Cue }[]; said: Said[] } {
  const cues: { t: number; cue: Cue }[] = [];
  const said: Said[] = [];
  e.talk.onLine = (l) => said.push({ t: e.t, who: l.who, text: l.text });
  while (e.t < until && !e.ended) {
    const seen = act?.(e) ?? playing;
    for (const cue of e.update(0.1, seen)) cues.push({ t: e.t, cue });
  }
  return { cues, said };
}

const doChore = (e: Evening, chore: ChoreId): void => {
  const { count, verb } = e.spec.slots[chore];
  for (let i = 0; i < count; i++) {
    if (verb === 'tug') e.tug(`${chore}-${i}`);
    else {
      e.pickUp(`${chore}-${i}`);
      e.place();
    }
  }
};

describe('Evening', () => {
  it('walks her to the door, asks, argues, and lets her have the last word before she goes', () => {
    const e = evening(0);
    const { cues, said } = live(e, 25, (x) => {
      if (x.talk.options.length) x.answer(2);
    });
    expect(cues.map((c) => c.cue.type)).toEqual(['footsteps', 'mum', 'mum']);
    expect(cues[1]!.cue).toMatchObject({ where: 'door', pose: 'towel' });
    expect(cues[2]!.cue).toMatchObject({ where: 'gone' });
    expect(said.map((s) => s.who)).toEqual(['mum', 'mike', 'mum']);
    expect(said[2]!.text).toBe('So I see. Is the green one winning?');
    expect(e.mumAt).toBe('gone');
  });

  it('does not break off her own inspection to ask for the laundry', () => {
    const e = evening(3);
    live(e, 299, (x) => {
      for (const [chore, at] of [['mugs', 60], ['wrappers', 146]] as const) if (x.t >= at && !x.tracker.isCompleted(chore)) doChore(x, chore);
      if (x.talk.options.length && x.director.activePrompt?.lineId !== 'inspect') x.answer(1);
    });
    const at = (id: string): number => e.director.prompts.find((p) => p.lineId === id)!.openedAt;
    expect(at('laundry') - at('inspect')).toBeGreaterThanOrEqual(PROMPT_DURATION);
    expect(e.director.prompts.map((p) => p.lineId)).toEqual(['intro', 'mugs', 'wrappers', 'inspect', 'laundry', 'warn']);
  });

  it('gives him the last minute from wherever she is standing', () => {
    const e = evening(0);
    // As late as she ever asks for anything, and he does not answer.
    live(e, 170);
    e.director.extendNextChore(90);
    e.talk.onLine = null;
    let warned: { offstage: boolean; at: string } | null = null;
    while (e.t < 250) {
      e.update(0.1, playing);
      if (!warned && e.director.activePrompt?.lineId === 'warn') warned = { offstage: e.talk.current?.offstage ?? false, at: e.mumAt };
    }
    expect(warned).toEqual({ offstage: false, at: 'door' });
    const alone = evening(0);
    let shouted = false;
    live(alone, 245, (x) => {
      if (x.talk.options.length && x.director.activePrompt?.lineId !== 'warn') x.answer(1);
      if (x.director.activePrompt?.lineId === 'warn') shouted ||= x.talk.current?.offstage ?? false;
    });
    expect(shouted).toBe(true);
  });

  it('does not start on the weather with a question due', () => {
    const e = evening(0);
    live(e, 60, (x) => void (x.talk.options.length && x.answer(3)));
    e.director.extendNextChore(2.5);
    const { said } = live(e, 110, (x) => void (x.talk.options.length && x.answer(3)));
    expect(e.director.prompts.map((p) => p.lineId)).toContain('wrappers');
    expect(said.map((s) => s.text)).not.toContain(OUTDOORS[0]);
  });

  it('gets through as nonsense first when he is deep in the game', () => {
    const { said } = live(evening(0), 12, () => ({ ...playing, immersion: 0.9 }));
    expect(said[0]!.text).toBe('…five minutes… …castle roll…');
    expect(said[1]!.text).toContain('Casserole');
  });

  it('calls out a combat claim made from the middle of the carpet', () => {
    const { said } = live(evening(0), 20, (x) => {
      if (x.talk.options.length) x.answer(2);
      return { ...playing, activity: 'away' };
    });
    expect(said.at(-1)!.text).toContain('not even AT the computer');
  });

  it('reads what he typed back to him, once', () => {
    const e = evening(0);
    e.noteSaid('mum is coming quick hide everything', 'mum');
    const { said } = live(e, 130, (x) => {
      if (x.t > 40 && x.t < 40.2) x.noteSaid('$& lol', 'plain');
    });
    const aloud = said.filter((s) => /I CAN read|Is that to me/.test(s.text));
    expect(aloud.map((s) => s.text)).toEqual(["'mum is coming quick hide e…'. I CAN read, you know. I taught you."]);
    // First the evidence, then the washing up.
    expect(said[said.indexOf(aloud[0]!) + 1]).toMatchObject({ who: 'mum' });
    expect(READ_ALOUD.plain[0]).toContain('{said}');
  });

  it('forgets what is not in front of her', () => {
    const { said } = live(evening(1), 60, (x) => {
      if (x.t < 0.2) x.noteSaid('brb', 'brb');
      return { ...playing, activity: 'away' };
    });
    expect(said.some((s) => /RIGHT_BACK|right back/i.test(s.text))).toBe(false);
  });

  it('gives him the credit if he says he will be right back, and is', () => {
    const back = (gap: number): boolean => {
      const e = evening(0);
      live(e, 20);
      e.noteSaid('brb mum wants mugs', 'mum');
      live(e, 20 + gap);
      doChore(e, 'mugs');
      return e.sessionData(new MudwickSim(1)).rightBack === true;
    };
    expect(back(20)).toBe(true);
    expect(back(110)).toBe(false);
  });

  it('answers herself if he will not', () => {
    const e = evening(0);
    const { said } = live(e, 34);
    expect(said.at(-1)!.text).toBe("I'll take that as a 'yes, Mum'.");
    expect(e.mum.suspicion).toBe(2);
  });

  it('says thank you, and is briefly lost for words if it was already done', () => {
    const e = evening(0);
    const { said, cues } = live(e, 62, (x) => {
      if (x.talk.options.length) x.answer(1);
      if (x.t > 20 && x.tracker.progress('mugs').done === 0) doChore(x, 'mugs');
    });
    expect(said.some((s) => s.text === "I was going to ask you about the mugs. It's done. …Who are you?")).toBe(true);
    expect(cues.some((c) => c.cue.type === 'choreDone')).toBe(true);
    expect(e.director.prompts[1]).toMatchObject({ lineId: 'mugs', result: 'answered', option: null });

    const later = evening(1);
    const after = live(later, 75, (x) => {
      if (x.talk.options.length) x.answer(1);
      if (x.t > 55 && !x.tracker.isCompleted('mugs')) doChore(x, 'mugs');
    });
    expect(after.said.some((s) => s.text === THANKS[1]!.mugs![0])).toBe(true);
  });

  it('gets less patient about things nobody has started', () => {
    const e = evening(0);
    live(e, 85, (x) => { if (x.talk.options.length) x.answer(2); });
    expect(e.mum.suspicion).toBeGreaterThan(0);
  });

  it('gives the phone line to Linda for thirty seconds and not one word less', () => {
    const e = evening(2);
    const { cues, said } = live(e, 175, (x) => { if (x.talk.options.length) x.answer(2); });
    const line = cues.filter((c) => c.cue.type === 'line');
    expect(line.map((c) => (c.cue.type === 'line' ? c.cue.up : null))).toEqual([false, true]);
    expect(line[1]!.t - line[0]!.t).toBeCloseTo(30, 0);
    expect(cues.find((c) => c.cue.type === 'ring')!.t).toBeLessThan(line[0]!.t);
    expect(said.filter((s) => s.text.includes('Linda') || s.text.startsWith('…')).length).toBeGreaterThan(3);
    expect(e.sessionData(new MudwickSim(1)).modemScream).toBe(true);
  });

  it('parents with a hand over the receiver', () => {
    const e = evening(2);
    const { said } = live(e, 165, (x) => {
      if (x.talk.options.length) x.answer(2);
      if (x.t > 75 && !x.tracker.isCompleted('mugs')) doChore(x, 'mugs');
    });
    const i = said.findIndex((s) => s.text === 'Hold on, Linda.');
    expect(i).toBeGreaterThan(0);
    expect(said.slice(i).some((s) => s.text.includes('Sorry, Linda'))).toBe(true);
  });

  describe('the inspection', () => {
    const inspect = (activity: (x: Evening) => Witness['activity']): { e: Evening; last: string } => {
      const e = evening(3);
      const { said } = live(e, 225, (x) => {
        if (x.talk.options.length) x.answer(1);
        return { ...playing, activity: activity(x) };
      });
      const i = said.findIndex((s) => s.text.includes('happening in here') || s.text.includes('what I am looking at'));
      expect(i).toBeGreaterThan(0);
      return { e, last: said[i + 2]!.text };
    };

    it('catches goblins', () => {
      const { e, last } = inspect(() => 'combat');
      expect(last).toBe('Is the goblin in the homework?');
      expect(e.sessionData(new MudwickSim(1)).inspectionFailed).toBe(true);
    });

    it('is not fooled by a document that arrives after she does', () => {
      const { e, last } = inspect((x) => (x.mumAt === 'inside' ? 'homework' : 'combat'));
      expect(last).toContain('Henry the Eighth');
      expect(e.sessionData(new MudwickSim(1)).inspectionFailed).toBe(false);
    });

    it('accepts the Tudors if they were there first', () => {
      expect(inspect((x) => (x.t > 194 ? 'homework' : 'combat')).last).toContain("That's the essay?");
    });

    it('is most alarmed by tidying', () => {
      expect(inspect((x) => (x.t > 190 ? 'away' : 'combat')).last).toContain('Are you ill?');
    });

    it('only happens on a Friday to people who have earned it', () => {
      const e = evening(4);
      const { cues } = live(e, 235, (x) => {
        if (x.talk.options.length) x.answer(2);
        for (const c of ['mugs', 'wrappers', 'laundry'] as const) if (x.tracker.isRequested(c) && !x.tracker.isCompleted(c)) doChore(x, c);
      });
      expect(cues.some((c) => c.cue.type === 'mum' && c.cue.where === 'inside')).toBe(false);
    });
  });

  it('runs every night to dinner, on time, with a report at the end of it', () => {
    for (let night = 0; night < 5; night++) for (const manners of ['answers', 'ignores'] as const) {
      const e = evening(night, { suspicion: 4, lieDebt: 3 });
      const { cues, said } = live(e, SESSION_LENGTH + 1, (x) => { if (manners === 'answers' && x.talk.options.length) x.answer(3); });
      expect(e.ended).toBe(true);
      expect(cues.at(-1)!.cue.type).toBe('dinner');
      expect(said.at(-2)!.text).toContain('DINNER');
      expect(said.at(-1)!.text).toBe(EXTRA[night]!.silence);
      expect(said.length).toBeGreaterThan(10);
      expect(cues.filter((c) => c.cue.type === 'worldEvent')).toHaveLength(e.spec.beats.worldEvents.length);
      const score = computeScore(e.sessionData(new MudwickSim(night)));
      expect(score.total).toBeGreaterThanOrEqual(0);
      expect(e.director.prompts.every((p) => p.result !== 'open')).toBe(true);
    }
  });

  describe('just five more minutes', () => {
    /** Does the first `chores` things he is asked, then says one thing at the end. */
    const plead = (night: number, chores: number, option: number, standing = false) => {
      const e = evening(night);
      let over = 0;
      let asked = Infinity;
      const { cues, said } = live(e, SESSION_LENGTH + 90, (x) => {
        if (x.t >= SESSION_LENGTH) {
          over += 0.1;
          if (x.talk.options.length === 2 && asked === Infinity) {
            asked = over;
            x.answer(option);
          }
        } else {
          if (x.talk.options.length) x.answer(2);
          for (const c of (['mugs', 'wrappers', 'laundry'] as const).slice(0, chores)) if (x.tracker.isRequested(c) && !x.tracker.isCompleted(c)) doChore(x, c);
        }
        return { ...playing, activity: standing && x.t > SESSION_LENGTH - 5 ? 'away' : 'combat' };
      });
      expect(e.ended).toBe(true);
      expect(cues.filter((c) => c.cue.type === 'dinner')).toHaveLength(1);
      for (let i = 0; i < 80; i++) e.update(0.1, playing);
      const lines = said.slice(said.findIndex((l) => l.text.includes('DINNER')) + 1).map((l) => l.text);
      return { e, lines, borrowed: over - asked, fact: e.sessionData(new MudwickSim(1)).dinner };
    };

    it('is a transaction: a tidy room is worth forty-five seconds, and she is counting', () => {
      for (let night = 0; night < 5; night++) for (const chores of [1, 2, 3]) {
        const { lines, borrowed, fact } = plead(night, chores, 1);
        expect(borrowed).toBeCloseTo(GRACE[chores]!, 0);
        expect(lines[0]).toBe('Just five more minutes!');
        expect(lines[1]).toContain(['', 'Fifteen', 'Twenty-five', 'Forty-five'][chores]);
        expect(lines.at(-1)).toBe(EXTRA[night]!.time);
        expect(fact).toBe('granted');
      }
    });

    it('is otherwise a matter of units', () => {
      const { lines, borrowed, fact } = plead(0, 0, 1);
      expect(lines).toEqual(['Just five more minutes!', 'Five.', '…Minutes?', 'Four.']);
      expect(borrowed).toBeGreaterThan(3);
      expect(borrowed).toBeLessThan(12);
      expect(fact).toBe('refused');
    });

    it('need not come up', () => {
      const { lines, fact } = plead(1, 3, 2);
      expect(lines).toEqual(['Coming!', EXTRA[1]!.coming]);
      expect(fact).toBe('coming');
      const up = plead(1, 3, 1, true);
      expect(up.lines).toEqual([]);
      expect(up.fact).toBeUndefined();
    });

    it('is preceded, from Tuesday, by a bit of humming, with nobody talking over it', () => {
      for (let night = 0; night < 5; night++) for (const helpful of [true, false]) {
        const { cues, said } = live(evening(night), 295, (x) => {
          if (x.talk.options.length) x.answer(1);
          if (helpful) for (const c of ['mugs', 'wrappers', 'laundry'] as const) if (x.tracker.isRequested(c) && !x.tracker.isCompleted(c)) doChore(x, c);
        });
        const hums = cues.filter((c) => c.cue.type === 'hum');
        expect(hums.length, `night ${night}, helpful ${helpful}`).toBe(night ? 1 : 0);
        for (const { t } of hums) expect(said.filter((s) => s.t > t && s.t < t + 9).map((s) => s.text)).toEqual([]);
      }
    });

    it('need not even come up, if he is already on the stairs', () => {
      for (let night = 0; night < 5; night++) {
        const e = evening(night, { startAt: 230 });
        live(e, 236);
        e.comeDown();
        expect(e.ended, 'not before she has mentioned it').toBe(false);
        live(e, 270, () => ({ ...playing, activity: 'away' }));
        expect(e.dinnerSoon).toBe(true);
        e.comeDown();
        const cues = e.update(0.1, { ...playing, activity: 'away' });
        expect(cues.filter((c) => c.type === 'dinner')).toHaveLength(1);
        expect(e.talk.current?.text).toBe(EXTRA[night]!.early);
        expect(e.sessionData(new MudwickSim(1)).dinner).toBe('early');
        e.comeDown();
        for (let i = 0; i < 900; i++) expect(e.update(0.1, playing).filter((c) => c.type === 'dinner')).toEqual([]);
      }
    });

    it('tells him how long he has got', () => {
      const e = evening(0, { startAt: 295 });
      live(e, 299);
      expect(e.remaining).toBeCloseTo(1, 0);
      expect(e.overtime).toBe(false);
    });
  });

  it('is never the same week twice in one week', () => {
    // Four kinds of boy, Monday to Friday, saying the same thing every single time.
    for (const [option, chores] of [[1, 3], [1, 0], [2, 3], [3, 1], [4, 2]] as const) {
      const week: string[] = [];
      for (let night = 0; night < 5; night++) {
        const e = evening(night, { lieDebt: night * 3 });
        const { said } = live(e, SESSION_LENGTH + 90, (x) => {
          if (x.talk.options.length) x.answer(Math.min(option, x.talk.options.length));
          for (const c of (['mugs', 'wrappers', 'laundry'] as const).slice(0, chores)) if (x.tracker.isRequested(c) && !x.tracker.isCompleted(c)) doChore(x, c);
        });
        week.push(...said.filter((l) => l.who === 'mum' && l.text.length > 30).map((l) => l.text));
        week.push(...subjects(computeScore(e.sessionData(new MudwickSim(night))), night).map((r) => r.remark));
      }
      expect(week.filter((l, i) => week.indexOf(l) !== i), `option ${option}, ${chores} chores`).toEqual([]);
    }
  });

  it('has something to say about being used as a shelf, but only while she is there', () => {
    for (let night = 0; night < 5; night++) {
      const e = evening(night);
      expect(e.noteGiven('mugs')).toBe(false);
      e.noteThrown(true);
      let there = false;
      const { said } = live(e, 120, (x) => {
        if (x.talk.options.length) x.answer(1);
        if (there || x.mumAt === 'gone' || x.talk.asking) return;
        there = true;
        expect(x.noteGiven('bed')).toBe(false);
        expect(x.noteGiven('mugs')).toBe(true);
        expect(x.noteGiven('mugs')).toBe(false);
        x.noteThrown(false);
        x.noteThrown(false);
      });
      expect(there).toBe(true);
      expect(said.filter((l) => l.text === GIVEN.mugs[night])).toHaveLength(1);
      expect(said.filter((l) => l.text === THROWN[night]![1])).toHaveLength(1);
      expect(said.filter((l) => l.text === THROWN[night]![0])).toHaveLength(0);
    }
  });

  it('gets the weather shouted up to it once a night, and not while she is on the phone', () => {
    for (let night = 0; night < 5; night++) {
      const { said } = live(evening(night), SESSION_LENGTH, (x) => {
        if (x.talk.options.length) x.answer(1);
      });
      const weather = said.filter((l) => l.text === OUTDOORS[night]);
      expect(weather, `night ${night}`).toHaveLength(1);
      // Nobody can hear fireworks that have not gone off yet.
      if (night === 4) expect(weather[0]!.t).toBeGreaterThan(210);
    }
  });

  it('has its picture taken, once a night, whatever he is doing', () => {
    for (let night = 0; night < 5; night++) for (const activity of ['combat', 'homework', 'away'] as const) for (const option of [0, 1, 2]) {
      const what = `night ${night}, ${activity}, ${option}`;
      const { cues, said } = live(evening(night), SESSION_LENGTH + 90, (x) => {
        if (option && x.talk.options.length) x.answer(option);
        return { ...playing, activity };
      });
      const photos = cues.filter((c) => c.cue.type === 'photo');
      expect(photos, what).toHaveLength(1);
      const { cue, t } = photos[0]!;
      expect(cue, what).toEqual({ type: 'photo', of: exposureOf(activity), flash: true });
      // Camera out, in the doorway, then the click, then the row about it.
      expect(cues.filter((c) => c.cue.type === 'mum' && c.t <= t).at(-1)!.cue, what).toMatchObject({ where: 'door', pose: 'snap' });
      const row = SNAPPED[night]![activity === 'away' ? 'up' : 'sat'];
      expect(said.filter((l) => l.t >= t).slice(0, 3).map((l) => l.text), what).toEqual(row);
    }
  });

  it('takes one from the landing if he goes down before she has got it out', () => {
    const e = evening(0, { startAt: 250 });
    const { cues } = live(e, 262, (x) => {
      if (x.talk.options.length) x.answer(1);
      if (x.t > 255) x.comeDown();
      return { ...playing, activity: 'away' };
    });
    e.comeDown();
    const { cues: more } = live(e, 400);
    const photos = [...cues, ...more].filter((c) => c.cue.type === 'photo');
    expect(photos.map((c) => c.cue)).toEqual([{ type: 'photo', of: 'up', flash: expect.any(Boolean) }]);
  });

  it('can be joined halfway through', () => {
    const e = evening(2, { startAt: 160 });
    expect(e.list.map((c) => c.chore)).toEqual(['mugs', 'wrappers']);
    const { cues } = live(e, 240);
    expect(cues.some((c) => c.cue.type === 'line' || c.cue.type === 'worldEvent')).toBe(false);
  });

  describe('in writing', () => {
    const lazy = (x: Evening): void => {
      if (x.talk.options.length) x.answer(1);
    };

    it('puts it where he is looking, every night, twice at most, and never talks over herself', () => {
      for (let night = 0; night < 5; night++) {
        const e = evening(night);
        const { cues, said } = live(e, SESSION_LENGTH + 2, lazy);
        const notes = cues.filter((c) => c.cue.type === 'note');
        expect(notes.length, `night ${night}`).toBeGreaterThan(0);
        expect(notes.length).toBeLessThanOrEqual(2);
        expect(new Set(notes.map((n) => (n.cue as { chore: ChoreId }).chore)).size).toBe(notes.length);
        for (const n of notes) {
          // She walked there first, with a thumb ready.
          const walk = cues.filter((c) => c.cue.type === 'mum' && c.t <= n.t).at(-1)!;
          expect(walk.cue).toMatchObject({ where: 'inside', pose: 'stick' });
          expect(n.t - walk.t).toBeGreaterThan(2.8);
          expect(cues.find((c) => c.cue.type === 'mum' && c.t > n.t)!.cue).toMatchObject({ where: 'gone' });
          for (const { requestedAt } of Object.values(e.director.chores)) if (requestedAt !== null) expect(Math.abs(requestedAt - n.t)).toBeGreaterThan(8);
        }
        const long = said.filter((l) => l.who === 'mum' && l.text.length > 30).map((l) => l.text);
        expect(new Set(long).size, `night ${night}`).toBe(long.length);
      }
    });

    it('has the whole argument about it once', () => {
      const { said } = live(evening(0), 170, lazy);
      const at = said.findIndex((l) => l.text === "That's my MINIMAP!");
      expect(said[at]!.who).toBe('mike');
      expect(said[at + 1]!.text).toBe("Then you won't get lost on the way to the mugs.");
    });

    it('is not for boys who do as they are asked', () => {
      const { cues } = live(evening(0), SESSION_LENGTH, (x) => {
        lazy(x);
        for (const c of x.list) if (c.done < c.total) doChore(x, c.chore);
      });
      expect(cues.some((c) => c.cue.type === 'note')).toBe(false);
    });

    it('goes back in her pocket if he does it while she is on the stairs', () => {
      const e = evening(0);
      let stairs = false;
      const { cues } = live(e, 165, (x) => {
        lazy(x);
        stairs ||= x.t > 100 && x['noting'] !== null;
        if (stairs && !x.tracker.isCompleted('mugs')) doChore(x, 'mugs');
      });
      expect(stairs).toBe(true);
      expect(cues.some((c) => c.cue.type === 'note' || (c.cue.type === 'mum' && c.cue.pose === 'stick'))).toBe(false);
    });

    it('can be heard coming off, from the kitchen', () => {
      const e = evening(0);
      const { said } = live(e, 145, (x) => {
        lazy(x);
        if (x.t > 135 && x['peeled'] === 0) x.notePeeled();
      });
      expect(said.some((l) => l.text === 'I heard that peel.')).toBe(true);
    });
  });

  it('notices when the thing she came about is already in his hand', () => {
    const e = evening(0);
    const { said } = live(e, 60, (x) => {
      if (x.talk.options.length) x.answer(1);
      if (x.t < 30) return playing;
      return { ...playing, activity: 'away', inCombat: false, held: 'mugs' };
    });
    expect(said.some((l) => l.text.startsWith("I came up to ask about the mugs, and it's in your hand."))).toBe(true);
    expect(e.director.activePrompt).toBeNull();
    expect(e.director.chores.mugs.requestedAt).not.toBeNull();
  });

  it('would like to remember this', () => {
    const { said } = live(evening(0), 60, (x) => {
      if (x.t < 30) {
        if (x.talk.options.length) x.answer(1);
        return playing;
      }
      return { ...playing, activity: 'away', inCombat: false, held: 'wrappers' };
    });
    const i = said.findIndex((l) => l.text.startsWith("You're carrying the "));
    expect(i).toBeGreaterThan(0);
    expect(said.length).toBeGreaterThan(i + 1);
  });

  it('wonders, the evening after, where the tinfoil went', () => {
    const shouted = (gear: EveningOpts['gear'], night = 1): string[] => live(evening(night, { gear: gear ?? [] }), 150, (x) => {
      if (x.talk.options.length) x.answer(1);
    }).said.map((l) => l.text);
    expect(shouted(['sword']).some((l) => l.includes('tinfoil'))).toBe(true);
    expect(shouted([]).some((l) => l.includes('tinfoil'))).toBe(false);
    // Not again on Wednesday, and not again next week.
    expect(shouted(['sword'], 3).some((l) => l.includes('tinfoil'))).toBe(false);
    expect(shouted(['sword', 'axe']).some((l) => l.includes('tinfoil'))).toBe(false);
  });
});
