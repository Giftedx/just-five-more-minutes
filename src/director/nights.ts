/**
 * The School Week: five data-driven weeknights over one untouched director.
 * The director keeps its three abstract chore slots (mugs/wrappers/laundry
 * are SLOT ids with locked timing); each night maps those slots onto
 * physical chores and schedules what else goes wrong. The words live in dialogue/script. Pure: no DOM, no timers.
 */
import type { GearId, WorldEventKind } from '../mmo/sim/types';
import type { InspectionState } from '../dialogue/script';
import type { ChoreId } from './director';

export type ChoreVerb = 'carry' | 'tug';

/** A physical chore as the room stages it. */
export interface PhysicalChore {
  /** Room identity: which prop set this uses. */
  id: 'mugs' | 'wrappers' | 'laundry' | 'bed' | 'curtains';
  verb: ChoreVerb;
  /** HUD noun, e.g. "the mugs". */
  label: string;
  /** How many carries / tug points complete it. */
  count: number;
}

export interface NightBeats {
  /** Mum takes Auntie Carol's call: the modem dies for this window. */
  phone?: { at: number; until: number };
  /** The knock: fires if suspicion has crossed the threshold by `at`. */
  inspection?: { at: number; minSuspicion: number };
  /** Mudwick double-XP evening (torture timing). */
  doubleXp?: boolean;
  /** Things that can only happen in Mudwick now, and never again. */
  worldEvents: readonly { kind: WorldEventKind; at: number }[];
}

export interface NightSpec {
  night: 0 | 1 | 2 | 3 | 4;
  day: string;
  title: string;
  /** The thing in Wyn's window that Daniel cannot live without tonight. */
  goal: GearId;
  slots: Record<ChoreId, PhysicalChore>;
  beats: NightBeats;
}

const MUGS: PhysicalChore = { id: 'mugs', verb: 'carry', label: 'the mugs', count: 3 };
const WRAPPERS: PhysicalChore = { id: 'wrappers', verb: 'carry', label: 'the wrappers', count: 4 };
const WRAPPERS_FRIDAY: PhysicalChore = { id: 'wrappers', verb: 'carry', label: 'the wrappers', count: 5 };
const LAUNDRY: PhysicalChore = { id: 'laundry', verb: 'carry', label: 'the laundry', count: 3 };
const BED: PhysicalChore = { id: 'bed', verb: 'tug', label: 'the bed', count: 2 };
const CURTAINS: PhysicalChore = { id: 'curtains', verb: 'tug', label: 'the curtains', count: 2 };

export const NIGHTS: readonly NightSpec[] = [
  {
    night: 0, day: 'Monday', title: 'Casserole', goal: 'sword',
    slots: { mugs: MUGS, wrappers: WRAPPERS, laundry: LAUNDRY },
    beats: { worldEvents: [{ kind: 'foreman', at: 98 }] },
  },
  {
    night: 1, day: 'Tuesday', title: 'Bins Night', goal: 'axe',
    slots: { mugs: MUGS, wrappers: BED, laundry: WRAPPERS },
    beats: { worldEvents: [{ kind: 'happyHour', at: 36 }, { kind: 'foreman', at: 172 }] },
  },
  {
    night: 2, day: 'Wednesday', title: 'Auntie Carol', goal: 'shield',
    slots: { mugs: MUGS, wrappers: LAUNDRY, laundry: BED },
    // A star falls. Fifteen seconds later, so does the phone line.
    beats: { phone: { at: 125, until: 155 }, worldEvents: [{ kind: 'stardust', at: 110 }] },
  },
  {
    night: 3, day: 'Thursday', title: 'Inspection', goal: 'cape',
    slots: { mugs: WRAPPERS, wrappers: CURTAINS, laundry: LAUNDRY },
    beats: {
      inspection: { at: 195, minSuspicion: 0 },
      worldEvents: [{ kind: 'foreman', at: 36 }, { kind: 'happyHour', at: 172 }],
    },
  },
  {
    night: 4, day: 'Friday', title: 'The Hendersons', goal: 'hat',
    slots: { mugs: MUGS, wrappers: WRAPPERS_FRIDAY, laundry: LAUNDRY },
    beats: {
      inspection: { at: 195, minSuspicion: 6 }, doubleXp: true,
      worldEvents: [{ kind: 'stardust', at: 36 }, { kind: 'foreman', at: 98 }, { kind: 'happyHour', at: 172 }],
    },
  },
];

export function nightSpec(night: number): NightSpec {
  const spec = NIGHTS[Math.floor(Math.max(0, Math.min(4, night)))];
  if (!spec) throw new Error('unreachable: NIGHTS covers 0..4');
  return spec;
}

// ----- Mum -----------------------------------------------------------------

/** Prompt-answer facts the host later folds into SessionData. */
export interface SessionFactFlags {
  technicallyTrue: boolean;
  evidenceBased: boolean;
  archivist: boolean;
}

export interface PromptContext {
  /** Sim reports live combat at the moment of the answer. */
  inCombat: boolean;
  /** A trade happened within the last 20 game-seconds. */
  tradedRecently: boolean;
  /** Career: "historical preservation" already used this week. */
  usedArchivistThisWeek: boolean;
}

export interface PromptJudgement {
  /** "One sec!" bought time: push the next chore back this many seconds. */
  graceExtendSeconds: number;
  facts: Partial<SessionFactFlags>;
  lieDebtDelta: number;
  /** The archivist line was spent this week (persist to career). */
  archivistSpent: boolean;
}

export const SUSPICION_MAX = 10;
export const ONE_SEC_GRACE = 15;
/** Nobody is fooled by the flip. It is the effort she respects. */
export const INSPECTION_DELTA: Readonly<Record<InspectionState, number>> = { tidying: -3, homework: -3, flipped: -1, caught: 2 };

export type MumTier = 0 | 1 | 2 | 3;

/**
 * Mum's evening mood: pure arithmetic over the spec table. The host feeds it
 * prompt closures and chore completions; it answers with suspicion, tier,
 * grace extensions, and comedy-fact flags.
 */
export class MumState {
  suspicion: number;
  lieDebt = 0;
  private usedOptionsTonight = new Set<number>();

  constructor(carry = 0) {
    this.suspicion = clampSuspicion(carry);
  }

  get tier(): MumTier {
    if (this.suspicion <= 2) return 0;
    if (this.suspicion <= 5) return 1;
    if (this.suspicion <= 8) return 2;
    return 3;
  }

  onPromptClosed(
    result: 'answered' | 'ignored',
    option: number | null,
    ctx: PromptContext,
  ): PromptJudgement {
    const judgement: PromptJudgement = {
      graceExtendSeconds: 0,
      facts: {},
      lieDebtDelta: 0,
      archivistSpent: false,
    };

    if (result === 'ignored') {
      this.bump(2);
      return judgement;
    }
    if (option === null) return judgement;

    if (this.usedOptionsTonight.has(option)) {
      this.bump(1); // she has heard this one tonight already
    }
    this.usedOptionsTonight.add(option);

    switch (option) {
      case 1: // "One sec!" — a lie with a receipt
        this.bump(1);
        judgement.lieDebtDelta = 1;
        judgement.graceExtendSeconds = ONE_SEC_GRACE;
        break;
      case 2: // "I'm in combat!" — she can see the screen from there
        this.bump(ctx.inCombat ? -1 : 1);
        if (ctx.inCombat) judgement.facts.technicallyTrue = true;
        break;
      case 3: // "The economy needs me!"
        if (ctx.tradedRecently) judgement.facts.evidenceBased = true;
        else this.bump(1);
        break;
      case 4: // "It's basically historical preservation!"
        if (!ctx.usedArchivistThisWeek) {
          judgement.facts.archivist = true;
          judgement.archivistSpent = true;
        } else {
          this.bump(1);
        }
        break;
      default:
        break;
    }
    return judgement;
  }

  onChoreCompleted(): void {
    this.bump(-2);
  }

  /** Asked, and then watched nothing happen for a while. */
  onChoreOverdue(): void {
    this.bump(1);
  }

  onInspection(found: InspectionState): void {
    this.bump(INSPECTION_DELTA[found]);
  }

  private bump(delta: number): void {
    this.suspicion = clampSuspicion(this.suspicion + delta);
  }
}

function clampSuspicion(value: number): number {
  return Math.max(0, Math.min(SUSPICION_MAX, value));
}
