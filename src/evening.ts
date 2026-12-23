/**
 * One evening, as a script supervisor would run it: who enters, what has been
 * asked, what was promised, and what Mum could see from where she was
 * standing. Pure: it is told what is happening upstairs and answers with cues.
 */
import { ChoreTracker, choreDefsFor, type ChoreDef, type ChoreTrackerEvent } from './director/chores';
import { Director, PROMPT_DURATION, SESSION_LENGTH, WARN_AT, type ChoreId, type DirectorEvent, type LineId } from './director/director';
import { MumState, type NightSpec, type PhysicalChore } from './director/nights';
import { Conversation, type Line, type MumMood } from './dialogue/conversation';
import { openerFor, reminderFor, repliesFor, retortFor, exchangeFor } from './dialogue/converse';
import {
  CAROL_CALL, DEATH_BARKS, DINNER, DOWNSTAIRS, GOAL_BOUGHT, HOLD_ON_CAROL, IGNORED, LAMP_ON, MODEM_BACK, PHONE_RINGS, PRE_EMPTED,
  SORRY_CAROL, STILL_CLICKING, THANKS, type Activity, type InspectionState,
} from './dialogue/script';
import type { MudwickSim } from './mmo/sim/sim';
import type { WorldEventKind } from './mmo/sim/types';
import type { Excuses } from './score/career';
import type { SessionData } from './score/score';

export const CHORES: readonly ChoreId[] = ['mugs', 'wrappers', 'laundry'];

export type MumPose = 'towel' | 'crossed' | 'hips' | 'phone' | 'peer' | 'basket' | 'sit' | 'point';

export type Cue =
  | { type: 'footsteps' }
  /** Mum is wanted somewhere. */
  | { type: 'mum'; where: 'door' | 'inside' | 'gone'; pose: MumPose }
  | { type: 'ring' }
  | { type: 'line'; up: boolean }
  | { type: 'worldEvent'; kind: WorldEventKind }
  | { type: 'asked'; chore: ChoreId }
  | { type: 'tidied'; chore: ChoreId; done: number; total: number }
  | { type: 'choreDone'; chore: ChoreId }
  | { type: 'lamp' }
  | { type: 'dinner' };

/** What is going on up there, right now. */
export interface Witness {
  activity: Activity;
  inCombat: boolean;
  /** 0..1: how little of the bedroom is getting through. */
  immersion: number;
  hp: number;
  deaths: number;
}

const POSE: Readonly<Record<PhysicalChore['id'], MumPose>> = { mugs: 'hips', wrappers: 'point', laundry: 'basket', bed: 'crossed', curtains: 'point' };
/** Seconds between being asked and being asked with feeling. */
const OVERDUE_EVERY = 45;
const INSPECTION_LEAD = 3.2;
/** Nobody hears "Dinner" through this much goblin. */
const OBLIVIOUS = 0.45;
const LAMP_AT = 210;

export interface EveningOpts {
  spec: NightSpec;
  items: readonly { id: string; chore: ChoreId }[];
  startAt?: number;
  suspicion?: number;
  lieDebt?: number;
  archivistUsed?: boolean;
}

export class Evening {
  readonly spec: NightSpec;
  readonly director: Director;
  readonly mum: MumState;
  readonly talk = new Conversation();
  readonly tracker: ChoreTracker;
  readonly defs: Record<ChoreId, ChoreDef>;
  /** Where Mum has been told to stand. */
  mumAt: 'door' | 'inside' | 'gone' = 'gone';
  lieDebtTonight = 0;
  archivistTonight = false;
  readonly excuses: Excuses = [0, 0, 0, 0];

  private readonly weekDebt: number;
  private readonly archivistUsed: boolean;
  /** What he was really doing, each time he said it was combat. */
  private readonly lies = new Set<Activity>();
  private cues: Cue[] = [];
  private seen: Witness = { activity: 'idle', inCombat: false, immersion: 0, hp: 10, deaths: 0 };
  private overdue: Record<ChoreId, number> = { mugs: 0, wrappers: 0, laundry: 0 };
  private phone: 'waiting' | 'ringing' | 'talking' | 'over' = 'waiting';
  private carolLine = 0;
  private dropped: { inCombat: boolean; deaths: number } | null = null;
  private inspection: 'waiting' | 'stairs' | 'inside' | 'over' = 'waiting';
  private inspectionAt = Infinity;
  private homeworkAtDoor = false;
  private barked = new Set<string>();
  private leaveIn = Infinity;
  /** A thank-you waiting for a gap in the conversation. */
  private owed: { id: string; line: Line; until: number } | null = null;
  private lastTrade = -Infinity;
  private deathBarks = 0;
  private ignored = 0;
  private eventsStarted = 0;
  private lampOn = false;
  private inDanger = false;
  private inspectionFailed = false;
  private readonly facts = { technicallyTrue: false, evidenceBased: false, archivist: false, modemScream: false, oldestTrick: false };

  constructor(opts: EveningOpts) {
    this.spec = opts.spec;
    this.director = new Director(opts.startAt ?? 0);
    this.mum = new MumState(opts.suspicion ?? 0);
    this.weekDebt = opts.lieDebt ?? 0;
    this.archivistUsed = opts.archivistUsed ?? false;
    this.tracker = new ChoreTracker([...opts.items]);
    this.defs = choreDefsFor(opts.spec);
    const t = this.director.t;
    // Arriving late (?t=) means arriving to a list.
    for (const c of CHORES) if (this.director.chores[c].requestedAt !== null) this.tracker.request(c);
    const { phone, inspection, worldEvents } = this.spec.beats;
    if (phone && t > phone.at) this.phone = 'over';
    if (inspection && t > inspection.at) this.inspection = 'over';
    while (worldEvents[this.eventsStarted] && worldEvents[this.eventsStarted]!.at < t) this.eventsStarted++;
  }

  get t(): number {
    return this.director.t;
  }

  get ended(): boolean {
    return this.director.ended;
  }

  /** Share of the answering time left, or null if nobody is waiting. */
  get patience(): number | null {
    const p = this.director.activePrompt;
    return p && this.talk.options.length ? Math.max(0, 1 - (this.t - p.openedAt) / PROMPT_DURATION) : null;
  }

  /** The list, in the order it will be mentioned. */
  get list(): { chore: ChoreId; label: string; done: number; total: number }[] {
    return CHORES.filter((c) => this.tracker.isRequested(c) && !this.tracker.isCompleted(c))
      .map((chore) => ({ chore, label: this.defs[chore].chip, ...this.tracker.progress(chore) }));
  }

  get choresDone(): number {
    return CHORES.filter((c) => this.tracker.isCompleted(c)).length;
  }

  // ----- things Daniel does --------------------------------------------------

  answer(option: number): boolean {
    return this.talk.answer(option);
  }

  noteHomework(on: boolean): void {
    if (on && (this.mumAt !== 'gone' || this.inspection === 'stairs')) this.facts.oldestTrick = true;
    this.seen = { ...this.seen, activity: on ? 'homework' : 'idle' };
  }

  noteTrade(): void {
    this.lastTrade = this.t;
  }

  noteDeath(): void {
    const line = DEATH_BARKS[this.deathBarks];
    if (line && this.bark(`death${this.deathBarks}`, line, 'amused')) this.deathBarks++;
  }

  noteGoalBought(): void {
    this.bark('goal', GOAL_BOUGHT[this.spec.night]!, 'warm');
  }

  pickUp(id: string): void {
    this.applyChores(this.tracker.pickUp(id));
  }

  place(): void {
    this.applyChores(this.tracker.placeCarried());
  }

  tug(id: string): void {
    this.applyChores(this.tracker.tug(id));
  }

  private applyChores(events: readonly ChoreTrackerEvent[]): void {
    for (const e of events) {
      if (e.type === 'choreStarted') this.director.noteChoreStarted(e.chore);
      else if (e.type === 'choreProgress') this.cues.push({ type: 'tidied', chore: e.chore, done: e.done, total: e.total });
      else {
        this.director.noteChoreCompleted(e.chore);
        this.mum.onChoreCompleted();
        if (this.seen.inCombat || this.seen.hp <= 4) this.inDanger = true;
        this.cues.push({ type: 'choreDone', chore: e.chore });
        const dry = this.mum.tier >= 2;
        const line: Line = { who: 'mum', text: THANKS[this.defs[e.chore].physical][dry ? 1 : 0], mood: dry ? 'dry' : 'warm' };
        if (this.director.activePrompt?.lineId === e.chore) {
          // Done while she was still asking. That is an answer.
          this.director.waive();
          this.barked.add(`thanks-${e.chore}`);
          this.talk.start([line]);
        } else this.owed = { id: `thanks-${e.chore}`, line, until: this.t + 14 };
      }
    }
  }

  // ----- time ----------------------------------------------------------------

  update(dt: number, seen: Witness): Cue[] {
    this.seen = seen;
    if (!this.ended) {
      for (const e of this.director.update(dt)) this.direct(e);
      if (!this.ended) this.beats(dt);
    }
    this.talk.update(dt);
    if (this.mumAt !== 'gone' && this.phone !== 'talking' && this.talk.idle && !this.talk.asking) {
      if (this.leaveIn === Infinity) this.leaveIn = 0.5;
      this.leaveIn -= dt;
      if (this.leaveIn <= 0) this.send('gone', 'crossed');
    } else this.leaveIn = Infinity;
    const out = this.cues;
    this.cues = [];
    return out;
  }

  private send(where: 'door' | 'inside' | 'gone', pose: MumPose): void {
    this.mumAt = where;
    this.leaveIn = Infinity;
    this.cues.push({ type: 'mum', where, pose });
  }

  private get mood(): MumMood {
    return this.mum.tier >= 2 ? 'stern' : this.mum.tier === 1 ? 'dry' : 'warm';
  }

  private direct(e: DirectorEvent): void {
    switch (e.type) {
      case 'promptLeadIn':
        if (e.lineId !== 'warn' && this.mumAt === 'gone') this.cues.push({ type: 'footsteps' });
        break;
      case 'npcLine':
        this.ask(e.lineId);
        break;
      case 'choreRequested':
        this.cues.push({ type: 'asked', chore: e.chore });
        this.applyChores(this.tracker.request(e.chore));
        break;
      case 'promptClosed':
        if (e.result === 'ignored') this.shrug(e.lineId);
        break;
      case 'sessionEnd':
        this.talk.start([{ who: 'mum', text: DINNER[this.spec.night]!, mood: 'warm', offstage: true, hold: 2.4 }]);
        if (this.mumAt !== 'gone') this.send('gone', 'crossed');
        this.cues.push({ type: 'dinner' });
        break;
    }
  }

  private ask(lineId: LineId): void {
    const { night } = this.spec;
    const shouted = lineId === 'warn';
    const lines: Line[] = [];
    const say = (text: string, extra: Partial<Line> = {}): void => {
      lines.push({ who: 'mum', text, mood: this.mood, ...(shouted ? { offstage: true } : {}), ...extra });
    };
    if (lineId === 'inspect') this.send('inside', 'peer');
    else if (this.phone === 'talking') say(HOLD_ON_CAROL, { hold: 0.3 });
    else if (!shouted) {
      const physical = lineId === 'intro' ? null : this.defs[lineId].physical;
      this.send('door', physical ? POSE[physical] : this.mum.tier >= 2 ? 'crossed' : 'towel');
    }
    if (lineId === 'mugs' || lineId === 'wrappers' || lineId === 'laundry') {
      const { done, total } = this.tracker.progress(lineId);
      if (done >= total) {
        this.director.waive();
        this.barked.add(`thanks-${lineId}`);
        this.talk.start([...lines, { who: 'mum', text: PRE_EMPTED.replace('{thing}', this.spec.slots[lineId].label), mood: 'shocked' }]);
        return;
      }
    }
    if (lineId !== 'inspect' && this.seen.immersion > OBLIVIOUS && this.seen.activity !== 'away') {
      say(exchangeFor(night, lineId).heard, { muffled: true, hold: 0.55 });
    }
    const invoice = reminderFor(night, lineId, this.weekDebt);
    say(openerFor(night, lineId, this.mum.tier >= 2));
    if (invoice) lines.splice(lines.length - 1, 0, { who: 'mum', text: invoice, mood: 'dry', hold: 1.1 });
    this.talk.start(lines, { options: repliesFor(night, lineId), onAnswer: (option) => this.reply(lineId, option) });
  }

  private reply(lineId: LineId, option: number): void {
    if (!this.director.respond(option)) return;
    const { night } = this.spec;
    let mood: MumMood = 'dry';
    let retort: string;
    if (lineId === 'inspect') {
      const found = this.inspect();
      mood = found === 'tidying' ? 'shocked' : found === 'caught' ? 'stern' : 'dry';
      retort = retortFor(night, lineId, option, { activity: this.seen.activity, uses: 1, inspection: found });
    } else {
      const uses = ++this.excuses[option - 1]!;
      const { activity } = this.seen;
      retort = retortFor(night, lineId, option, { activity, uses, caught: this.lies.has(activity) });
      if (option === 2) this.lies.add(activity);
      const verdict = this.mum.onPromptClosed('answered', option, {
        inCombat: this.seen.activity === 'combat',
        tradedRecently: this.t - this.lastTrade <= 20,
        usedArchivistThisWeek: this.archivistUsed || this.archivistTonight,
      });
      if (verdict.graceExtendSeconds > 0) this.director.extendNextChore(verdict.graceExtendSeconds);
      this.lieDebtTonight += verdict.lieDebtDelta;
      if (verdict.archivistSpent) this.archivistTonight = true;
      Object.assign(this.facts, verdict.facts);
      if (this.mum.tier === 0) mood = 'amused';
      else if (this.mum.tier === 3) mood = 'stern';
    }
    const offstage = lineId === 'warn' ? { offstage: true } : {};
    const lines: Line[] = [
      { who: 'daniel', text: repliesFor(night, lineId)[option - 1]!, hold: 0.7 },
      { who: 'mum', text: retort, mood, ...offstage },
    ];
    if (this.phone === 'talking') lines.push({ who: 'mum', text: SORRY_CAROL, mood: 'amused' });
    this.talk.start(lines);
  }

  /** No answer came. She provides her own. */
  private shrug(lineId: LineId): void {
    this.mum.onPromptClosed('ignored', null, { inCombat: false, tradedRecently: false, usedArchivistThisWeek: false });
    if (lineId === 'inspect') this.inspect();
    this.talk.start([{
      who: 'mum', text: IGNORED[this.spec.night]![this.ignored++ % 2]!, mood: 'stern', ...(lineId === 'warn' ? { offstage: true } : {}),
    }]);
  }

  private inspect(): InspectionState {
    const { activity } = this.seen;
    const found: InspectionState = activity === 'away' ? 'tidying' : activity !== 'homework' ? 'caught' : this.homeworkAtDoor ? 'homework' : 'flipped';
    this.inspection = 'over';
    this.mum.onInspection(found);
    if (found === 'caught') this.inspectionFailed = true;
    return found;
  }

  /** Shouted up the stairs, if there is a gap. */
  private bark(id: string, text: string, mood: MumMood = 'dry'): boolean {
    if (this.barked.has(id) || this.ended) return false;
    const here = this.mumAt !== 'gone';
    if (!this.talk.aside({ who: 'mum', text, mood, ...(here ? {} : { offstage: true }) })) return false;
    this.barked.add(id);
    return true;
  }

  private beats(dt: number): void {
    const { t, spec, seen } = this;
    if (this.owed && (t > this.owed.until || this.bark(this.owed.id, this.owed.line.text, this.owed.line.mood) || this.barked.has(this.owed.id))) this.owed = null;
    const next = spec.beats.worldEvents[this.eventsStarted];
    if (next && t >= next.at) {
      this.eventsStarted++;
      this.cues.push({ type: 'worldEvent', kind: next.kind });
    }
    this.phoneCall();
    this.inspectionBeat(dt);

    for (const c of CHORES) {
      const { requestedAt, completedAt } = this.director.chores[c];
      if (requestedAt === null || completedAt !== null || this.overdue[c] >= 2) continue;
      if (t - requestedAt < OVERDUE_EVERY * (this.overdue[c] + 1)) continue;
      this.overdue[c]++;
      this.mum.onChoreOverdue();
      if (seen.activity !== 'away') this.bark('clicking', STILL_CLICKING[spec.night]![0], 'dry');
    }

    if (!this.lampOn && t >= LAMP_AT) {
      this.lampOn = true;
      this.cues.push({ type: 'lamp' });
      this.bark('lamp', LAMP_ON[this.mum.tier >= 2 ? 1 : 0]);
    }
    if (!this.talk.idle || this.director.activePrompt) return;
    const quiet: readonly [number, number] = spec.beats.phone ? [166, 222] : [72, 150];
    if (t >= quiet[0] && t < quiet[0] + 12) this.bark('down0', DOWNSTAIRS[spec.night]![0]!, 'warm');
    if (t >= quiet[1] && t < quiet[1] + 12) this.bark('down1', DOWNSTAIRS[spec.night]![1]!, 'warm');
    if (t >= WARN_AT + 28 && t < SESSION_LENGTH - 8 && seen.activity !== 'away') this.bark('clicking2', STILL_CLICKING[spec.night]![1], 'stern');
  }

  private phoneCall(): void {
    const beat = this.spec.beats.phone;
    if (!beat || this.phone === 'over') return;
    const { t } = this;
    if (this.phone === 'waiting' && t >= beat.at - 3) {
      this.phone = 'ringing';
      this.cues.push({ type: 'ring' });
      this.bark('ring', PHONE_RINGS, 'shocked');
    }
    if (this.phone === 'ringing' && t >= beat.at) {
      this.phone = 'talking';
      this.dropped = { inCombat: this.seen.inCombat, deaths: this.seen.deaths };
      this.send('door', 'phone');
      this.cues.push({ type: 'line', up: false });
    }
    if (this.phone !== 'talking') return;
    if (t >= beat.until) {
      this.phone = 'over';
      this.cues.push({ type: 'line', up: true });
      if (this.dropped?.inCombat && this.seen.deaths === this.dropped.deaths) this.facts.modemScream = true;
      this.bark('modem', MODEM_BACK[this.mum.tier >= 2 ? 1 : 0], 'amused');
    } else if (this.talk.idle && this.carolLine < CAROL_CALL.length) {
      this.talk.aside({ who: 'mum', text: CAROL_CALL[this.carolLine++]!, mood: 'amused', hold: 1.6 });
    }
  }

  private inspectionBeat(dt: number): void {
    const beat = this.spec.beats.inspection;
    if (!beat) return;
    if (this.inspection === 'waiting' && this.t >= beat.at) {
      // She will not interrupt herself. She might interrupt you.
      const busy = this.director.activePrompt !== null || !this.talk.idle || this.mumAt !== 'gone';
      if (busy && this.t < WARN_AT - PROMPT_DURATION - INSPECTION_LEAD) return;
      if (this.mum.suspicion < beat.minSuspicion || busy) {
        this.inspection = 'over';
        return;
      }
      this.inspection = 'stairs';
      this.inspectionAt = INSPECTION_LEAD;
      this.cues.push({ type: 'footsteps' });
    }
    if (this.inspection !== 'stairs') return;
    this.inspectionAt -= dt;
    this.homeworkAtDoor = this.seen.activity === 'homework';
    if (this.inspectionAt > 0) return;
    this.inspection = 'inside';
    for (const e of this.director.fireInspection()) this.direct(e);
  }

  // ----- the paperwork ---------------------------------------------------------

  sessionData(sim: MudwickSim): SessionData {
    const { stats, player } = sim;
    return {
      coins: player.coins, coinsEarned: stats.coinsEarned, goal: sim.goal,
      objectiveHit: stats.objectiveHit, statsBonusHit: stats.statsBonusHit,
      deaths: stats.deaths, deathsWhileAway: stats.deathsWhileAway, kills: stats.kills,
      logsSold: stats.logsSold, flaxSold: stats.flaxSold, bestStreak: stats.bestStreak,
      contractsCompleted: stats.contractsCompleted, skills: { ...player.skills }, milestones: [...sim.milestones],
      suspicionEnd: this.mum.suspicion,
      prompts: this.director.prompts.map((p) => ({ lineId: p.lineId, result: p.result === 'answered' ? 'answered' : 'ignored', option: p.option })),
      chores: CHORES.map((c) => ({ ...this.director.chores[c] })),
      choreCompletedInDanger: this.inDanger, inspectionFailed: this.inspectionFailed,
      doubleBereavement: stats.doubleBereavement, shrimpBurnt3: stats.shrimpBurnt3, ...this.facts,
    };
  }
}
