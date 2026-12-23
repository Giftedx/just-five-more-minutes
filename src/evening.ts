/**
 * One evening, as a script supervisor would run it: who enters, what has been
 * asked, what was promised, and what Mum could see from where she was
 * standing. Pure: it is told what is happening upstairs and answers with cues.
 */
import { ChoreTracker, choreDefsFor, type ChoreDef, type ChoreTrackerEvent } from './director/chores';
import { Director, PROMPT_DURATION, SESSION_LENGTH, WARN_AT, type ChoreId, type DirectorEvent, type LineId } from './director/director';
import { MumState, NIGHTS, type NightSpec, type PhysicalChore } from './director/nights';
import { Conversation, type Line, type MumMood } from './dialogue/conversation';
import { exposureOf, SNAPPED, type Exposure } from './dialogue/photographs';
import { exchangeFor, noticed, openerFor, reminderFor, repliesFor, retortFor } from './dialogue/converse';
import {
  LINDA_CALL, DEATH_BARKS, DINNER, DOWNSTAIRS, EXTRA, FOUND_CARRYING, FOUND_DOING_IT, GIVEN, GOAL_BOUGHT, GRACE, HOLD_ON_LINDA, IGNORED, inWords, LAMP_ON, MISSING,
  MODEM_BACK, OUTDOORS, PEELED, PHONE_RINGS, PLEA, PRE_EMPTED, READ_ALOUD, SORRY_LINDA, STICKING, STICKING_AGAIN, STILL_CLICKING, THANKS, THROWN, type Activity, type InspectionState,
} from './dialogue/script';
import type { MudwickSim } from './mmo/sim/sim';
import type { GearId, WorldEventKind } from './mmo/sim/types';
import type { Excuses } from './score/career';
import type { SessionData } from './score/score';

export const CHORES: readonly ChoreId[] = ['mugs', 'wrappers', 'laundry'];

export type MumPose = 'towel' | 'crossed' | 'hips' | 'phone' | 'peer' | 'basket' | 'sit' | 'point' | 'stick' | 'snap';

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
  /** Pressed on to the monitor, with a thumb. */
  | { type: 'note'; chore: ChoreId; physical: PhysicalChore['id'] }
  | { type: 'lamp' }
  /** She has had that tune through the ceiling all week. */
  | { type: 'hum' }
  /** Click. `flash`: he will have noticed. */
  | { type: 'photo'; of: Exposure; flash: boolean }
  | { type: 'dinner' };

/** What is going on up there, right now. */
export interface Witness {
  activity: Activity;
  inCombat: boolean;
  /** 0..1: how little of the bedroom is getting through. */
  immersion: number;
  hp: number;
  deaths: number;
  gold: number;
  /** What he has in his actual hand. */
  held: PhysicalChore['id'] | null;
}

const POSE: Readonly<Record<PhysicalChore['id'], MumPose>> = { mugs: 'hips', wrappers: 'point', laundry: 'basket', bed: 'crossed', curtains: 'point' };
/** Seconds between being asked and being asked with feeling. */
const OVERDUE_EVERY = 45;
const INSPECTION_LEAD = 3.2;
/** How long she gives a request before it goes in writing. */
const NOTE_AFTER = 66;
const NOTES_A_NIGHT = 2;
/** Late enough to have caught it off him; early enough to finish. */
const HUM_FROM = 132;
const HUM_ROOM = 14;
/** Stairs, then carpet. */
const NOTE_LEAD = 2.4;
const NOTE_WALK = 3.1;
/** She does not start a visit she would have to interrupt. */
const NOTE_ROOM = 19;
/** Nor a remark. */
const ASIDE_ROOM = 5;
/** Down, a look at the casserole, and up again. */
const NOTE_REST = 11;
/** Nobody hears "Dinner" through this much goblin. */
const OBLIVIOUS = 0.45;
const LAMP_AT = 210;
/** Long enough into the evening for there to be something to photograph. */
const SNAP_FROM = 80;
/** Getting it out of the pocket and finding which end is the front. */
const SNAP_RAISE = 1.15;
/** She does not start on a photograph she would have to abandon. */
const SNAP_ROOM = 13;
/** How long what he said stays on the screen, and how much of it she bothers with. */
const LEGIBLE = 75;
const READS = 26;
/** 'brb', as defined by the internet. */
const RIGHT_BACK = 75;
/** Seconds to answer "DINNER!", which is more than anybody else in the country gets. */
const PLEA_TIME = 10;

export interface EveningOpts {
  spec: NightSpec;
  items: readonly { id: string; chore: ChoreId }[];
  startAt?: number;
  suspicion?: number;
  lieDebt?: number;
  archivistUsed?: boolean;
  /** What he already owned this morning, and has therefore made. */
  gear?: readonly GearId[];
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
  private seen: Witness = { activity: 'idle', inCombat: false, immersion: 0, hp: 10, deaths: 0, gold: 0, held: null };
  private overdue: Record<ChoreId, number> = { mugs: 0, wrappers: 0, laundry: 0 };
  private phone: 'waiting' | 'ringing' | 'talking' | 'over' = 'waiting';
  private lindaLine = 0;
  private dropped: { inCombat: boolean; deaths: number } | null = null;
  private inspection: 'waiting' | 'stairs' | 'inside' | 'over' = 'waiting';
  private inspectionAt = Infinity;
  private homeworkAtDoor = false;
  private barked = new Set<string>();
  private barkedAt = -Infinity;
  private leaveIn = Infinity;
  /** When she last went back downstairs. */
  private leftAt = -Infinity;
  /** A thank-you waiting for a gap in the conversation. */
  private owed: { id: string; line: Line; until: number } | null = null;
  private lastTrade = -Infinity;
  private lastDeath = -Infinity;
  private noting: { chore: ChoreId; phase: 'stairs' | 'inside'; left: number } | null = null;
  private readonly noted = new Set<ChoreId>();
  private peeled = 0;
  /** Things she has already spotted tonight. */
  private readonly spotted = new Set<string>();
  private readonly missing: string | null;
  private deathBarks = 0;
  private ignored = 0;
  private eventsStarted = 0;
  private lampOn = false;
  /** The last thing he typed at anybody. */
  private said: { text: string; about: keyof typeof READ_ALOUD; at: number } | null = null;
  private brbAt = -Infinity;
  private inDanger = false;
  /**
   * After "DINNER!": waiting for an answer, hearing the verdict, or living
   * on borrowed time. The timetable has finished by now; this is all hers.
   */
  private extra: { phase: 'asked' | 'told' | 'granted'; left: number } | null = null;
  private over = false;
  private dinner: SessionData['dinner'];
  /** When she started. */
  private hummed = -Infinity;
  /** Exhibit A, and whether she has got it yet. */
  private camera: 'pocket' | 'raised' | 'used' = 'pocket';
  private raising = 0;
  private inspectionFailed = false;
  private readonly facts = { technicallyTrue: false, evidenceBased: false, archivist: false, modemScream: false, oldestTrick: false, rightBack: false };

  constructor(opts: EveningOpts) {
    this.spec = opts.spec;
    this.director = new Director(opts.startAt ?? 0);
    this.mum = new MumState(opts.suspicion ?? 0);
    this.weekDebt = opts.lieDebt ?? 0;
    this.archivistUsed = opts.archivistUsed ?? false;
    // Only last night's shopping. She has made her peace with the rest of it.
    const last = NIGHTS[this.spec.night - 1]?.goal;
    const made = (g: GearId | undefined): boolean => g !== undefined && (opts.gear ?? []).includes(g);
    this.missing = (made(last) && !made(this.spec.goal) && MISSING[last!]) || null;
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
    return this.over;
  }

  /** Seconds he has got left up here. */
  get remaining(): number {
    return SESSION_LENGTH - this.t + (this.extra?.phase === 'granted' ? this.extra.left : 0);
  }

  /** He asked, and she said yes. */
  get overtime(): boolean {
    return this.extra?.phase === 'granted';
  }

  /** Share of the answering time left, or null if nobody is waiting. */
  get patience(): number | null {
    if (this.extra?.phase === 'asked') return this.talk.options.length ? Math.max(0, this.extra.left / PLEA_TIME) : null;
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

  // ----- things Mike does --------------------------------------------------

  answer(option: number): boolean {
    return this.talk.answer(option);
  }

  noteHomework(on: boolean): void {
    if (on && (this.mumAt !== 'gone' || this.inspection === 'stairs')) this.facts.oldestTrick = true;
    this.seen = { ...this.seen, activity: on ? 'homework' : 'idle' };
  }

  /** Said to Mudwick. Legible from the door. */
  noteSaid(text: string, about: keyof typeof READ_ALOUD): void {
    this.said = { text: text.length > READS ? `${text.slice(0, READS).trim()}…` : text, about, at: this.t };
    if (/\b(?:brb|afk|bbl)\b/i.test(text)) this.brbAt = this.t;
  }

  noteTrade(): void {
    this.lastTrade = this.t;
  }

  noteDeath(): void {
    this.lastDeath = this.t;
    const line = DEATH_BARKS[this.spec.night]![this.deathBarks];
    if (line && this.bark(`death${this.deathBarks}`, line, 'amused')) this.deathBarks++;
  }

  noteGoalBought(): void {
    this.bark('goal', GOAL_BOUGHT[this.spec.night]!, 'warm');
  }

  /** He took it down. She has ears. */
  notePeeled(): void {
    const i = this.peeled++;
    if (i < 2) this.bark(`peel${i}`, PEELED[this.spec.night]![i as 0 | 1]);
  }

  /** Here you are, Mum. False if she has nothing to add. */
  noteGiven(what: PhysicalChore['id']): boolean {
    const line = what === 'mugs' || what === 'wrappers' || what === 'laundry' ? GIVEN[what][this.spec.night]! : null;
    return line !== null && this.mumAt !== 'gone' && this.bark(`given-${what}`, line, 'dry');
  }

  /** Something has just gone past her. */
  noteThrown(scored: boolean): void {
    if (this.mumAt !== 'gone') this.bark(scored ? 'scored' : 'missed', THROWN[this.spec.night]![scored ? 0 : 1], 'amused');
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
        if (this.t - this.brbAt < RIGHT_BACK) this.facts.rightBack = true;
        if (this.seen.inCombat || this.seen.hp <= 4) this.inDanger = true;
        this.cues.push({ type: 'choreDone', chore: e.chore });
        const dry = this.mum.tier >= 2;
        const line: Line = { who: 'mum', text: THANKS[this.spec.night]![this.defs[e.chore].physical]![dry ? 1 : 0], mood: dry ? 'dry' : 'warm' };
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
      if (this.extra) this.borrowed(dt);
      else if (!this.ended) this.beats(dt);
    }
    this.talk.update(dt);
    if (this.camera === 'raised' && (this.raising -= dt) <= 0) this.snap();
    if (this.mumAt !== 'gone' && this.phone !== 'talking' && !this.noting && this.camera !== 'raised' && this.talk.idle && !this.talk.asking) {
      if (this.leaveIn === Infinity) this.leaveIn = 0.5;
      this.leaveIn -= dt;
      if (this.leaveIn <= 0 && this.photogenic) {
        this.camera = 'raised';
        this.raising = SNAP_RAISE;
        this.send('door', 'snap');
      } else if (this.leaveIn <= 0) {
        this.leftAt = this.t;
        this.send('gone', 'crossed');
      }
    } else this.leaveIn = Infinity;
    const out = this.cues;
    this.cues = [];
    return out;
  }

  /** On her way out, with nothing else booked, and the camera still in her cardigan. */
  private get photogenic(): boolean {
    const { phone, inspection } = this.spec.beats;
    const next = Math.min(
      this.director.nextLineIn, this.phone === 'waiting' && phone ? phone.at - this.t : Infinity,
      this.inspection === 'waiting' && inspection ? inspection.at - this.t : Infinity,
    );
    return this.camera === 'pocket' && !this.ended && this.mumAt === 'door' && this.t >= SNAP_FROM && next > SNAP_ROOM && this.inspection !== 'stairs' && this.phone !== 'ringing';
  }

  private snap(): void {
    this.camera = 'used';
    const of = exposureOf(this.seen.activity);
    this.cues.push({ type: 'photo', of, flash: true });
    const [first, protest, last] = SNAPPED[this.spec.night]![of === 'up' ? 'up' : 'sat'];
    this.talk.start([
      { who: 'mum', text: first, mood: 'amused', hold: 0.8 },
      { who: 'mike', text: protest, hold: 0.6 },
      { who: 'mum', text: last, mood: 'warm' },
    ]);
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
        if (this.mumAt !== 'gone') this.send('gone', 'crossed');
        this.call();
        break;
    }
  }

  /** What the whole evening has been leading up to. */
  private call(): void {
    const line = this.shout(DINNER[this.spec.night]!, 'warm');
    // On his feet already. There is nothing to negotiate about.
    if (this.seen.activity === 'away') {
      this.serve(line);
      return;
    }
    this.extra = { phase: 'asked', left: PLEA_TIME };
    this.talk.start([line], { options: PLEA, onAnswer: (option) => this.plead(option) });
  }

  /** The last minute, once she has said so. The door is right there. */
  get dinnerSoon(): boolean {
    return !this.ended && !this.extra && this.t > WARN_AT && this.mumAt === 'gone';
  }

  /** Nobody has asked him to. She will want to know why. False if she has met him in the doorway. */
  comeDown(): boolean {
    if (!this.dinnerSoon) return false;
    this.dinner = 'early';
    this.serve(this.shout(EXTRA[this.spec.night]!.early, 'shocked'));
    return true;
  }

  private shout(text: string, mood: MumMood): Line {
    return { who: 'mum', text, mood, offstage: true, hold: 2.4 };
  }

  private plead(option: number): void {
    const lines = EXTRA[this.spec.night]!;
    const said: Line = { who: 'mike', text: PLEA[option === 1 ? 0 : 1], hold: 0.7 };
    if (option !== 1) {
      this.dinner = 'coming';
      this.serve(said, this.shout(lines.coming, 'shocked'));
      return;
    }
    const chores = this.choresDone;
    const seconds = GRACE[chores] ?? 0;
    this.dinner = seconds ? 'granted' : 'refused';
    // Being told no takes about five seconds, and he gets to keep those.
    this.extra = seconds ? { phase: 'granted', left: seconds } : { phase: 'told', left: Infinity };
    if (seconds) this.talk.start([said, this.shout((chores === CHORES.length ? lines.all : lines.some).replace('{n}', inWords(chores)), 'amused')]);
    else this.talk.start([said, ...lines.none.map((text, i): Line => (i === 1 ? { who: 'mike', text, hold: 0.8 } : this.shout(text, 'dry')))]);
  }

  /** Time nobody had planned for. She is counting it, though. */
  private borrowed(dt: number): void {
    const { extra } = this;
    if (!extra) return;
    this.payThanks();
    extra.left -= dt;
    if (extra.phase === 'told' ? !this.talk.idle : extra.left > 0) return;
    const { silence, time } = EXTRA[this.spec.night]!;
    if (extra.phase === 'told') this.serve();
    else this.serve(this.shout(extra.phase === 'asked' ? silence : time, 'warm'));
  }

  private serve(...lines: Line[]): void {
    this.extra = null;
    this.over = true;
    // She got one from the landing, then, while he was not looking. That is to say, at any point.
    if (this.camera !== 'used') {
      this.camera = 'used';
      this.cues.push({ type: 'photo', of: exposureOf(this.seen.activity), flash: false });
    }
    this.talk.start(lines);
    this.cues.push({ type: 'dinner' });
  }

  /** The last one is shouted up the stairs, unless she never got as far as going down them. */
  private from(lineId: LineId): Partial<Line> {
    return lineId === 'warn' && this.mumAt === 'gone' ? { offstage: true } : {};
  }

  private ask(lineId: LineId): void {
    const { night } = this.spec;
    const shouted = lineId === 'warn';
    const lines: Line[] = [];
    const say = (text: string, extra: Partial<Line> = {}): void => {
      lines.push({ who: 'mum', text, mood: this.mood, ...this.from(lineId), ...extra });
    };
    if (lineId === 'inspect') this.send('inside', 'peer');
    else if (this.phone === 'talking') say(HOLD_ON_LINDA, { hold: 0.3 });
    else if (!shouted) {
      const physical = lineId === 'intro' ? null : this.defs[lineId].physical;
      this.send('door', physical ? POSE[physical] : this.mum.tier >= 2 ? 'crossed' : 'towel');
    }
    if (lineId === 'mugs' || lineId === 'wrappers' || lineId === 'laundry') {
      const { done, total } = this.tracker.progress(lineId);
      const { label } = this.spec.slots[lineId];
      if (done >= total) {
        this.director.waive();
        this.barked.add(`thanks-${lineId}`);
        this.talk.start([...lines, { who: 'mum', text: PRE_EMPTED[night]!.replace('{thing}', label), mood: 'shocked' }]);
        return;
      }
      if (this.seen.held === this.defs[lineId].physical && !this.spotted.has('found')) {
        this.spotted.add('found');
        this.director.waive();
        this.talk.start([...lines, { who: 'mum', text: FOUND_DOING_IT[night]!.replace('{thing}', label), mood: 'warm' }]);
        return;
      }
    }
    if (this.seen.held && lineId !== 'inspect' && !shouted && !this.spotted.has('found')) {
      this.spotted.add('found');
      const { held } = this.seen;
      const slot = CHORES.find((c) => this.defs[c].physical === held);
      if (slot) say(FOUND_CARRYING[night]!.replace('{thing}', this.spec.slots[slot].label), { mood: 'shocked', hold: 1 });
    }
    if (lineId !== 'inspect' && this.seen.immersion > OBLIVIOUS && this.seen.activity !== 'away') {
      say(exchangeFor(night, lineId).heard, { muffled: true, hold: 0.55 });
    }
    const invoice = reminderFor(night, lineId, this.weekDebt);
    say(openerFor(night, lineId, this.mum.tier >= 2));
    const { said } = this;
    // One thing at a time. The money comes first.
    if (invoice) lines.splice(lines.length - 1, 0, { who: 'mum', text: invoice, mood: 'dry', hold: 1.1 });
    else if (said && !shouted && lineId !== 'inspect' && this.seen.activity !== 'away' && this.t - said.at < LEGIBLE && !this.spotted.has('read')) {
      this.spotted.add('read');
      lines.splice(lines.length - 1, 0, { who: 'mum', text: READ_ALOUD[said.about][night]!.replace('{said}', () => said.text), mood: 'amused', hold: 1.2 });
    }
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
      const chore = lineId === 'intro' || lineId === 'warn' ? null : lineId;
      const { held, hp, gold } = this.seen;
      const sight = noticed(night, option, {
        asked: chore && this.defs[chore].physical, held, hp, gold, activity, sinceDeath: this.t - this.lastDeath,
        ...(chore ? this.tracker.progress(chore) : { done: 0, total: 0 }),
      }, this.spotted);
      if (sight) this.spotted.add(sight.id);
      retort = sight?.text ?? retortFor(night, lineId, option, { activity, uses, caught: this.lies.has(activity) });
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
    const lines: Line[] = [
      { who: 'mike', text: repliesFor(night, lineId)[option - 1]!, hold: 0.7 },
      { who: 'mum', text: retort, mood, ...this.from(lineId) },
    ];
    if (this.phone === 'talking') lines.push({ who: 'mum', text: SORRY_LINDA, mood: 'amused' });
    this.talk.start(lines);
  }

  /** No answer came. She provides her own. */
  private shrug(lineId: LineId): void {
    this.mum.onPromptClosed('ignored', null, { inCombat: false, tradedRecently: false, usedArchivistThisWeek: false });
    if (lineId === 'inspect') this.inspect();
    this.talk.start([{
      who: 'mum', text: IGNORED[this.spec.night]![this.ignored++ % 2]!, mood: 'stern', ...this.from(lineId),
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
    this.barkedAt = this.t;
    return true;
  }

  private payThanks(): void {
    const { owed } = this;
    if (owed && (this.t > owed.until || this.bark(owed.id, owed.line.text, owed.line.mood) || this.barked.has(owed.id))) this.owed = null;
  }

  private beats(dt: number): void {
    const { t, spec, seen } = this;
    this.payThanks();
    const next = spec.beats.worldEvents[this.eventsStarted];
    if (next && t >= next.at) {
      this.eventsStarted++;
      this.cues.push({ type: 'worldEvent', kind: next.kind });
    }
    this.phoneCall();
    this.inspectionBeat(dt);
    this.noteBeat(dt);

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
      this.bark('lamp', LAMP_ON[spec.night]![this.mum.tier >= 2 ? 1 : 0]);
    }
    // The rest of it comes up the stairs, so she has to be at the bottom of them.
    if (!this.talk.idle || this.director.activePrompt || this.mumAt !== 'gone' || this.noting || this.director.nextLineIn < ASIDE_ROOM) return;
    const quiet: readonly [number, number] = spec.beats.phone ? [166, 222] : [72, 150];
    if (t < this.hummed + HUM_ROOM) return;
    // She has looked out of the window. She waits for it to do something first.
    if (t >= (spec.night === 4 ? 212 : 100) && t < WARN_AT - 6 && t > this.barkedAt + 14) this.bark('outdoors', OUTDOORS[spec.night]!, spec.night === 4 ? 'shocked' : 'warm');
    if (this.hummed < 0 && spec.night > 0 && t >= HUM_FROM && t < WARN_AT - HUM_ROOM && t > this.barkedAt + 5 && this.director.nextLineIn > HUM_ROOM) {
      this.hummed = t;
      this.cues.push({ type: 'hum' });
      return;
    }
    if (t >= quiet[0] && t < quiet[0] + 24) this.bark('down0', this.missing ?? DOWNSTAIRS[spec.night]![0]!, this.missing ? 'shocked' : 'warm');
    if (t >= quiet[1] && t < quiet[1] + 24) this.bark('down1', DOWNSTAIRS[spec.night]![1]!, 'warm');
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
    } else if (this.talk.idle && this.lindaLine < LINDA_CALL.length) {
      this.talk.aside({ who: 'mum', text: LINDA_CALL[this.lindaLine++]!, mood: 'amused', hold: 1.6 });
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
      // One thing at a time. The laundry can wait until she has finished being appalled.
      const early = INSPECTION_LEAD + PROMPT_DURATION - this.director.nextLineIn;
      if (early > 0) this.director.extendNextChore(early + 3);
      this.cues.push({ type: 'footsteps' });
    }
    if (this.inspection !== 'stairs') return;
    this.inspectionAt -= dt;
    this.homeworkAtDoor = this.seen.activity === 'homework';
    if (this.inspectionAt > 0) return;
    this.inspection = 'inside';
    for (const e of this.director.fireInspection()) this.direct(e);
  }

  /** Asked twice, she writes it down, and puts it where he is looking. */
  private noteBeat(dt: number): void {
    const { t, seen, noting } = this;
    if (!noting) {
      const { phone, inspection } = this.spec.beats;
      const free = this.mumAt === 'gone' && this.talk.idle && !this.director.activePrompt && this.noted.size < NOTES_A_NIGHT
        && t - this.leftAt > NOTE_REST && t > this.hummed + HUM_ROOM && seen.activity !== 'away' && this.phone !== 'ringing' && this.phone !== 'talking' && this.inspection !== 'stairs';
      if (!free) return;
      const next = Math.min(
        this.director.nextLineIn, this.phone === 'waiting' && phone ? phone.at - t : Infinity,
        this.inspection === 'waiting' && inspection ? inspection.at - t : Infinity,
      );
      if (next < NOTE_ROOM) return;
      const chore = CHORES.find((c) => {
        const { requestedAt, completedAt } = this.director.chores[c];
        return requestedAt !== null && completedAt === null && !this.noted.has(c) && t - requestedAt >= NOTE_AFTER;
      });
      if (!chore) return;
      this.noted.add(chore);
      this.noting = { chore, phase: 'stairs', left: NOTE_LEAD };
      this.cues.push({ type: 'footsteps' });
      return;
    }
    noting.left -= dt;
    if (noting.left > 0) return;
    const finished = this.tracker.isCompleted(noting.chore);
    if (noting.phase === 'stairs' && !finished) {
      noting.phase = 'inside';
      noting.left = NOTE_WALK;
      this.send('inside', 'stick');
      return;
    }
    this.noting = null;
    // He did it while she was on the stairs. The note goes back in the pocket.
    if (finished) return;
    const { night, slots } = this.spec;
    this.cues.push({ type: 'note', chore: noting.chore, physical: this.defs[noting.chore].physical });
    if (this.noted.size > 1) {
      this.talk.start([{ who: 'mum', text: STICKING_AGAIN[night]!, mood: 'amused' }]);
      return;
    }
    const [there, protest, last] = STICKING[night]!;
    this.talk.start([
      { who: 'mum', text: there, mood: 'dry', hold: 0.8 },
      { who: 'mike', text: protest, hold: 0.6 },
      { who: 'mum', text: last.replace('{thing}', slots[noting.chore].label), mood: 'amused' },
    ]);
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
      doubleBereavement: stats.doubleBereavement, shrimpBurnt3: stats.shrimpBurnt3, dinner: this.dinner, ...this.facts,
    };
  }
}
